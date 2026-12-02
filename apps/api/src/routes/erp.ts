import { Router } from "express";
import { z } from "zod";
import { prisma, MovementType, PurchaseStatus, Role } from "@payalerp/database";
import { requireAuth, requireRole, writeAuditLog } from "../middleware/auth";
import { pushStockToWooCommerce } from "../integrations/woocommerce";

export const erpRouter = Router();

// Customers (CRM)
erpRouter.get("/customers", requireAuth, async (req, res) => {
  const search = ((req.query.search as string) || "").trim();
  const customers = await prisma.customer.findMany({
    where: search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { phone: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }
      : undefined,
    include: {
      orders: {
        orderBy: { orderedAt: "desc" },
        take: 5,
        select: { id: true, orderNumber: true, channel: true, totalAmount: true, status: true, orderedAt: true },
      },
    },
    orderBy: { totalSpent: "desc" },
  });
  res.json(customers);
});

const customerSchema = z.object({
  name: z.string().min(2),
  phone: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  city: z.string().optional(),
  address: z.string().optional(),
});

erpRouter.post("/customers", requireAuth, async (req, res) => {
  const parsed = customerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid customer" });
    return;
  }
  const d = parsed.data;
  const created = await prisma.customer.create({
    data: {
      name: d.name.trim(),
      phone: d.phone?.trim() || null,
      email: d.email?.trim() || null,
      city: d.city?.trim() || null,
      address: d.address?.trim() || null,
    },
  });
  res.status(201).json(created);
});

// Suppliers
erpRouter.get("/suppliers", requireAuth, async (_req, res) => {
  const suppliers = await prisma.supplier.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { purchaseOrders: true } } },
  });
  res.json(suppliers);
});

erpRouter.post("/suppliers", requireAuth, requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER, Role.INVENTORY_STAFF), async (req, res) => {
  const { name, contactName, phone, email, gstin, city } = req.body || {};
  if (!name?.trim()) {
    res.status(400).json({ error: "Supplier name is required" });
    return;
  }
  const created = await prisma.supplier.create({
    data: { name: name.trim(), contactName, phone, email, gstin, city },
  });
  res.status(201).json(created);
});

// Purchase Orders
erpRouter.get("/purchases", requireAuth, async (_req, res) => {
  const pos = await prisma.purchaseOrder.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      supplier: { select: { name: true, city: true } },
      items: {
        include: {
          variant: { select: { sku: true, product: { select: { name: true } } } },
        },
      },
    },
  });
  res.json(pos);
});

erpRouter.post("/purchases", requireAuth, requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER, Role.INVENTORY_STAFF), async (req, res) => {
  const { supplierId, variantId, orderedQty, unitCost, notes } = req.body || {};
  const store = await prisma.store.findFirst({ where: { isMain: true } });
  if (!store || !supplierId || !variantId || !orderedQty) {
    res.status(400).json({ error: "Supplier, product variant, and quantity are required" });
    return;
  }

  const qty = Number(orderedQty);
  const cost = Number(unitCost) || 0;
  const poNumber = `PO-${Date.now().toString().slice(-6)}`;

  const po = await prisma.purchaseOrder.create({
    data: {
      poNumber,
      supplierId,
      storeId: store.id,
      status: PurchaseStatus.ORDERED,
      totalAmount: qty * cost,
      notes,
      items: {
        create: [{ variantId, orderedQty: qty, unitCost: cost }],
      },
    },
    include: { supplier: true, items: { include: { variant: { include: { product: true } } } } },
  });

  res.status(201).json(po);
});

