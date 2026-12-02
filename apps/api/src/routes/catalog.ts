import { Router } from "express";
import { z } from "zod";
import { prisma, MovementType, Role } from "@payalerp/database";
import { requireAuth, requireRole, writeAuditLog } from "../middleware/auth";
import { getCached, invalidateCache, setCached } from "../lib/cache";

export const catalogRouter = Router();

catalogRouter.get("/categories", requireAuth, async (_req, res) => {
  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true } } },
  });
  res.json(categories);
});

catalogRouter.get("/products", requireAuth, async (req, res) => {
  const search = ((req.query.search as string) || "").trim();
  const categoryId = (req.query.categoryId as string) || undefined;

  if (!search && !categoryId) {
    const cached = getCached<object[]>("catalog:products");
    if (cached) {
      res.json(cached);
      return;
    }
  }

  const products = await prisma.product.findMany({
    where: {
      ...(categoryId ? { categoryId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { variants: { some: { sku: { contains: search, mode: "insensitive" } } } },
              { variants: { some: { barcode: { contains: search, mode: "insensitive" } } } },
            ],
          }
        : {}),
    },
    include: {
      category: true,
      variants: {
        include: {
          inventoryBalances: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  if (!search && !categoryId) {
    setCached("catalog:products", products, 20_000);
  }
  res.json(products);
});

const createProductSchema = z.object({
  name: z.string().min(2),
  categoryName: z.string().optional(),
  hsnCode: z.string().optional(),
  gstRate: z.number().min(0).max(28).default(5),
  imageUrl: z.string().optional(),
  sku: z.string().min(2),
  barcode: z.string().optional(),
  size: z.string().optional(),
  color: z.string().optional(),
  mrp: z.number().min(0),
  sellingPrice: z.number().min(0),
  purchaseCost: z.number().min(0).default(0),
  openingQty: z.number().int().min(0).default(0),
});

catalogRouter.post(
  "/products",
  requireAuth,
  requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER, Role.INVENTORY_STAFF),
  async (req, res) => {
    const parsed = createProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid product data" });
      return;
    }

    const d = parsed.data;
    const existingSku = await prisma.productVariant.findUnique({ where: { sku: d.sku.trim() } });
    if (existingSku) {
      res.status(409).json({ error: `SKU ${d.sku} already exists` });
      return;
    }

    const store = await prisma.store.findFirst({ where: { isMain: true } });
    if (!store) {
      res.status(400).json({ error: "Main store not found" });
      return;
    }

    let categoryId: string | undefined;
    if (d.categoryName?.trim()) {
      const slug = d.categoryName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const cat = await prisma.category.upsert({
        where: { slug },
        update: {},
        create: { name: d.categoryName.trim(), slug },
      });
      categoryId = cat.id;
    }

    const slug = `${d.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`;

    const product = await prisma.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: {
          name: d.name.trim(),
          slug,
          categoryId,
          hsnCode: d.hsnCode || "6204",
          gstRate: d.gstRate,
          imageUrl: d.imageUrl || null,
        },
      });

      const variant = await tx.productVariant.create({
        data: {
          productId: p.id,
          sku: d.sku.trim(),
          barcode: d.barcode?.trim() || null,
          size: d.size || "Free Size",
          color: d.color || "Standard",
          mrp: d.mrp,
          sellingPrice: d.sellingPrice,
          purchaseCost: d.purchaseCost,
          imageUrl: d.imageUrl || null,
        },
      });

      await tx.inventoryBalance.create({
        data: {
          variantId: variant.id,
          storeId: store.id,
          availableQty: d.openingQty,
          lowStockThreshold: 5,
        },
      });

      if (d.openingQty > 0) {
        await tx.stockMovement.create({
          data: {
            variantId: variant.id,
            storeId: store.id,
            userId: req.user!.id,
            type: MovementType.OPENING,
            quantity: d.openingQty,
            balanceAfter: d.openingQty,
            referenceType: "MANUAL_CREATE",
            notes: "Opening stock on product creation",
          },
        });
      }

      return tx.product.findUnique({
        where: { id: p.id },
        include: { category: true, variants: { include: { inventoryBalances: true } } },
      });
    });

    await writeAuditLog({
      userId: req.user!.id,
      action: "CREATE_PRODUCT",
      entity: "Product",
      entityId: product?.id,
      details: { name: d.name, sku: d.sku },
    });

    invalidateCache("catalog:");
    invalidateCache("inventory:");
    invalidateCache("dashboard:");

    res.status(201).json(product);
  }
);
