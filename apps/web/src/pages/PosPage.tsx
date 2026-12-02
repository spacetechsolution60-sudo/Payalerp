import React, { useEffect, useState } from "react";
import { Search, Plus, Minus, Trash2, ShoppingBag, UserPlus, Barcode } from "lucide-react";
import { api, formatINR, getCachedValue } from "../lib/api";
import { CustomerRow, InventoryBalanceRow, OrderRow } from "../types";
import { InvoiceModal } from "../components/InvoiceModal";

interface CartItem {
  variantId: string;
  name: string;
  sku: string;
  price: number;
  gstRate: number;
  maxQty: number;
  quantity: number;
  imageUrl: string | null;
}

export const PosPage: React.FC = () => {
  const [balances, setBalances] = useState<InventoryBalanceRow[]>(
    () => getCachedValue<InventoryBalanceRow[]>("/inventory/balances") || []
  );
  const [customers, setCustomers] = useState<CustomerRow[]>(
    () => getCachedValue<CustomerRow[]>("/erp/customers") || []
  );
  const [visibleCount, setVisibleCount] = useState(24);
  const [search, setSearch] = useState("");
  const [barcodeInput, setBarcodeInput] = useState("");
  const [scanFeedback, setScanFeedback] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [walkInName, setWalkInName] = useState("");
  const [walkInPhone, setWalkInPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"UPI" | "CASH" | "CARD" | "SPLIT">("UPI");
  const [taxMode, setTaxMode] = useState<"INCLUSIVE" | "EXCLUSIVE" | "NONE">("INCLUSIVE");
  const [gstRateOverride, setGstRateOverride] = useState<number>(5);
  const [discount, setDiscount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<OrderRow | null>(null);

  const loadData = async () => {
    const [balRes, custRes] = await Promise.all([
      api<InventoryBalanceRow[]>("/inventory/balances"),
      api<CustomerRow[]>("/erp/customers"),
    ]);
    setBalances(balRes);
    setCustomers(custRes);
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = balances.filter((b) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      b.variant.product.name.toLowerCase().includes(q) ||
      b.variant.sku.toLowerCase().includes(q)
    );
  });

  const addToCart = (b: InventoryBalanceRow) => {
    if (b.availableQty <= 0) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.variantId === b.variantId);
      if (existing) {
        if (existing.quantity >= b.availableQty) return prev;
        return prev.map((c) =>
          c.variantId === b.variantId ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          variantId: b.variantId,
          name: `${b.variant.product.name}${b.variant.size ? ` (${b.variant.size})` : ""}`,
          sku: b.variant.sku,
          price: b.variant.sellingPrice,
          gstRate: b.variant.product.gstRate || 5,
          maxQty: b.availableQty,
          quantity: 1,
          imageUrl: b.variant.imageUrl || b.variant.product.imageUrl,
        },
      ];
    });
  };

  const handleBarcodeScan = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim().toLowerCase();
    if (!code) return;
    const match = balances.find((b) => b.variant.sku.toLowerCase() === code);
    if (!match) {
      setScanFeedback(`No SKU/barcode found for "${barcodeInput}"`);
      return;
    }
    if (match.availableQty <= 0) {
      setScanFeedback(`"${match.variant.sku}" is out of stock (0 available)`);
      return;
    }
    addToCart(match);
    setScanFeedback(`Scanned & added: ${match.variant.product.name} (${match.variant.sku})`);
    setBarcodeInput("");
  };

  const updateQty = (variantId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.variantId !== variantId) return c;
          const next = c.quantity + delta;
          if (next <= 0) return null;
          return { ...c, quantity: Math.min(next, c.maxQty) };
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const grossSum = cart.reduce((s, c) => s + c.price * c.quantity, 0);
  const activeRate = taxMode === "NONE" ? 0 : gstRateOverride;

  let taxableValue = grossSum;
  let totalTax = 0;

  if (taxMode === "INCLUSIVE" && activeRate > 0) {
    taxableValue = grossSum / (1 + activeRate / 100);
    totalTax = grossSum - taxableValue;
  } else if (taxMode === "EXCLUSIVE" && activeRate > 0) {
    taxableValue = grossSum;
    totalTax = grossSum * (activeRate / 100);
  }

  const grandTotal = Math.max(0, Math.round((taxableValue + totalTax - discount) * 100) / 100);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setError("");
    setSubmitting(true);
    try {
      const order = await api<OrderRow>("/pos/sales", {
        method: "POST",
        body: JSON.stringify({
          customerId: selectedCustomerId || undefined,
          customerName: !selectedCustomerId ? walkInName || undefined : undefined,
          customerPhone: !selectedCustomerId ? walkInPhone || undefined : undefined,
          paymentMethod,
          taxMode,
          gstRateOverride: activeRate,
          discountAmount: discount,
          items: cart.map((c) => ({ variantId: c.variantId, quantity: c.quantity })),
        }),
      });
      setReceipt(order);
      setCart([]);
      setDiscount(0);
      setWalkInName("");
      setWalkInPhone("");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-up">
        {/* Left: Barcode Scanner + Product Picker */}
        <div className="lg:col-span-2 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <form onSubmit={handleBarcodeScan} className="glass-card rounded-2xl p-3 flex items-center gap-2.5 border-l-4 border-l-[#6b1637]">
              <Barcode className="w-5 h-5 text-[#6b1637] shrink-0" />
              <input
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan barcode / exact SKU + Enter..."
                className="w-full bg-transparent text-xs font-medium focus:outline-none"
              />
            </form>

            <div className="glass-card rounded-2xl p-3 flex items-center gap-2.5">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter catalog by name or SKU..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
            </div>
          </div>

          {scanFeedback && (
            <div className="glass-card rounded-xl px-4 py-2 text-xs font-medium text-slate-700">
              {scanFeedback}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.slice(0, visibleCount).map((b) => (
              <button
                key={b.id}
                onClick={() => addToCart(b)}
                disabled={b.availableQty <= 0}
                className="glass-tile rounded-2xl p-3 text-left flex flex-col justify-between disabled:opacity-55 cursor-pointer"
              >
                <div>
                  <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-rose-50/50 mb-3">
                    {b.variant.imageUrl || b.variant.product.imageUrl ? (
                      <img
                        src={b.variant.imageUrl || b.variant.product.imageUrl || ""}
                        alt={b.variant.product.name}
                        loading="lazy"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                        No Image
                      </div>
                    )}
                    <span
                      className={`absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-md ${
                        b.availableQty <= 0
                          ? "bg-rose-600/90 text-white"
                          : b.availableQty <= b.lowStockThreshold
                          ? "bg-amber-500/90 text-white"
                          : "bg-emerald-600/90 text-white"
                      }`}
                    >
                      {b.availableQty} in stock
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 line-clamp-1">
                    {b.variant.product.name}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                    {b.variant.sku} • {b.variant.size || "Std"}
                  </p>
                </div>
                <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-200/60">
                  <span className="text-base font-bold text-[#6b1637]">
                    {formatINR(b.variant.sellingPrice)}
                  </span>
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-lg">
                    + Add
                  </span>
                </div>
              </button>
            ))}
          </div>
          {filtered.length > visibleCount && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => setVisibleCount((c) => c + 24)}
                className="glass-input rounded-xl px-5 py-2 text-xs font-semibold text-[#6b1637] hover:bg-white cursor-pointer"
              >
                Show More ({filtered.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </div>

        {/* Right: Cart, GST & Billing */}
        <div className="glass-card rounded-2xl p-5 flex flex-col justify-between h-fit sticky top-24">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200/70">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#6b1637]" />
                Current Bill
              </h3>
              <span className="text-xs font-semibold text-slate-500">{cart.length} items</span>
            </div>

            <div className="mt-3 space-y-2">
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2 text-xs font-medium"
              >
                <option value="">Walk-in / New Customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ""}
                  </option>
                ))}
              </select>

              {!selectedCustomerId && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="Customer name"
                    className="glass-input rounded-xl px-3 py-1.5 text-xs"
                  />
                  <input
                    value={walkInPhone}
                    onChange={(e) => setWalkInPhone(e.target.value)}
                    placeholder="Mobile number"
                    className="glass-input rounded-xl px-3 py-1.5 text-xs"
                  />
                </div>
              )}
            </div>

            <div className="mt-4 space-y-2.5 max-h-52 overflow-y-auto pr-1">
              {cart.length === 0 ? (
                <div className="text-center py-7 text-xs text-slate-400">
                  <UserPlus className="w-7 h-7 mx-auto mb-2 opacity-40" />
                  Scan barcode or click any product to add
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.variantId}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white/60 border border-white"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">{item.name}</p>
                      <p className="text-[11px] text-slate-500 font-mono">{item.sku} • {formatINR(item.price)}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => updateQty(item.variantId, -1)}
                        className="w-6 h-6 rounded-lg bg-slate-200/70 flex items-center justify-center hover:bg-slate-300 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold w-5 text-center">{item.quantity}</span>
                      <button
                        onClick={() => updateQty(item.variantId, 1)}
                        className="w-6 h-6 rounded-lg bg-slate-200/70 flex items-center justify-center hover:bg-slate-300 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => updateQty(item.variantId, -999)}
                        className="text-rose-500 ml-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* GST Mode & Totals */}
          <div className="mt-4 pt-3 border-t border-slate-200/70 space-y-2.5">
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: "INCLUSIVE", label: "GST Incl." },
                  { id: "EXCLUSIVE", label: "+ Add GST" },
                  { id: "NONE", label: "No GST" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTaxMode(t.id)}
                  className={`py-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                    taxMode === t.id ? "bg-violet-600 text-white shadow" : "bg-white/60 text-slate-600"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {taxMode !== "NONE" && (
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>GST Slab</span>
                <select
                  value={gstRateOverride}
                  onChange={(e) => setGstRateOverride(Number(e.target.value))}
                  className="glass-input rounded-lg px-2 py-1 text-xs font-semibold"
                >
                  <option value={5}>5% (CGST 2.5% + SGST 2.5%)</option>
                  <option value={12}>12% (CGST 6% + SGST 6%)</option>
                  <option value={18}>18% (CGST 9% + SGST 9%)</option>
                </select>
              </div>
            )}

            <div className="space-y-1 text-xs text-slate-600 pt-1">
              <div className="flex justify-between">
                <span>Taxable Value</span>
                <span className="font-semibold">{formatINR(taxableValue)}</span>
              </div>
              <div className="flex justify-between">
                <span>CGST + SGST ({activeRate}%)</span>
                <span className="font-semibold">{formatINR(totalTax)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Discount (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))}
                  className="w-20 glass-input rounded-lg px-2 py-1 text-right text-xs font-semibold"
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-base font-bold text-slate-900 pt-1 border-t border-slate-200/70">
              <span>Grand Total</span>
              <span className="text-[#6b1637]">{formatINR(grandTotal)}</span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(["UPI", "CASH", "CARD", "SPLIT"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setPaymentMethod(m)}
                  className={`py-2 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                    paymentMethod === m
                      ? "bg-[#3c0c1f] text-white shadow"
                      : "bg-white/60 text-slate-600 hover:bg-white"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

            <button
              onClick={handleCheckout}
              disabled={cart.length === 0 || submitting}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#5b122f] to-[#8b264d] text-white font-semibold text-sm shadow-lg shadow-[#5b122f]/25 hover:opacity-95 disabled:opacity-50 cursor-pointer transition"
            >
              {submitting ? "Processing..." : `Generate Invoice • ${formatINR(grandTotal)}`}
            </button>
          </div>
        </div>
      </div>

      {receipt && <InvoiceModal receipt={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
};
