import React, { useEffect, useState } from "react";
import { ClipboardCheck, ArrowUpDown, History, CheckCircle2, Plus, Search, X } from "lucide-react";
import { api, getCachedValue } from "../lib/api";
import { InventoryBalanceRow } from "../types";

interface MovementRow {
  id: string;
  type: string;
  quantity: number;
  balanceAfter: number;
  referenceId: string | null;
  notes: string | null;
  createdAt: string;
  user: { name: string } | null;
  variant: { sku: string; product: { name: string } };
}

interface AuditRow {
  id: string;
  auditNumber: string;
  status: string;
  notes: string | null;
  createdAt: string;
  createdBy: { name: string };
  approvedBy: { name: string } | null;
  items: Array<{
    id: string;
    systemQty: number;
    countedQty: number;
    variance: number;
    variant: { sku: string; product: { name: string } };
  }>;
}

export const InventoryPage: React.FC = () => {
  const [tab, setTab] = useState<"balances" | "movements" | "audits">("balances");
  const [balances, setBalances] = useState<InventoryBalanceRow[]>(
    () => getCachedValue<InventoryBalanceRow[]>("/inventory/balances") || []
  );
  const [movements, setMovements] = useState<MovementRow[]>(
    () => getCachedValue<MovementRow[]>("/inventory/movements") || []
  );
  const [audits, setAudits] = useState<AuditRow[]>(
    () => getCachedValue<AuditRow[]>("/inventory/audits") || []
  );
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState("");

  const [adjustItem, setAdjustItem] = useState<InventoryBalanceRow | null>(null);
  const [adjustDelta, setAdjustDelta] = useState(5);
  const [adjustType, setAdjustType] = useState<"INWARD" | "OUTWARD" | "ADJUSTMENT">("INWARD");
  const [adjustNotes, setAdjustNotes] = useState("Stock replenishment");
  const [savingAdjust, setSavingAdjust] = useState(false);

  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditCounts, setAuditCounts] = useState<Record<string, number>>({});
  const [auditNotes, setAuditNotes] = useState("Physical stock audit");
  const [savingAudit, setSavingAudit] = useState(false);

  const load = async () => {
    const [b, m, a] = await Promise.all([
      api<InventoryBalanceRow[]>("/inventory/balances"),
      api<MovementRow[]>("/inventory/movements"),
      api<AuditRow[]>("/inventory/audits"),
    ]);
    setBalances(b);
    setMovements(m);
    setAudits(a);
  };

  useEffect(() => {
    load();
  }, []);

  const filteredBalances = balances.filter((b) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      b.variant.product.name.toLowerCase().includes(q) ||
      b.variant.sku.toLowerCase().includes(q)
    );
  });

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem) return;
    setSavingAdjust(true);
    try {
      const signedDelta = adjustType === "OUTWARD" ? -Math.abs(adjustDelta) : adjustDelta;
      const res = await api<{ wooSync?: { pushed: boolean; reason?: string } }>("/inventory/adjust", {
        method: "POST",
        body: JSON.stringify({
          variantId: adjustItem.variantId,
          quantityDelta: signedDelta,
          type: adjustType,
          notes: adjustNotes,
        }),
      });
      setToast(
        res.wooSync?.pushed
          ? `Stock updated in ERP & synced to payaltrends.com for ${adjustItem.variant.sku}`
          : `Stock updated in ERP for ${adjustItem.variant.sku}`
      );
      setAdjustItem(null);
      await load();
    } finally {
      setSavingAdjust(false);
    }
  };

  const openAuditModal = () => {
    const initial: Record<string, number> = {};
    balances.forEach((b) => {
      initial[b.variantId] = b.availableQty;
    });
    setAuditCounts(initial);
    setAuditSearch("");
    setShowAuditModal(true);
  };

  const submitAudit = async () => {
    setSavingAudit(true);
    try {
      const items = Object.entries(auditCounts).map(([variantId, countedQty]) => ({
        variantId,
        countedQty,
      }));
      await api("/inventory/audits", {
        method: "POST",
        body: JSON.stringify({ notes: auditNotes, items }),
      });
      setShowAuditModal(false);
      setTab("audits");
      setToast("Physical stock audit submitted for manager approval.");
      await load();
    } finally {
      setSavingAudit(false);
    }
  };

  const approveAudit = async (id: string) => {
    await api(`/inventory/audits/${id}/approve`, { method: "POST" });
    setToast("Audit approved! Stock balances reconciled in ERP & pushed to payaltrends.com.");
    await load();
  };

  const auditFilteredBalances = balances.filter((b) => {
    const q = auditSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      b.variant.product.name.toLowerCase().includes(q) ||
      b.variant.sku.toLowerCase().includes(q)
    );
  });

  return (
    <>
      <div className="space-y-5 animate-fade-up">
        {/* Sub-navigation */}
        <div className="glass-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setTab("balances")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition ${
                tab === "balances" ? "bg-[#3c0c1f] text-white shadow" : "text-slate-600 hover:bg-white/60"
              }`}
            >
              <ArrowUpDown className="w-3.5 h-3.5" /> Stock Balances ({balances.length})
            </button>
            <button
              onClick={() => setTab("movements")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition ${
                tab === "movements" ? "bg-[#3c0c1f] text-white shadow" : "text-slate-600 hover:bg-white/60"
              }`}
            >
              <History className="w-3.5 h-3.5" /> Stock Ledger
            </button>
            <button
              onClick={() => setTab("audits")}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition ${
                tab === "audits" ? "bg-[#3c0c1f] text-white shadow" : "text-slate-600 hover:bg-white/60"
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" /> Stock Audits ({audits.length})
            </button>
          </div>

          <button
            onClick={openAuditModal}
            className="rounded-xl px-4 py-2 text-xs font-semibold bg-gradient-to-r from-[#5b122f] to-[#8b264d] text-white shadow flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Start Physical Stock Audit
          </button>
        </div>

        {toast && (
          <div className="glass-card rounded-xl px-4 py-3 text-xs font-medium text-emerald-800 border-l-4 border-l-emerald-600 flex items-center justify-between">
            <span>{toast}</span>
            <button onClick={() => setToast("")} className="text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {tab === "balances" && (
          <div className="glass-card rounded-2xl p-5 space-y-4">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU or product name..."
                className="w-full glass-input rounded-xl pl-10 pr-4 py-2 text-xs"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-200/70">
                    <th className="pb-3 font-semibold">PRODUCT</th>
                    <th className="pb-3 font-semibold">SKU</th>
                    <th className="pb-3 font-semibold">AVAILABLE</th>
                    <th className="pb-3 font-semibold">RESERVED</th>
                    <th className="pb-3 font-semibold">STATUS</th>
                    <th className="pb-3 font-semibold text-right">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBalances.map((b) => (
                    <tr key={b.id} className="hover:bg-white/50">
                      <td className="py-3 flex items-center gap-3">
                        <img
                          src={b.variant.imageUrl || b.variant.product.imageUrl || ""}
                          alt={b.variant.product.name}
                          className="w-10 h-12 rounded-lg object-cover object-top bg-rose-50 shrink-0"
                        />
                        <div>
                          <span className="font-semibold text-slate-800 block">
                            {b.variant.product.name}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {b.variant.size || "Std"} {b.variant.color ? `• ${b.variant.color}` : ""}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 text-slate-700 font-mono font-semibold">{b.variant.sku}</td>
                      <td className="py-3 font-bold text-slate-900">{b.availableQty}</td>
                      <td className="py-3 text-slate-500">{b.reservedQty}</td>
                      <td className="py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            b.availableQty <= 0
                              ? "bg-rose-100 text-rose-700"
                              : b.availableQty <= b.lowStockThreshold
                              ? "bg-amber-100 text-amber-700"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {b.availableQty <= 0 ? "Out of Stock" : b.availableQty <= b.lowStockThreshold ? "Low Stock" : "In Stock"}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => setAdjustItem(b)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold hover:border-[#6b1637] cursor-pointer"
                        >
                          Adjust Stock
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "movements" && (
          <div className="glass-card rounded-2xl p-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-slate-400 border-b border-slate-200/70">
                  <th className="pb-3 font-semibold">DATE</th>
                  <th className="pb-3 font-semibold">PRODUCT / SKU</th>
                  <th className="pb-3 font-semibold">TYPE</th>
                  <th className="pb-3 font-semibold">CHANGE</th>
                  <th className="pb-3 font-semibold">BALANCE AFTER</th>
                  <th className="pb-3 font-semibold">NOTES / REF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 text-slate-500">{new Date(m.createdAt).toLocaleString("en-IN")}</td>
                    <td className="py-2.5 font-semibold text-slate-800">
                      {m.variant.product.name} <span className="text-slate-400 font-mono">({m.variant.sku})</span>
                    </td>
                    <td className="py-2.5">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                        {m.type}
                      </span>
                    </td>
                    <td className={`py-2.5 font-bold ${m.quantity >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                    </td>
                    <td className="py-2.5 font-semibold">{m.balanceAfter}</td>
                    <td className="py-2.5 text-slate-500">{m.notes || m.referenceId || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "audits" && (
          <div className="space-y-4">
            {audits.length === 0 ? (
              <div className="glass-card rounded-2xl p-10 text-center text-sm text-slate-500">
                No physical stock audits yet. Click &ldquo;Start Physical Stock Audit&rdquo; to verify inventory.
              </div>
            ) : (
              audits.map((a) => (
                <div key={a.id} className="glass-card rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div>
                      <h4 className="font-bold text-slate-900">{a.auditNumber}</h4>
                      <p className="text-xs text-slate-500">
                        Created by {a.createdBy.name} • {new Date(a.createdAt).toLocaleString("en-IN")} • {a.notes}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          a.status === "APPROVED" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {a.status}
                      </span>
                      {a.status !== "APPROVED" && (
                        <button
                          onClick={() => approveAudit(a.id)}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Sync to Website
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto max-h-64 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="text-slate-400 border-b">
                          <th className="py-2">PRODUCT</th>
                          <th className="py-2">SYSTEM QTY</th>
                          <th className="py-2">COUNTED QTY</th>
                          <th className="py-2">VARIANCE</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {a.items.filter((it) => it.variance !== 0).length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-3 text-slate-500">
                              All {a.items.length} counted items match system stock (0 variance).
                            </td>
                          </tr>
                        ) : (
                          a.items
                            .filter((it) => it.variance !== 0)
                            .map((it) => (
                              <tr key={it.id}>
                                <td className="py-2 font-medium">{it.variant.product.name} ({it.variant.sku})</td>
                                <td className="py-2">{it.systemQty}</td>
                                <td className="py-2 font-bold">{it.countedQty}</td>
                                <td className={`py-2 font-bold ${it.variance > 0 ? "text-emerald-600" : "text-rose-600"}`}>
                                  {it.variance > 0 ? `+${it.variance}` : it.variance}
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Adjust Stock Modal (outside animate-fade-up so fixed positioning is never trapped) */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleAdjust} className="glass-modal rounded-3xl max-w-md w-full p-6 space-y-4 animate-scale-in text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Adjust Stock: {adjustItem.variant.sku}
              </h3>
              <button type="button" onClick={() => setAdjustItem(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-slate-600">
              {adjustItem.variant.product.name} • Current stock: <strong>{adjustItem.availableQty}</strong> (updates ERP &amp; payaltrends.com)
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-600">Movement Type</label>
                <select
                  value={adjustType}
                  onChange={(e) => setAdjustType(e.target.value as "INWARD" | "OUTWARD" | "ADJUSTMENT")}
                  className="w-full glass-input rounded-xl px-3 py-2 mt-1"
                >
                  <option value="INWARD">Inward (+)</option>
                  <option value="OUTWARD">Outward (-)</option>
                  <option value="ADJUSTMENT">Adjustment (+)</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Quantity</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(Number(e.target.value))}
                  className="w-full glass-input rounded-xl px-3 py-2 mt-1"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Reason / Notes</label>
              <input
                required
                value={adjustNotes}
                onChange={(e) => setAdjustNotes(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2 mt-1"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustItem(null)} className="px-4 py-2 rounded-xl bg-white border font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={savingAdjust} className="px-5 py-2 rounded-xl bg-[#5b122f] text-white font-semibold cursor-pointer disabled:opacity-50">
                {savingAdjust ? "Updating..." : "Apply & Sync Website"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Physical Audit Modal (outside animate-fade-up) */}
      {showAuditModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-modal rounded-3xl max-w-2xl w-full p-6 space-y-4 animate-scale-in text-xs max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Physical Stock Audit</h3>
              <button onClick={() => setShowAuditModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={auditNotes}
                onChange={(e) => setAuditNotes(e.target.value)}
                placeholder="Audit title / notes..."
                className="glass-input rounded-xl px-3 py-2"
              />
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter SKU or product..."
                  className="w-full glass-input rounded-xl pl-8 pr-3 py-2"
                />
              </div>
            </div>

            <div className="space-y-2 flex-1 overflow-y-auto pr-1">
              {auditFilteredBalances.map((b) => (
                <div key={b.variantId} className="flex items-center justify-between p-2.5 rounded-xl bg-white/75 border">
                  <div className="min-w-0 pr-3">
                    <p className="font-semibold text-slate-800 truncate">{b.variant.product.name}</p>
                    <p className="text-slate-500 font-mono">
                      {b.variant.sku} {b.variant.size ? `• ${b.variant.size}` : ""} • System: {b.availableQty}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-slate-500">Counted:</span>
                    <input
                      type="number"
                      min={0}
                      value={auditCounts[b.variantId] ?? b.availableQty}
                      onChange={(e) =>
                        setAuditCounts({ ...auditCounts, [b.variantId]: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-20 glass-input rounded-lg px-2 py-1 text-right font-bold"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button onClick={() => setShowAuditModal(false)} className="px-4 py-2 rounded-xl bg-white border font-semibold cursor-pointer">
                Cancel
              </button>
              <button
                onClick={submitAudit}
                disabled={savingAudit}
                className="px-5 py-2 rounded-xl bg-[#5b122f] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingAudit ? "Submitting..." : "Submit for Approval"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
