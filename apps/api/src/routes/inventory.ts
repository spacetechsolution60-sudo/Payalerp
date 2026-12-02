import { Router } from "express";
import { z } from "zod";
import { prisma, AuditStatus, MovementType, Role } from "@payalerp/database";
import { requireAuth, requireRole, writeAuditLog } from "../middleware/auth";
import { pushStockToWooCommerce } from "../integrations/woocommerce";
import { getCached, invalidateCache, setCached } from "../lib/cache";

export const inventoryRouter = Router();

inventoryRouter.get("/balances", requireAuth, async (req, res) => {
  const search = ((req.query.search as string) || "").trim();
  const filter = (req.query.filter as string) || "all";

  if (!search && filter === "all") {
    const cached = getCached<object[]>("inventory:balances");
    if (cached) {
      res.json(cached);
      return;
    }
  }

  const balances = await prisma.inventoryBalance.findMany({
    where: search
      ? {
          variant: {
            OR: [
              { sku: { contains: search, mode: "insensitive" } },
              { product: { name: { contains: search, mode: "insensitive" } } },
            ],
          },
        }
      : undefined,
    include: {
      store: { select: { name: true, city: true } },
      variant: {
        include: {
          product: { select: { name: true, imageUrl: true, gstRate: true } },
        },
      },
    },
    orderBy: { availableQty: "asc" },
  });

  const filtered =
    filter === "low"
      ? balances.filter((b) => b.availableQty <= b.lowStockThreshold)
      : filter === "out"
      ? balances.filter((b) => b.availableQty <= 0)
      : balances;

  if (!search && filter === "all") {
    setCached("inventory:balances", filtered, 20_000);
  }
  res.json(filtered);
});

inventoryRouter.get("/movements", requireAuth, async (_req, res) => {
  const movements = await prisma.stockMovement.findMany({
    take: 100,
    orderBy: { createdAt: "desc" },
    include: {
      user: { select: { name: true } },
      variant: {
        select: {
          sku: true,
          size: true,
          color: true,
          product: { select: { name: true } },
        },
      },
    },
  });
  res.json(movements);
});

const adjustSchema = z.object({
  variantId: z.string(),
  quantityDelta: z.number().int().refine((n) => n !== 0, "Quantity change cannot be 0"),
  type: z.enum(["INWARD", "OUTWARD", "ADJUSTMENT", "RETURN"]),
  notes: z.string().min(2),
});

inventoryRouter.post(
  "/adjust",
  requireAuth,
  requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER, Role.INVENTORY_STAFF),
  async (req, res) => {
    const parsed = adjustSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid adjustment" });
      return;
    }

    const { variantId, quantityDelta, type, notes } = parsed.data;
    const store = await prisma.store.findFirst({ where: { isMain: true } });
    if (!store) {
      res.status(400).json({ error: "Store not found" });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const bal = await tx.inventoryBalance.findUnique({
        where: { variantId_storeId: { variantId, storeId: store.id } },
      });
      if (!bal) throw new Error("Inventory balance record not found");

      const newQty = bal.availableQty + quantityDelta;
      if (newQty < 0) throw new Error("Insufficient stock for outward adjustment");

      const updated = await tx.inventoryBalance.update({
        where: { id: bal.id },
        data: { availableQty: newQty },
      });

      await tx.stockMovement.create({
        data: {
          variantId,
          storeId: store.id,
          userId: req.user!.id,
          type: type as MovementType,
          quantity: quantityDelta,
          balanceAfter: newQty,
          referenceType: "MANUAL_ADJUSTMENT",
          notes,
        },
      });

      return updated;
    });

    const wooSync = await pushStockToWooCommerce(variantId, result.availableQty);
    invalidateCache("inventory:");
    invalidateCache("catalog:");
    invalidateCache("dashboard:");

    await writeAuditLog({
      userId: req.user!.id,
      action: "STOCK_ADJUSTMENT",
      entity: "InventoryBalance",
      entityId: result.id,
      details: { variantId, quantityDelta, type, notes, wooSync },
    });

    res.json({ ...result, wooSync });
  }
);

