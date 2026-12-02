import React, { useEffect, useState } from "react";
import { Plus, ReceiptText, Landmark } from "lucide-react";
import { api, formatINR } from "../lib/api";

interface FinanceSummary {
  grossSales: number;
  outputGst: number;
  cgst: number;
  sgst: number;
  totalExpenses: number;
  inputGst: number;
  netGstPayable: number;
  stockValuation: number;
  expenses: Array<{
    id: string;
    title: string;
    category: string;
    amount: number;
    gstAmount: number;
    paymentMode: string;
    date: string;
  }>;
}

export const FinancePage: React.FC = () => {
  const [data, setData] = useState<FinanceSummary | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ title: "", category: "Store Operations", amount: 1500, gstAmount: 0, paymentMode: "UPI" });

  const load = async () => {
    const res = await api<FinanceSummary>("/erp/finance/summary");
    setData(res);
  };

  useEffect(() => {
    load();
  }, []);

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await api("/erp/finance/expenses", { method: "POST", body: JSON.stringify(form) });
    setShowAdd(false);
    setForm({ title: "", category: "Store Operations", amount: 1500, gstAmount: 0, paymentMode: "UPI" });
    await load();
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs text-slate-500">Gross Sales</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{formatINR(data?.grossSales || 0)}</p>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs text-slate-500">Output GST (CGST + SGST)</p>
          <p className="text-2xl font-bold text-[#6b1637] mt-1">{formatINR(data?.outputGst || 0)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            CGST {formatINR(data?.cgst || 0)} • SGST {formatINR(data?.sgst || 0)}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs text-slate-500">Net GST Payable</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{formatINR(data?.netGstPayable || 0)}</p>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <p className="text-xs text-slate-500">Inventory Valuation (Cost)</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{formatINR(data?.stockValuation || 0)}</p>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-[#6b1637]" /> Expenses &amp; Vouchers
          </h3>
          <button
            onClick={() => setShowAdd(true)}
            className="rounded-xl px-4 py-2 text-xs font-semibold bg-[#5b122f] text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Record Expense
          </button>
        </div>

        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-slate-400 border-b">
              <th className="pb-2.5">DATE</th>
              <th className="pb-2.5">TITLE</th>
              <th className="pb-2.5">CATEGORY</th>
              <th className="pb-2.5">MODE</th>
              <th className="pb-2.5">GST</th>
              <th className="pb-2.5 text-right">AMOUNT</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.expenses || []).map((ex) => (
              <tr key={ex.id}>
                <td className="py-2.5 text-slate-500">{new Date(ex.date).toLocaleDateString("en-IN")}</td>
                <td className="py-2.5 font-semibold text-slate-800">{ex.title}</td>
                <td className="py-2.5 text-slate-600">{ex.category}</td>
                <td className="py-2.5">{ex.paymentMode}</td>
                <td className="py-2.5">{formatINR(ex.gstAmount)}</td>
                <td className="py-2.5 text-right font-bold">{formatINR(ex.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={addExpense} className="glass-modal rounded-3xl max-w-md w-full p-6 space-y-3 animate-scale-in text-xs">
            <h3 className="text-base font-bold flex items-center gap-2"><Landmark className="w-4 h-4" /> Record Expense</h3>
            <input required placeholder="Expense title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <input placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <div className="grid grid-cols-2 gap-3">
              <input type="number" required placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} className="glass-input rounded-xl px-3 py-2" />
              <input type="number" placeholder="Input GST" value={form.gstAmount} onChange={(e) => setForm({ ...form, gstAmount: Number(e.target.value) })} className="glass-input rounded-xl px-3 py-2" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl bg-white border cursor-pointer">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#5b122f] text-white font-semibold cursor-pointer">Save Expense</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
