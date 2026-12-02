import { Router } from "express";
import { prisma, Role } from "@payalerp/database";
import { requireAuth, requireRole, writeAuditLog } from "../middleware/auth";
import { getWooConfig, syncWooOrders, syncWooProducts, testWooConnection } from "../integrations/woocommerce";

export const integrationsRouter = Router();

integrationsRouter.get("/woocommerce/config", requireAuth, async (_req, res) => {
  const cfg = getWooConfig();
  const logs = await prisma.integrationSyncLog.findMany({
    take: 15,
    orderBy: { createdAt: "desc" },
  });
  res.json({
    storeUrl: cfg.url,
    keyConfigured: Boolean(cfg.consumerKey && cfg.consumerSecret),
    keyPrefix: cfg.consumerKey ? `${cfg.consumerKey.slice(0, 10)}••••` : "Not configured",
    logs,
  });
});

integrationsRouter.post("/woocommerce/test", requireAuth, async (req, res) => {
  try {
    const overrideUrl = typeof req.body?.storeUrl === "string" ? req.body.storeUrl : undefined;
    const status = await testWooConnection(overrideUrl);
    res.json(status);
  } catch (err) {
    res.status(502).json({
      connected: false,
      error: err instanceof Error ? err.message : "Failed to reach WooCommerce API",
    });
  }
});

integrationsRouter.post(
  "/woocommerce/sync-products",
  requireAuth,
  requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER, Role.INVENTORY_STAFF),
  async (req, res) => {
    const store = await prisma.store.findFirst({ where: { isMain: true } });
    if (!store) {
      res.status(400).json({ error: "Main store not found" });
      return;
    }

    try {
      const overrideUrl = typeof req.body?.storeUrl === "string" ? req.body.storeUrl : undefined;
      const result = await syncWooProducts(store.id, req.user!.id, overrideUrl);
      await writeAuditLog({
        userId: req.user!.id,
        action: "WOO_SYNC_PRODUCTS",
        entity: "Integration",
        details: result,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : "Product sync failed",
      });
    }
  }
);

integrationsRouter.post(
  "/woocommerce/sync-orders",
  requireAuth,
  requireRole(Role.SUPER_ADMIN, Role.STORE_MANAGER, Role.SALES_STAFF),
  async (req, res) => {
    const store = await prisma.store.findFirst({ where: { isMain: true } });
    if (!store) {
      res.status(400).json({ error: "Main store not found" });
      return;
    }

    try {
      const overrideUrl = typeof req.body?.storeUrl === "string" ? req.body.storeUrl : undefined;
      const result = await syncWooOrders(store.id, req.user!.id, overrideUrl);
      await writeAuditLog({
        userId: req.user!.id,
        action: "WOO_SYNC_ORDERS",
        entity: "Integration",
        details: result,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : "Order sync failed",
      });
    }
  }
);
