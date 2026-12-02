import React, { useEffect, useState } from "react";
import { Search, UserPlus, Award, X } from "lucide-react";
import { api, formatINR, getCachedValue } from "../lib/api";
import { CustomerRow } from "../types";

export const CrmPage: React.FC = () => {
  const [search, setSearch] = useState("");
  const [customers, setCustomers] = useState<CustomerRow[]>(
    () => getCachedValue<CustomerRow[]>("/erp/customers?search=") || []
  );
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", city: "Bengaluru" });

  const load = async () => {
    const res = await api<CustomerRow[]>(`/erp/customers?search=${encodeURIComponent(search)}`);
    setCustomers(res);
  };

  useEffect(() => {
    load();
  }, [search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api("/erp/customers", { method: "POST", body: JSON.stringify(form) });
    setShowAdd(false);
    setForm({ name: "", phone: "", email: "", city: "Bengaluru" });
    await load();
  };

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers by name, phone, or email..."
            className="w-full glass-input rounded-xl pl-10 pr-4 py-2 text-xs"
          />
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="rounded-xl px-4 py-2 text-xs font-semibold bg-gradient-to-r from-[#5b122f] to-[#8b264d] text-white shadow flex items-center gap-1.5 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" /> Add Customer
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {customers.map((c) => (
          <div key={c.id} className="glass-card glass-card-lift rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#3c0c1f] text-white flex items-center justify-center font-bold text-sm">
                    {c.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{c.name}</h4>
                    <p className="text-xs text-slate-500">{c.phone || c.email || "No contact"}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
                  <Award className="w-3 h-3" /> {c.loyaltyPoints} pts
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-4 p-3 rounded-xl bg-white/60 border border-white text-xs">
                <div>
                  <p className="text-slate-500">Lifetime Value</p>
                  <p className="font-bold text-slate-900 text-sm">{formatINR(c.totalSpent)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Total Orders</p>
                  <p className="font-bold text-slate-900 text-sm">{c.ordersCount}</p>
                </div>
              </div>
            </div>

            {c.orders.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-200/60 space-y-1">
                <p className="text-[11px] font-semibold text-slate-400">RECENT PURCHASES</p>
                {c.orders.slice(0, 2).map((o) => (
                  <div key={o.id} className="flex justify-between text-xs">
                    <span className="text-slate-700 font-medium">{o.orderNumber} ({o.channel})</span>
                    <span className="font-semibold text-slate-900">{formatINR(o.totalAmount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="glass-modal rounded-3xl max-w-md w-full p-6 space-y-3 animate-scale-in text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Add CRM Customer</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <input required placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <input placeholder="Mobile Number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <input type="email" placeholder="Email Address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <input placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#5b122f] text-white font-semibold cursor-pointer">Save Customer</button>
          </form>
        </div>
      )}
    </div>
  );
};
