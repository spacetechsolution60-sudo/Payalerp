import { Router } from "express";
import { z } from "zod";
import { prisma, MovementType, OrderChannel, OrderStatus, Role } from "@payalerp/database";
import { requireAuth, requireRole, writeAuditLog } from "../middleware/auth";
import { pushStockToWooCommerce } from "../integrations/woocommerce";
import { invalidateCache } from "../lib/cache";

export const posRouter = Router();

posRouter.get("/orders", requireAuth, async (req, res) => {
  const channel = (req.query.channel as string) || undefined;
  const status = (req.query.status as string) || undefined;
  const search = ((req.query.search as string) || "").trim();

  const orders = await prisma.order.findMany({
    where: {
      ...(channel && channel !== "ALL" ? { channel: channel as OrderChannel } : {}),
      ...(status && status !== "ALL" ? { status: status as OrderStatus } : {}),
      ...(search
        ? {
            OR: [
              { orderNumber: { contains: search, mode: "insensitive" } },
              { customer: { name: { contains: search, mode: "insensitive" } } },
              { customer: { phone: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: {
      customer: { select: { id: true, name: true, phone: true, email: true } },
      cashier: { select: { name: true } },
      items: {
        include: {
          variant: {
            select: {
              sku: true,
              imageUrl: true,
              product: { select: { imageUrl: true } },
            },
          },
        },
      },
    },
    orderBy: { orderedAt: "desc" },
    take: 100,
  });

  res.json(orders);
});

posRouter.patch(
  "/orders/:id/status",
  requireAuth,
  requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER, Role.SALES_STAFF, Role.CASHIER),
  async (req, res) => {
    const status = req.body?.status as OrderStatus;
    if (!Object.values(OrderStatus).includes(status)) {
      res.status(400).json({ error: "Invalid order status" });
      return;
    }

    const updated = await prisma.order.update({
      where: { id: String(req.params.id) },
      data: { status },
    });

    await writeAuditLog({
      userId: req.user!.id,
      action: "UPDATE_ORDER_STATUS",
      entity: "Order",
      entityId: updated.id,
      details: { orderNumber: updated.orderNumber, status },
    });

    res.json(updated);
  }
);

const posSaleSchema = z.object({
  customerId: z.string().optional(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  paymentMethod: z.enum(["CASH", "UPI", "CARD", "SPLIT"]).default("UPI"),
  taxMode: z.enum(["INCLUSIVE", "EXCLUSIVE", "NONE"]).default("INCLUSIVE"),
  gstRateOverride: z.number().min(0).max(28).optional(),
  discountAmount: z.number().min(0).default(0),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        variantId: z.string(),
        quantity: z.number().int().min(1),
      })
    )
    .min(1),
});

posRouter.post(
  "/pos/sales",
  requireAuth,
  requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER, Role.CASHIER),
  async (req, res) => {
    const parsed = posSaleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid POS sale data" });
      return;
    }

    const d = parsed.data;
    const store = await prisma.store.findFirst({ where: { isMain: true } });
    if (!store) {
      res.status(400).json({ error: "Main store not found" });
      return;
    }

    try {
      const order = await prisma.$transaction(async (tx) => {
        let customerId = d.customerId;
        if (!customerId && d.customerName?.trim()) {
          if (d.customerPhone?.trim()) {
            const existing = await tx.customer.findUnique({ where: { phone: d.customerPhone.trim() } });
            if (existing) {
              customerId = existing.id;
            } else {
              const c = await tx.customer.create({
                data: { name: d.customerName.trim(), phone: d.customerPhone.trim() },
              });
              customerId = c.id;
            }
          } else {
            const c = await tx.customer.create({ data: { name: d.customerName.trim() } });
            customerId = c.id;
          }
        }

        let subtotal = 0;
        let taxAmount = 0;
        const preparedItems: Array<{
          variantId: string;
          title: string;
          sku: string;
          quantity: number;
          unitPrice: number;
          gstRate: number;
          taxAmount: number;
          totalPrice: number;
        }> = [];

        for (const item of d.items) {
          const variant = await tx.productVariant.findUnique({
            where: { id: item.variantId },
            include: { product: true },
          });
          if (!variant) throw new Error("Product variant not found");

          const bal = await tx.inventoryBalance.findUnique({
            where: { variantId_storeId: { variantId: variant.id, storeId: store.id } },
          });
          if (!bal || bal.availableQty < item.quantity) {
            throw new Error(`Insufficient stock for ${variant.product.name} (${variant.sku})`);
          }

          const lineGross = variant.sellingPrice * item.quantity;
          const gstRate =
            d.taxMode === "NONE"
              ? 0
              : d.gstRateOverride !== undefined
              ? d.gstRateOverride
              : variant.product.gstRate || 5;

          let basePrice = lineGross;
          let lineTax = 0;
          let lineTotal = lineGross;

          if (d.taxMode === "INCLUSIVE" && gstRate > 0) {
            basePrice = lineGross / (1 + gstRate / 100);
            lineTax = lineGross - basePrice;
            lineTotal = lineGross;
          } else if (d.taxMode === "EXCLUSIVE" && gstRate > 0) {
            basePrice = lineGross;
            lineTax = lineGross * (gstRate / 100);
            lineTotal = basePrice + lineTax;
          }

          subtotal += basePrice;
          taxAmount += lineTax;

          preparedItems.push({
            variantId: variant.id,
            title: `${variant.product.name}${variant.size ? ` (${variant.size})` : ""}`,
            sku: variant.sku,
            quantity: item.quantity,
            unitPrice: variant.sellingPrice,
            gstRate,
            taxAmount: Math.round(lineTax * 100) / 100,
            totalPrice: Math.round(lineTotal * 100) / 100,
          });
        }

        const totalAmount = Math.max(0, Math.round((subtotal + taxAmount - d.discountAmount) * 100) / 100);
        const orderNumber = `POS-${Date.now().toString().slice(-5)}`;

        const createdOrder = await tx.order.create({
          data: {
            orderNumber,
            channel: OrderChannel.POS,
            status: OrderStatus.COMPLETED,
            storeId: store.id,
            customerId,
            cashierId: req.user!.id,
            paymentMethod: d.paymentMethod,
            subtotal: Math.round(subtotal * 100) / 100,
            taxAmount: Math.round(taxAmount * 100) / 100,
            discountAmount: d.discountAmount,
            totalAmount,
            notes: d.notes,
            items: { create: preparedItems },
          },
          include: {
            customer: true,
            items: true,
            store: { select: { name: true, city: true, address: true, phone: true, gstin: true } },
          },
        });

        // Deduct inventory & write ledger
        for (const item of preparedItems) {
          const bal = await tx.inventoryBalance.findUnique({
            where: { variantId_storeId: { variantId: item.variantId, storeId: store.id } },
          });
          const newAvail = (bal?.availableQty || 0) - item.quantity;
          await tx.inventoryBalance.update({
            where: { id: bal!.id },
            data: { availableQty: newAvail },
          });
          await tx.stockMovement.create({
            data: {
              variantId: item.variantId,
              storeId: store.id,
              userId: req.user!.id,
              type: MovementType.POS_SALE,
              quantity: -item.quantity,
              balanceAfter: newAvail,
              referenceType: "POS_ORDER",
              referenceId: createdOrder.orderNumber,
              notes: `POS Sale ${createdOrder.orderNumber}`,
            },
          });
        }

        if (customerId) {
          await tx.customer.update({
            where: { id: customerId },
            data: {
              totalSpent: { increment: totalAmount },
              ordersCount: { increment: 1 },
              loyaltyPoints: { increment: Math.floor(totalAmount / 100) },
            },
          });
        }

        return createdOrder;
      });

      // Push updated stock balances to WooCommerce
      await Promise.all(
        order.items
          .filter((it) => it.variantId)
          .map(async (it) => {
            const bal = await prisma.inventoryBalance.findUnique({
              where: { variantId_storeId: { variantId: it.variantId!, storeId: store.id } },
            });
            if (bal) await pushStockToWooCommerce(it.variantId!, bal.availableQty);
          })
      );

      await writeAuditLog({
        userId: req.user!.id,
        action: "POS_SALE",
        entity: "Order",
        entityId: order.id,
        details: { orderNumber: order.orderNumber, totalAmount: order.totalAmount },
      });

      invalidateCache("inventory:");
      invalidateCache("catalog:");
      invalidateCache("dashboard:");

      res.status(201).json(order);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : "POS sale failed" });
    }
  }
);
