import React, { useEffect, useState } from "react";
import {
  ShoppingBag,
  ShoppingCart,
  Layers,
  AlertTriangle,
  ArrowRight,
  Calendar,
  TrendingUp,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { api, formatINR, getCachedValue } from "../lib/api";
import { AuthUser, DashboardSummary } from "../types";

interface DashboardPageProps {
  user: AuthUser;
  onNavigate: (tab: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ user, onNavigate }) => {
  const [range, setRange] = useState<"7d" | "30d">("7d");
  const [data, setData] = useState<DashboardSummary | null>(() =>
    getCachedValue<DashboardSummary>(`/dashboard/summary?range=7d`)
  );
  const [loading, setLoading] = useState(!data);

  const load = async () => {
    if (!getCachedValue(`/dashboard/summary?range=${range}`)) {
      setLoading(true);
    }
    try {
      const res = await api<DashboardSummary>(`/dashboard/summary?range=${range}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [range]);

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  };

  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="glass-card rounded-2xl h-32 animate-pulse bg-white/40" />
        ))}
      </div>
    );
  }

  const kpis = data?.kpis || {
    todaysSales: 0,
    onlineOrdersCount: 0,
    awaitingProcessing: 0,
    totalStockUnits: 0,
    lowStockAlerts: 0,
  };

  return (
    <div className="space-y-6">
      {/* Hero Greeting Banner */}
      <div className="glass-card rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 animate-fade-up relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-72 bg-gradient-to-l from-rose-200/40 via-amber-100/20 to-transparent pointer-events-none" />
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            {greeting()}, {user.name.split(" ")[0]} 👋
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Here&apos;s your live business summary for <span className="font-semibold text-[#6b1637]">Payal Trends</span> ({user.storeName}).
          </p>
        </div>

        <div className="flex items-center gap-3 z-10">
          <div className="glass-input rounded-xl px-3.5 py-2 flex items-center gap-2 text-xs font-medium text-slate-700">
            <Calendar className="w-4 h-4 text-[#6b1637]" />
            <span>{todayLabel}</span>
          </div>
          <button
            onClick={load}
            className="glass-input rounded-xl p-2.5 text-slate-600 hover:text-[#6b1637] cursor-pointer"
            title="Refresh dashboard"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="glass-card glass-card-lift rounded-2xl p-5 flex items-center gap-4 animate-fade-up" style={{ animationDelay: "50ms" }}>
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-600 shrink-0">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Today&apos;s Sales</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{formatINR(kpis.todaysSales)}</p>
            <p className="text-xs text-emerald-600 font-medium flex items-center gap-1 mt-0.5">
              <TrendingUp className="w-3 h-3" /> Live POS + Web
            </p>
          </div>
        </div>

        <div
          onClick={() => onNavigate("orders")}
          className="glass-card glass-card-lift rounded-2xl p-5 flex items-center gap-4 cursor-pointer animate-fade-up"
          style={{ animationDelay: "100ms" }}
        >
          <div className="w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-500/25 flex items-center justify-center text-violet-600 shrink-0">
            <ShoppingCart className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Online Orders</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{kpis.onlineOrdersCount}</p>
            <p className="text-xs text-amber-600 font-medium mt-0.5">
              {kpis.awaitingProcessing} awaiting processing
            </p>
          </div>
        </div>

        <div
          onClick={() => onNavigate("inventory")}
          className="glass-card glass-card-lift rounded-2xl p-5 flex items-center gap-4 cursor-pointer animate-fade-up"
          style={{ animationDelay: "150ms" }}
        >
          <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-600 shrink-0">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Total Stock Units</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{kpis.totalStockUnits}</p>
            <p className="text-xs text-slate-500 mt-0.5">Across all variants</p>
          </div>
        </div>

        <div
          onClick={() => onNavigate("inventory")}
          className="glass-card glass-card-lift rounded-2xl p-5 flex items-center gap-4 cursor-pointer animate-fade-up"
          style={{ animationDelay: "200ms" }}
        >
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-600 shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Low Stock Alerts</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{kpis.lowStockAlerts}</p>
            <p className="text-xs text-rose-600 font-medium mt-0.5">Needs replenishment</p>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-card rounded-2xl p-6 animate-fade-up" style={{ animationDelay: "240ms" }}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Sales Performance</h3>
              <p className="text-xs text-slate-500">Revenue trend across POS &amp; Website</p>
            </div>
            <select
              value={range}
              onChange={(e) => setRange(e.target.value as "7d" | "30d")}
              className="glass-input rounded-xl px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="7d">This Week</option>
              <option value="30d">Last 30 Days</option>
            </select>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.salesTrend || []}>
                <defs>
                  <linearGradient id="payalBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#16a34a" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#86efac" stopOpacity={0.55} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#64748b" }} tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                <Tooltip
                  formatter={(value: number) => [formatINR(value), "Sales"]}
                  contentStyle={{
                    borderRadius: "14px",
                    background: "rgba(255,255,255,0.92)",
                    backdropFilter: "blur(12px)",
                    border: "1px solid rgba(255,255,255,0.9)",
                    boxShadow: "0 10px 25px rgba(0,0,0,0.08)",
                  }}
                />
                <Bar dataKey="total" fill="url(#payalBarGrad)" radius={[8, 8, 2, 2]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6 animate-fade-up" style={{ animationDelay: "280ms" }}>
          <h3 className="text-base font-bold text-slate-900">Channel Performance</h3>
          <p className="text-xs text-slate-500 mb-3">POS vs Website share</p>

          <div className="h-48 relative flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.channelPerformance.channels || []}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={76}
                  paddingAngle={4}
                >
                  {(data?.channelPerformance.channels || []).map((c, idx) => (
                    <Cell key={idx} fill={c.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: number) => formatINR(value)} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-lg font-bold text-slate-900">
                {formatINR(data?.channelPerformance.totalSales || 0)}
              </span>
              <span className="text-[11px] text-slate-500">Total Sales</span>
            </div>
          </div>

          <div className="space-y-2.5 mt-2">
            {(data?.channelPerformance.channels || []).map((c) => (
              <div key={c.name} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="font-medium text-slate-700">{c.name}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-500">{c.percentage}%</span>
                  <span className="font-semibold text-slate-900">{formatINR(c.amount)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Transactions */}
        <div className="glass-card rounded-2xl p-6 animate-fade-up" style={{ animationDelay: "320ms" }}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Recent Transactions</h3>
              <p className="text-xs text-slate-500">Latest orders and sales across all channels</p>
            </div>
            <button
              onClick={() => onNavigate("orders")}
              className="text-xs font-semibold text-[#6b1637] hover:underline flex items-center gap-1 cursor-pointer"
            >
              View All Orders <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-slate-400 border-b border-slate-200/70">
                  <th className="pb-2.5 font-semibold">ORDER ID</th>
                  <th className="pb-2.5 font-semibold">CUSTOMER</th>
                  <th className="pb-2.5 font-semibold">CHANNEL</th>
                  <th className="pb-2.5 font-semibold">AMOUNT</th>
                  <th className="pb-2.5 font-semibold text-right">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100/80">
                {(data?.recentTransactions || []).map((tx) => (
                  <tr key={tx.id} className="hover:bg-white/50 transition">
                    <td className="py-3 font-semibold text-slate-800">{tx.orderNumber}</td>
                    <td className="py-3 text-slate-600">{tx.customerName}</td>
                    <td className="py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          tx.channel === "WEBSITE"
                            ? "bg-violet-100 text-violet-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {tx.channel}
                      </span>
                    </td>
                    <td className="py-3 font-semibold text-slate-900">{formatINR(tx.totalAmount)}</td>
                    <td className="py-3 text-right">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          tx.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-700"
                            : tx.status === "PROCESSING"
                            ? "bg-amber-100 text-amber-700"
                            : "bg-indigo-100 text-indigo-700"
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Stock Attention */}
        <div className="glass-card rounded-2xl p-6 animate-fade-up" style={{ animationDelay: "360ms" }}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Stock Attention</h3>
              <p className="text-xs text-slate-500">Products that need your attention</p>
            </div>
            <button
              onClick={() => onNavigate("inventory")}
              className="text-xs font-semibold text-[#6b1637] hover:underline flex items-center gap-1 cursor-pointer"
            >
              View Inventory <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {(data?.stockAttention || []).map((item) => (
              <div
                key={item.variantId}
                className="flex items-center justify-between p-2.5 rounded-xl bg-white/50 border border-white/70 hover:bg-white/80 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={
                      item.imageUrl ||
                      "https://images.unsplash.com/photo-1583391733956-6c78276477e2?auto=format&fit=crop&w=120&q=60"
                    }
                    alt={item.productName}
                    className="w-10 h-10 rounded-xl object-cover border border-white shadow-sm shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 truncate">{item.productName}</p>
                    <p className="text-[11px] text-slate-500">{item.sku}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-bold text-slate-800">{item.availableQty} units</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      item.status === "Out of Stock"
                        ? "bg-rose-100 text-rose-700"
                        : item.status === "Low Stock"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