// Stock Audits
inventoryRouter.get("/audits", requireAuth, async (_req, res) => {
  const audits = await prisma.stockAudit.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      createdBy: { select: { name: true } },
      approvedBy: { select: { name: true } },
      items: {
        include: {
          variant: {
            select: {
              sku: true,
              size: true,
              color: true,
              product: { select: { name: true, imageUrl: true } },
            },
          },
        },
      },
    },
  });
  res.json(audits);
});

const createAuditSchema = z.object({
  notes: z.string().optional(),
  items: z.array(
    z.object({
      variantId: z.string(),
      countedQty: z.number().int().min(0),
      reason: z.string().optional(),
    })
  ).min(1),
});

inventoryRouter.post(
  "/audits",
  requireAuth,
  requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER, Role.INVENTORY_STAFF, Role.AUDITOR),
  async (req, res) => {
    const parsed = createAuditSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid audit data" });
      return;
    }

    const store = await prisma.store.findFirst({ where: { isMain: true } });
    if (!store) {
      res.status(400).json({ error: "Store not found" });
      return;
    }

    const auditNumber = `AUD-${Date.now().toString().slice(-6)}`;

    const audit = await prisma.$transaction(async (tx) => {
      const created = await tx.stockAudit.create({
        data: {
          auditNumber,
          storeId: store.id,
          status: AuditStatus.PENDING_APPROVAL,
          notes: parsed.data.notes || "Physical stock audit",
          createdById: req.user!.id,
        },
      });

      for (const item of parsed.data.items) {
        const bal = await tx.inventoryBalance.findUnique({
          where: { variantId_storeId: { variantId: item.variantId, storeId: store.id } },
        });
        const systemQty = bal?.availableQty ?? 0;
        const variance = item.countedQty - systemQty;

        await tx.stockAuditItem.create({
          data: {
            auditId: created.id,
            variantId: item.variantId,
            systemQty,
            countedQty: item.countedQty,
            variance,
            reason: item.reason,
          },
        });
      }

      return tx.stockAudit.findUnique({
        where: { id: created.id },
        include: {
          createdBy: { select: { name: true } },
          items: { include: { variant: { include: { product: true } } } },
        },
      });
    });

    await writeAuditLog({
      userId: req.user!.id,
      action: "CREATE_STOCK_AUDIT",
      entity: "StockAudit",
      entityId: audit?.id,
      details: { auditNumber },
    });

    res.status(201).json(audit);
  }
);

inventoryRouter.post(
  "/audits/:id/approve",
  requireAuth,
  requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER),
  async (req, res) => {
    const auditId = String(req.params.id);
    const audit = await prisma.stockAudit.findUnique({
      where: { id: auditId },
      include: { items: true },
    });

    if (!audit) {
      res.status(404).json({ error: "Audit not found" });
      return;
    }
    if (audit.status === AuditStatus.APPROVED) {
      res.status(400).json({ error: "Audit already approved" });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      for (const item of audit.items) {
        if (item.variance !== 0) {
          await tx.inventoryBalance.upsert({
            where: { variantId_storeId: { variantId: item.variantId, storeId: audit.storeId } },
            update: { availableQty: item.countedQty },
            create: {
              variantId: item.variantId,
              storeId: audit.storeId,
              availableQty: item.countedQty,
            },
          });

          await tx.stockMovement.create({
            data: {
              variantId: item.variantId,
              storeId: audit.storeId,
              userId: req.user!.id,
              type: MovementType.AUDIT_ADJUSTMENT,
              quantity: item.variance,
              balanceAfter: item.countedQty,
              referenceType: "STOCK_AUDIT",
              referenceId: audit.auditNumber,
              notes: item.reason || `Reconciled via ${audit.auditNumber}`,
            },
          });
        }
      }

      return tx.stockAudit.update({
        where: { id: auditId },
        data: {
          status: AuditStatus.APPROVED,
          approvedById: req.user!.id,
          approvedAt: new Date(),
        },
      });
    });

    await Promise.all(
      audit.items
        .filter((item) => item.variance !== 0)
        .map((item) => pushStockToWooCommerce(item.variantId, item.countedQty))
    );

    await writeAuditLog({
      userId: req.user!.id,
      action: "APPROVE_STOCK_AUDIT",
      entity: "StockAudit",
      entityId: auditId,
      details: { auditNumber: audit.auditNumber },
    });

    res.json(updated);
  }
);
