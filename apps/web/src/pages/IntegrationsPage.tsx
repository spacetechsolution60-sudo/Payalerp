import React, { useEffect, useState } from "react";
import { RefreshCw, CheckCircle2, XCircle, Globe, Cpu, ArrowDownToLine } from "lucide-react";
import { api } from "../lib/api";

interface WooConfigRes {
  storeUrl: string;
  keyConfigured: boolean;
  keyPrefix: string;
  logs: Array<{
    id: string;
    syncType: string;
    status: string;
    itemsSynced: number;
    errorMessage: string | null;
    createdAt: string;
  }>;
}

export const IntegrationsPage: React.FC = () => {
  const [config, setConfig] = useState<WooConfigRes | null>(null);
  const [storeUrl, setStoreUrl] = useState("https://payaltrends.com");
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    const res = await api<WooConfigRes>("/integrations/woocommerce/config");
    setConfig(res);
    if (res.storeUrl) setStoreUrl(res.storeUrl);
  };

  useEffect(() => {
    load();
  }, []);

  const testConnection = async () => {
    setBusy("test");
    setStatusMsg(null);
    try {
      const res = await api<{ connected: boolean; storeUrl: string; sampleProductCount: number }>(
        "/integrations/woocommerce/test",
        { method: "POST", body: JSON.stringify({ storeUrl }) }
      );
      setStatusMsg({
        ok: true,
        text: `Connected to ${res.storeUrl}! WooCommerce REST API v3 is live.`,
      });
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Connection failed",
      });
    } finally {
      setBusy(null);
    }
  };

  const syncProducts = async () => {
    setBusy("products");
    setStatusMsg(null);
    try {
      const res = await api<{ syncedCount: number }>("/integrations/woocommerce/sync-products", {
        method: "POST",
        body: JSON.stringify({ storeUrl }),
      });
      setStatusMsg({
        ok: true,
        text: `Imported/updated ${res.syncedCount} products & images from ${storeUrl}`,
      });
      await load();
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Product sync failed",
      });
    } finally {
      setBusy(null);
    }
  };

  const syncOrders = async () => {
    setBusy("orders");
    setStatusMsg(null);
    try {
      const res = await api<{ syncedCount: number }>("/integrations/woocommerce/sync-orders", {
        method: "POST",
        body: JSON.stringify({ storeUrl }),
      });
      setStatusMsg({
        ok: true,
        text: `Synced ${res.syncedCount} new website orders & customers from ${storeUrl}`,
      });
      await load();
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Order sync failed",
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* WooCommerce Card */}
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-violet-100 text-violet-700 flex items-center justify-center">
                <Globe className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">WooCommerce Store Sync</h3>
                <p className="text-xs text-slate-500">Products, Images, Variations &amp; Orders</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-semibold">
              {config?.keyConfigured ? "API Key Loaded" : "Key Missing"}
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <label className="font-semibold text-slate-600">Website URL</label>
            <input
              value={storeUrl}
              onChange={(e) => setStoreUrl(e.target.value)}
              className="w-full glass-input rounded-xl px-3.5 py-2"
            />
            <p className="text-[11px] text-slate-500">
              Consumer Key: <span className="font-mono font-semibold">{config?.keyPrefix || "..."}</span> (secured in backend .env)
            </p>
          </div>

          {statusMsg && (
            <div
              className={`rounded-xl p-3 text-xs flex items-start gap-2 ${
                statusMsg.ok ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-rose-50 text-rose-800 border border-rose-200"
              }`}
            >
              {statusMsg.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 shrink-0 mt-0.5" />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              onClick={testConnection}
              disabled={busy !== null}
              className="glass-input rounded-xl px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-white cursor-pointer"
            >
              {busy === "test" ? "Testing..." : "Test Connection"}
            </button>
            <button
              onClick={syncProducts}
              disabled={busy !== null}
              className="rounded-xl px-4 py-2 text-xs font-semibold bg-violet-600 text-white shadow flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowDownToLine className={`w-3.5 h-3.5 ${busy === "products" ? "animate-bounce" : ""}`} />
              {busy === "products" ? "Syncing Products..." : "Sync Products & Images"}
            </button>
            <button
              onClick={syncOrders}
              disabled={busy !== null}
              className="rounded-xl px-4 py-2 text-xs font-semibold bg-[#5b122f] text-white shadow flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy === "orders" ? "animate-spin" : ""}`} />
              {busy === "orders" ? "Syncing Orders..." : "Sync Website Orders"}
            </button>
          </div>
        </div>

        {/* Existing POS Adapter Card */}
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Cpu className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Existing Shop POS Integration</h3>
                <p className="text-xs text-slate-500">Idempotent invoice &amp; return ingestion</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 text-[11px] font-semibold">
              Awaiting Vendor API
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your existing shop billing software stays 100% operational. Once vendor API documentation and test credentials are provided, PayalERP will ingest completed invoices using idempotent event IDs and automatically reconcile stock movements without touching the vendor&apos;s database directly.
          </p>
          <div className="p-3 rounded-xl bg-white/60 border text-xs text-slate-600">
            Meanwhile, you can bill directly using the built-in <strong>POS Billing</strong> module in the sidebar.
          </div>
        </div>
      </div>

      {/* Sync Logs */}
      <div className="glass-card rounded-2xl p-5">
        <h4 className="text-sm font-bold text-slate-900 mb-3">Synchronization History</h4>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-slate-400 border-b">
              <th className="pb-2">TIME</th>
              <th className="pb-2">TYPE</th>
              <th className="pb-2">ITEMS</th>
              <th className="pb-2">STATUS</th>
              <th className="pb-2">DETAILS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(config?.logs || []).map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 text-slate-500">{new Date(l.createdAt).toLocaleString("en-IN")}</td>
                <td className="py-2.5 font-semibold">{l.syncType}</td>
                <td className="py-2.5">{l.itemsSynced}</td>
                <td className="py-2.5">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${l.status === "SUCCESS" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                    {l.status}
                  </span>
                </td>
                <td className="py-2.5 text-slate-500 truncate max-w-xs">{l.errorMessage || "Completed cleanly"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
