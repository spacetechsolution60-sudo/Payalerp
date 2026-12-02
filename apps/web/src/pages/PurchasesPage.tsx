import React, { useEffect, useState } from "react";
import { Plus, PackageCheck, Truck } from "lucide-react";
import { api, formatINR } from "../lib/api";
import { InventoryBalanceRow } from "../types";

interface SupplierRow {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  gstin: string | null;
  city: string | null;
}

interface PoRow {
  id: string;
  poNumber: string;
  status: string;
  totalAmount: number;
  createdAt: string;
  supplier: { name: string };
  items: Array<{ orderedQty: number; unitCost: number; variant: { sku: string; product: { name: string } } }>;
}

export const PurchasesPage: React.FC = () => {
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [pos, setPos] = useState<PoRow[]>([]);
  const [variants, setVariants] = useState<InventoryBalanceRow[]>([]);
  const [showPoModal, setShowPoModal] = useState(false);
  const [showSupModal, setShowSupModal] = useState(false);

  const [poForm, setPoForm] = useState({ supplierId: "", variantId: "", orderedQty: 20, unitCost: 1200 });
  const [supForm, setSupForm] = useState({ name: "", contactName: "", phone: "", gstin: "", city: "" });

  const load = async () => {
    const [s, p, v] = await Promise.all([
      api<SupplierRow[]>("/erp/suppliers"),
      api<PoRow[]>("/erp/purchases"),
      api<InventoryBalanceRow[]>("/inventory/balances"),
    ]);
    setSuppliers(s);
    setPos(p);
    setVariants(v);
    if (s[0] && !poForm.supplierId) setPoForm((f) => ({ ...f, supplierId: s[0].id }));
    if (v[0] && !poForm.variantId) setPoForm((f) => ({ ...f, variantId: v[0].variantId }));
  };

  useEffect(() => {
    load();
  }, []);

  const createPo = async (e: React.FormEvent) => {
    e.preventDefault();
    await api("/erp/purchases", { method: "POST", body: JSON.stringify(poForm) });
    setShowPoModal(false);
    await load();
  };

  const receivePo = async (id: string) => {
    await api(`/erp/purchases/${id}/receive`, { method: "POST" });
    await load();
  };

  const createSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    await api("/erp/suppliers", { method: "POST", body: JSON.stringify(supForm) });
    setShowSupModal(false);
    setSupForm({ name: "", contactName: "", phone: "", gstin: "", city: "" });
    await load();
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Purchases &amp; Suppliers</h3>
          <p className="text-xs text-slate-500">Create POs and receive GRN stock directly into inventory</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowSupModal(true)} className="glass-input rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer">
            + Add Supplier
          </button>
          <button onClick={() => setShowPoModal(true)} className="rounded-xl px-4 py-2 text-xs font-semibold bg-gradient-to-r from-[#5b122f] to-[#8b264d] text-white shadow flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-4 h-4" /> New Purchase Order
          </button>
        </div>
      </div>

      {/* Purchase Orders */}
      <div className="glass-card rounded-2xl p-5 overflow-x-auto">
        <h4 className="font-bold text-slate-900 text-sm mb-3 flex items-center gap-2">
          <Truck className="w-4 h-4 text-[#6b1637]" /> Purchase Orders
        </h4>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-slate-400 border-b">
              <th className="pb-2.5">PO #</th>
              <th className="pb-2.5">SUPPLIER</th>
              <th className="pb-2.5">ITEMS</th>
              <th className="pb-2.5">AMOUNT</th>
              <th className="pb-2.5">STATUS</th>
              <th className="pb-2.5 text-right">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pos.map((po) => (
              <tr key={po.id}>
                <td className="py-3 font-bold text-slate-900">{po.poNumber}</td>
                <td className="py-3">{po.supplier.name}</td>
                <td className="py-3 text-slate-600">
                  {po.items.map((i) => `${i.variant.product.name} (${i.orderedQty})`).join(", ")}
                </td>
                <td className="py-3 font-semibold">{formatINR(po.totalAmount)}</td>
                <td className="py-3">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${po.status === "RECEIVED" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                    {po.status}
                  </span>
                </td>
                <td className="py-3 text-right">
                  {po.status !== "RECEIVED" && (
                    <button
                      onClick={() => receivePo(po.id)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <PackageCheck className="w-3.5 h-3.5" /> Receive GRN
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Suppliers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {suppliers.map((s) => (
          <div key={s.id} className="glass-card rounded-2xl p-4 text-xs">
            <h5 className="font-bold text-slate-900 text-sm">{s.name}</h5>
            <p className="text-slate-500 mt-1">{s.contactName || "Primary Contact"} • {s.phone || "-"}</p>
            <p className="text-slate-500 mt-0.5">GSTIN: {s.gstin || "N/A"} • {s.city || "-"}</p>
          </div>
        ))}
      </div>

      {showPoModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={createPo} className="glass-modal rounded-3xl max-w-md w-full p-6 space-y-3 animate-scale-in text-xs">
            <h3 className="text-base font-bold">Create Purchase Order</h3>
            <select value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2">
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={poForm.variantId} onChange={(e) => setPoForm({ ...poForm, variantId: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2">
              {variants.map((v) => <option key={v.variantId} value={v.variantId}>{v.variant.product.name} ({v.variant.sku})</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input type="number" min={1} value={poForm.orderedQty} onChange={(e) => setPoForm({ ...poForm, orderedQty: Number(e.target.value) })} placeholder="Qty" className="glass-input rounded-xl px-3 py-2" />
              <input type="number" min={0} value={poForm.unitCost} onChange={(e) => setPoForm({ ...poForm, unitCost: Number(e.target.value) })} placeholder="Unit Cost" className="glass-input rounded-xl px-3 py-2" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowPoModal(false)} className="px-4 py-2 rounded-xl bg-white border cursor-pointer">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#5b122f] text-white font-semibold cursor-pointer">Create PO</button>
            </div>
          </form>
        </div>
      )}

      {showSupModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={createSupplier} className="glass-modal rounded-3xl max-w-md w-full p-6 space-y-3 animate-scale-in text-xs">
            <h3 className="text-base font-bold">Add Supplier</h3>
            <input required placeholder="Supplier Name" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <input placeholder="Contact Person" value={supForm.contactName} onChange={(e) => setSupForm({ ...supForm, contactName: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <input placeholder="Phone" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <input placeholder="GSTIN" value={supForm.gstin} onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <input placeholder="City" value={supForm.city} onChange={(e) => setSupForm({ ...supForm, city: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowSupModal(false)} className="px-4 py-2 rounded-xl bg-white border cursor-pointer">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#5b122f] text-white font-semibold cursor-pointer">Save Supplier</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
