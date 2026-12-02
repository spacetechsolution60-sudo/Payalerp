import React, { useEffect, useState } from "react";
import { Plus, RefreshCw, Search, Tag, X } from "lucide-react";
import { api, formatINR, getCachedValue } from "../lib/api";
import { Product } from "../types";

export const ProductsPage: React.FC = () => {
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<Product[]>(
    () => getCachedValue<Product[]>("/catalog/products?search=") || []
  );
  const [loading, setLoading] = useState(products.length === 0);
  const [visibleCount, setVisibleCount] = useState(24);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");
  const [showAdd, setShowAdd] = useState(false);

  const [form, setForm] = useState({
    name: "",
    categoryName: "Kurta Sets",
    sku: "",
    size: "M",
    color: "Maroon",
    mrp: 2999,
    sellingPrice: 2499,
    purchaseCost: 1350,
    openingQty: 10,
    imageUrl: "",
  });

  const load = async () => {
    if (!getCachedValue(`/catalog/products?search=${encodeURIComponent(search)}`)) {
      setLoading(true);
    }
    try {
      const res = await api<Product[]>(`/catalog/products?search=${encodeURIComponent(search)}`);
      setProducts(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [search]);

  const handleWooSync = async () => {
    setSyncing(true);
    setSyncMsg("");
    try {
      const res = await api<{ syncedCount: number }>("/integrations/woocommerce/sync-products", {
        method: "POST",
      });
      setSyncMsg(`Synced ${res.syncedCount} product variants & images from payaltrends.com`);
      await load();
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : "WooCommerce sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api("/catalog/products", {
      method: "POST",
      body: JSON.stringify(form),
    });
    setShowAdd(false);
    setForm({
      name: "",
      categoryName: "Kurta Sets",
      sku: "",
      size: "M",
      color: "Maroon",
      mrp: 2999,
      sellingPrice: 2499,
      purchaseCost: 1350,
      openingQty: 10,
      imageUrl: "",
    });
    await load();
  };

  return (
    <>
      <div className="space-y-5 animate-fade-up">
        {/* Toolbar */}
        <div className="glass-card rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products, SKU, or barcode..."
              className="w-full glass-input rounded-xl pl-10 pr-4 py-2 text-xs"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={handleWooSync}
              disabled={syncing}
              className="glass-input rounded-xl px-4 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50 flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync WooCommerce Products"}
            </button>

            <button
              onClick={() => setShowAdd(true)}
              className="rounded-xl px-4 py-2 text-xs font-semibold bg-gradient-to-r from-[#5b122f] to-[#8b264d] text-white shadow flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Product
            </button>
          </div>
        </div>

        {syncMsg && (
          <div className="glass-card rounded-xl px-4 py-3 text-xs font-medium text-slate-800 border-l-4 border-l-violet-600">
            {syncMsg}
          </div>
        )}

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="glass-card rounded-2xl h-72 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {products.slice(0, visibleCount).map((p) => (
              <div key={p.id} className="glass-tile rounded-2xl overflow-hidden flex flex-col">
                <div className="aspect-[3/4] bg-gradient-to-b from-rose-50/70 to-white relative overflow-hidden">
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      loading="lazy"
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                      No Image
                    </div>
                  )}
                  {p.wooProductId && (
                    <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-violet-600/90 text-white text-[10px] font-semibold backdrop-blur">
                      Woo #{p.wooProductId}
                    </span>
                  )}
                  <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-white/85 text-slate-800 text-[10px] font-semibold backdrop-blur">
                    GST {p.gstRate}%
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mb-1">
                      <Tag className="w-3 h-3" />
                      <span>{p.category?.name || "Apparel"}</span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm line-clamp-2">{p.name}</h4>
                  </div>

                  <div className="mt-3 space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                    {p.variants.map((v) => {
                      const qty = v.inventoryBalances[0]?.availableQty ?? 0;
                      return (
                        <div
                          key={v.id}
                          className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-xl bg-white/65 border border-white"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="font-mono font-semibold text-slate-800 block truncate">{v.sku}</span>
                            <span className="text-slate-500">
                              {v.size || "Std"} {v.color ? `• ${v.color}` : ""}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold text-[#6b1637]">{formatINR(v.sellingPrice)}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                qty <= 0
                                  ? "bg-rose-100 text-rose-700"
                                  : qty <= 5
                                  ? "bg-amber-100 text-amber-700"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {qty}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        {!loading && products.length > visibleCount && (
          <div className="flex justify-center pt-2">
            <button
              onClick={() => setVisibleCount((c) => c + 24)}
              className="glass-input rounded-xl px-5 py-2 text-xs font-semibold text-[#6b1637] hover:bg-white cursor-pointer"
            >
              Show More Products ({products.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </div>

      {/* Add Product Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-modal rounded-3xl max-w-lg w-full p-6 animate-scale-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Add New Product &amp; Variant</h3>
              <button onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="font-semibold text-slate-600">Product Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full glass-input rounded-xl px-3 py-2 mt-1"
                  placeholder="e.g. Maroon Embroidered Kurta"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">SKU</label>
                <input
                  required
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  className="w-full glass-input rounded-xl px-3 py-2 mt-1"
                  placeholder="PT-2001-M"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Category</label>
                <input
                  value={form.categoryName}
                  onChange={(e) => setForm({ ...form, categoryName: e.target.value })}
                  className="w-full glass-input rounded-xl px-3 py-2 mt-1"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Size</label>
                <input
                  value={form.size}
                  onChange={(e) => setForm({ ...form, size: e.target.value })}
                  className="w-full glass-input rounded-xl px-3 py-2 mt-1"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Color</label>
                <input
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  className="w-full glass-input rounded-xl px-3 py-2 mt-1"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Selling Price (₹)</label>
                <input
                  type="number"
                  required
                  value={form.sellingPrice}
                  onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) })}
                  className="w-full glass-input rounded-xl px-3 py-2 mt-1"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Opening Stock Qty</label>
                <input
                  type="number"
                  required
                  value={form.openingQty}
                  onChange={(e) => setForm({ ...form, openingQty: Number(e.target.value) })}
                  className="w-full glass-input rounded-xl px-3 py-2 mt-1"
                />
              </div>
              <div className="col-span-2">
                <label className="font-semibold text-slate-600">Product Image URL</label>
                <input
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  className="w-full glass-input rounded-xl px-3 py-2 mt-1"
                  placeholder="https://..."
                />
              </div>
              <div className="col-span-2 flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl bg-white border text-slate-600 font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-[#5b122f] text-white font-semibold cursor-pointer">
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
