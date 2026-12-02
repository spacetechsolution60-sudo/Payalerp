import { Router } from "express";
import { prisma, OrderChannel, OrderStatus } from "@payalerp/database";
import { requireAuth } from "../middleware/auth";
import { getCached, setCached } from "../lib/cache";

export const dashboardRouter = Router();

dashboardRouter.get("/summary", requireAuth, async (req, res) => {
  const range = (req.query.range as string) || "7d";
  const cacheKey = `dashboard:${range}`;
  const cached = getCached<object>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysBack = range === "30d" ? 30 : 7;
  const rangeStart = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);

  const [orders, balances, recentOrders, lastSync] = await Promise.all([
    prisma.order.findMany({
      where: {
        orderedAt: { gte: rangeStart },
        status: { not: OrderStatus.CANCELLED },
      },
      select: {
        id: true,
        channel: true,
        status: true,
        totalAmount: true,
        orderedAt: true,
      },
    }),
    prisma.inventoryBalance.findMany({
      include: {
        variant: {
          include: {
            product: { select: { name: true, imageUrl: true } },
          },
        },
      },
    }),
    prisma.order.findMany({
      take: 6,
      orderBy: { orderedAt: "desc" },
      include: {
        customer: { select: { name: true } },
      },
    }),
    prisma.integrationSyncLog.findFirst({
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const todaysSales = orders
    .filter((o) => o.orderedAt >= startOfToday)
    .reduce((sum, o) => sum + o.totalAmount, 0);

  const onlineOrdersCount = orders.filter((o) => o.channel === OrderChannel.WEBSITE).length;
  const awaitingProcessing = orders.filter(
    (o) => o.channel === OrderChannel.WEBSITE && (o.status === OrderStatus.PENDING || o.status === OrderStatus.PROCESSING)
  ).length;

  const totalStockUnits = balances.reduce((sum, b) => sum + b.availableQty, 0);
  const lowStockItems = balances
    .filter((b) => b.availableQty <= b.lowStockThreshold)
    .sort((a, b) => a.availableQty - b.availableQty);

  // 7-day Sales Performance
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const salesTrend: Array<{ day: string; pos: number; website: number; total: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const nextD = new Date(d.getTime() + 24 * 60 * 60 * 1000);
    const dayOrders = orders.filter((o) => o.orderedAt >= d && o.orderedAt < nextD);
    const posAmt = dayOrders.filter((o) => o.channel === OrderChannel.POS).reduce((s, o) => s + o.totalAmount, 0);
    const webAmt = dayOrders.filter((o) => o.channel === OrderChannel.WEBSITE).reduce((s, o) => s + o.totalAmount, 0);
    salesTrend.push({
      day: dayNames[d.getDay()],
      pos: Math.round(posAmt),
      website: Math.round(webAmt),
      total: Math.round(posAmt + webAmt),
    });
  }

  // Channel Performance
  const posTotal = orders.filter((o) => o.channel === OrderChannel.POS).reduce((s, o) => s + o.totalAmount, 0);
  const webTotal = orders.filter((o) => o.channel === OrderChannel.WEBSITE).reduce((s, o) => s + o.totalAmount, 0);
  const otherTotal = orders.filter((o) => o.channel === OrderChannel.OTHER).reduce((s, o) => s + o.totalAmount, 0);
  const grandTotal = posTotal + webTotal + otherTotal;

  const payload = {
    kpis: {
      todaysSales: Math.round(todaysSales),
      onlineOrdersCount,
      awaitingProcessing,
      totalStockUnits,
      lowStockAlerts: lowStockItems.length,
    },
    salesTrend,
    channelPerformance: {
      totalSales: Math.round(grandTotal),
      channels: [
        {
          name: "Shop POS",
          amount: Math.round(posTotal),
          percentage: grandTotal > 0 ? Math.round((posTotal / grandTotal) * 100) : 0,
          color: "#16a34a",
        },
        {
          name: "Website",
          amount: Math.round(webTotal),
          percentage: grandTotal > 0 ? Math.round((webTotal / grandTotal) * 100) : 0,
          color: "#7c3aed",
        },
        {
          name: "Other",
          amount: Math.round(otherTotal),
          percentage: grandTotal > 0 ? Math.round((otherTotal / grandTotal) * 100) : 0,
          color: "#94a3b8",
        },
      ],
    },
    recentTransactions: recentOrders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customer?.name || "Walk-in Customer",
      channel: o.channel,
      orderedAt: o.orderedAt,
      totalAmount: o.totalAmount,
      status: o.status,
    })),
    stockAttention: balances
      .sort((a, b) => a.availableQty - b.availableQty)
      .slice(0, 5)
      .map((b) => ({
        variantId: b.variantId,
        productName: b.variant.product.name,
        imageUrl: b.variant.imageUrl || b.variant.product.imageUrl,
        sku: b.variant.sku,
        availableQty: b.availableQty,
        status:
          b.availableQty <= 0
            ? "Out of Stock"
            : b.availableQty <= b.lowStockThreshold
            ? "Low Stock"
            : "In Stock",
      })),
    syncStatus: {
      lastSyncAt: lastSync?.createdAt || null,
      lastSyncStatus: lastSync?.status || "READY",
    },
  };

  setCached(cacheKey, payload, 15_000);
  res.json(payload);
});
