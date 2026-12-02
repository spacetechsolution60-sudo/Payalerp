import React, { useEffect, useState } from "react";
import { RefreshCw, Search, Eye, X } from "lucide-react";
import { api, formatINR, getCachedValue } from "../lib/api";
import { OrderRow } from "../types";

export const OrdersPage: React.FC = () => {
  const [channel, setChannel] = useState("ALL");
  const [search, setSearch] = useState("");
  const [orders, setOrders] = useState<OrderRow[]>(
    () => getCachedValue<OrderRow[]>("/orders?channel=ALL&search=") || []
  );
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState("");
  const [selected, setSelected] = useState<OrderRow | null>(null);

  const load = async () => {
    const res = await api<OrderRow[]>(
      `/orders?channel=${channel}&search=${encodeURIComponent(search)}`
    );
    setOrders(res);
  };

  useEffect(() => {
    load();
  }, [channel, search]);

  const syncOrders = async () => {
    setSyncing(true);
    setMsg("");
    try {
      const res = await api<{ syncedCount: number }>("/integrations/woocommerce/sync-orders", {
        method: "POST",
      });
      setMsg(`Synced ${res.syncedCount} new orders from payaltrends.com`);
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Order sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    await api(`/orders/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await load();
    if (selected?.id === id) {
      setSelected({ ...selected, status });
    }
  };

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order # or customer..."
              className="w-full glass-input rounded-xl pl-10 pr-4 py-2 text-xs"
            />
          </div>
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className="glass-input rounded-xl px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">All Channels</option>
            <option value="WEBSITE">Website (WooCommerce)</option>
            <option value="POS">Shop POS</option>
          </select>
        </div>

        <button
          onClick={syncOrders}
          disabled={syncing}
          className="rounded-xl px-4 py-2 text-xs font-semibold bg-gradient-to-r from-[#5b122f] to-[#8b264d] text-white shadow flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing..." : "Sync Website Orders"}
        </button>
      </div>

      {msg && (
        <div className="glass-card rounded-xl px-4 py-3 text-xs font-medium text-slate-800 border-l-4 border-l-violet-600">
          {msg}
        </div>
      )}

      <div className="glass-card rounded-2xl p-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-slate-400 border-b border-slate-200/70">
              <th className="pb-3 font-semibold">ORDER #</th>
              <th className="pb-3 font-semibold">DATE</th>
              <th className="pb-3 font-semibold">CUSTOMER</th>
              <th className="pb-3 font-semibold">CHANNEL</th>
              <th className="pb-3 font-semibold">PAYMENT</th>
              <th className="pb-3 font-semibold">TOTAL</th>
              <th className="pb-3 font-semibold">STATUS</th>
              <th className="pb-3 font-semibold text-right">VIEW</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-white/50">
                <td className="py-3 font-bold text-slate-900">{o.orderNumber}</td>
                <td className="py-3 text-slate-500">{new Date(o.orderedAt).toLocaleDateString("en-IN")}</td>
                <td className="py-3 text-slate-700">{o.customer?.name || "Walk-in Customer"}</td>
                <td className="py-3">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                      o.channel === "WEBSITE" ? "bg-violet-100 text-violet-700" : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {o.channel}
                  </span>
                </td>
                <td className="py-3 text-slate-600">{o.paymentMethod}</td>
                <td className="py-3 font-bold text-slate-900">{formatINR(o.totalAmount)}</td>
                <td className="py-3">
                  <select
                    value={o.status}
                    onChange={(e) => updateStatus(o.id, e.target.value)}
                    className="glass-input rounded-lg px-2 py-1 text-[11px] font-semibold"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="PROCESSING">PROCESSING</option>
                    <option value="SHIPPED">SHIPPED</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="CANCELLED">CANCELLED</option>
                    <option value="RETURNED">RETURNED</option>
                  </select>
                </td>
                <td className="py-3 text-right">
                  <button
                    onClick={() => setSelected(o)}
                    className="p-1.5 rounded-lg bg-white border hover:border-[#6b1637] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-modal rounded-3xl max-w-lg w-full p-6 animate-scale-in text-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Order {selected.orderNumber}</h3>
                <p className="text-slate-500">
                  {selected.customer?.name || "Walk-in"} • {selected.channel}
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              {selected.items.map((it) => (
                <div key={it.id} className="flex justify-between p-2.5 rounded-xl bg-white/70 border">
                  <div>
                    <p className="font-semibold text-slate-800">{it.title}</p>
                    <p className="text-slate-500">SKU: {it.sku || "N/A"} × {it.quantity}</p>
                  </div>
                  <span className="font-bold text-slate-900">{formatINR(it.totalPrice)}</span>
                </div>
              ))}
            </div>
            <div className="border-t pt-3 flex justify-between font-bold text-sm text-[#6b1637]">
              <span>Total Amount</span>
              <span>{formatINR(selected.totalAmount)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
