export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  storeId: string | null;
  storeName: string;
  storeCity: string;
}

export interface DashboardSummary {
  kpis: {
    todaysSales: number;
    onlineOrdersCount: number;
    awaitingProcessing: number;
    totalStockUnits: number;
    lowStockAlerts: number;
  };
  salesTrend: Array<{ day: string; pos: number; website: number; total: number }>;
  channelPerformance: {
    totalSales: number;
    channels: Array<{ name: string; amount: number; percentage: number; color: string }>;
  };
  recentTransactions: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    channel: "POS" | "WEBSITE" | "OTHER";
    orderedAt: string;
    totalAmount: number;
    status: string;
  }>;
  stockAttention: Array<{
    variantId: string;
    productName: string;
    imageUrl: string | null;
    sku: string;
    availableQty: number;
    status: "In Stock" | "Low Stock" | "Out of Stock";
  }>;
  syncStatus: {
    lastSyncAt: string | null;
    lastSyncStatus: string;
  };
}

export interface ProductVariant {
  id: string;
  sku: string;
  barcode: string | null;
  size: string | null;
  color: string | null;
  mrp: number;
  sellingPrice: number;
  purchaseCost: number;
  imageUrl: string | null;
  wooVariationId: number | null;
  inventoryBalances: Array<{
    id: string;
    availableQty: number;
    reservedQty: number;
    lowStockThreshold: number;
  }>;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  brand: string;
  imageUrl: string | null;
  hsnCode: string | null;
  gstRate: number;
  wooProductId: number | null;
  category: { id: string; name: string } | null;
  variants: ProductVariant[];
}

export interface InventoryBalanceRow {
  id: string;
  variantId: string;
  availableQty: number;
  reservedQty: number;
  blockedQty: number;
  lowStockThreshold: number;
  store: { name: string; city: string };
  variant: {
    id: string;
    sku: string;
    size: string | null;
    color: string | null;
    sellingPrice: number;
    purchaseCost: number;
    imageUrl: string | null;
    product: { name: string; imageUrl: string | null; gstRate: number };
  };
}

export interface OrderRow {
  id: string;
  orderNumber: string;
  channel: "POS" | "WEBSITE" | "OTHER";
  status: string;
  paymentMethod: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  orderedAt: string;
  customer: { id: string; name: string; phone: string | null; email: string | null } | null;
  cashier: { name: string } | null;
  store?: { name: string; city: string; address: string | null; phone: string | null; gstin: string | null } | null;
  items: Array<{
    id: string;
    title: string;
    sku: string | null;
    quantity: number;
    unitPrice: number;
    gstRate?: number;
    taxAmount?: number;
    totalPrice: number;
  }>;
}

export interface CustomerRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  totalSpent: number;
  ordersCount: number;
  loyaltyPoints: number;
  orders: Array<{
    id: string;
    orderNumber: string;
    channel: string;
    totalAmount: number;
    status: string;
    orderedAt: string;
  }>;
}