erpRouter.post("/purchases/:id/receive", requireAuth, requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER, Role.INVENTORY_STAFF), async (req, res) => {
  const poId = String(req.params.id);
  const po = await prisma.purchaseOrder.findUnique({
    where: { id: poId },
    include: { items: true },
  });
  if (!po) {
    res.status(404).json({ error: "Purchase order not found" });
    return;
  }
  if (po.status === PurchaseStatus.RECEIVED) {
    res.status(400).json({ error: "Purchase order already received" });
    return;
  }

  const updated = await prisma.$transaction(async (tx) => {
    for (const item of po.items) {
      await tx.purchaseOrderItem.update({
        where: { id: item.id },
        data: { receivedQty: item.orderedQty },
      });

      const bal = await tx.inventoryBalance.findUnique({
        where: { variantId_storeId: { variantId: item.variantId, storeId: po.storeId } },
      });
      const newQty = (bal?.availableQty || 0) + item.orderedQty;

      await tx.inventoryBalance.upsert({
        where: { variantId_storeId: { variantId: item.variantId, storeId: po.storeId } },
        update: { availableQty: newQty },
        create: { variantId: item.variantId, storeId: po.storeId, availableQty: newQty },
      });

      await tx.stockMovement.create({
        data: {
          variantId: item.variantId,
          storeId: po.storeId,
          userId: req.user!.id,
          type: MovementType.INWARD,
          quantity: item.orderedQty,
          balanceAfter: newQty,
          referenceType: "PURCHASE_GRN",
          referenceId: po.poNumber,
          notes: `Received against ${po.poNumber}`,
        },
      });
    }

    return tx.purchaseOrder.update({
      where: { id: po.id },
      data: { status: PurchaseStatus.RECEIVED, receivedAt: new Date() },
    });
  });

  await Promise.all(
    po.items.map(async (item) => {
      const bal = await prisma.inventoryBalance.findUnique({
        where: { variantId_storeId: { variantId: item.variantId, storeId: po.storeId } },
      });
      if (bal) await pushStockToWooCommerce(item.variantId, bal.availableQty);
    })
  );

  await writeAuditLog({
    userId: req.user!.id,
    action: "RECEIVE_PURCHASE_ORDER",
    entity: "PurchaseOrder",
    entityId: po.id,
    details: { poNumber: po.poNumber },
  });

  res.json(updated);
});

// Expenses & GST Accounting
erpRouter.get("/finance/summary", requireAuth, async (_req, res) => {
  const [orders, expenses, balances] = await Promise.all([
    prisma.order.findMany({ where: { status: { not: "CANCELLED" } } }),
    prisma.expense.findMany({ orderBy: { date: "desc" } }),
    prisma.inventoryBalance.findMany({ include: { variant: true } }),
  ]);

  const grossSales = orders.reduce((s, o) => s + o.totalAmount, 0);
  const outputGst = orders.reduce((s, o) => s + o.taxAmount, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const inputGst = expenses.reduce((s, e) => s + e.gstAmount, 0);
  const stockValuation = balances.reduce((s, b) => s + b.availableQty * b.variant.purchaseCost, 0);

  res.json({
    grossSales: Math.round(grossSales),
    outputGst: Math.round(outputGst),
    cgst: Math.round(outputGst / 2),
    sgst: Math.round(outputGst / 2),
    totalExpenses: Math.round(totalExpenses),
    inputGst: Math.round(inputGst),
    netGstPayable: Math.max(0, Math.round(outputGst - inputGst)),
    stockValuation: Math.round(stockValuation),
    expenses,
  });
});

erpRouter.post("/finance/expenses", requireAuth, requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER, Role.ACCOUNTANT), async (req, res) => {
  const { title, category, amount, gstAmount, paymentMode, notes } = req.body || {};
  if (!title || !amount) {
    res.status(400).json({ error: "Expense title and amount are required" });
    return;
  }
  const created = await prisma.expense.create({
    data: {
      title,
      category: category || "Operations",
      amount: Number(amount),
      gstAmount: Number(gstAmount) || 0,
      paymentMode: paymentMode || "UPI",
      notes,
    },
  });
  res.status(201).json(created);
});

// Audit Logs
erpRouter.get("/audit/logs", requireAuth, async (_req, res) => {
  const logs = await prisma.auditLog.findMany({
    take: 100,
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true, role: true } } },
  });
  res.json(logs);
});
