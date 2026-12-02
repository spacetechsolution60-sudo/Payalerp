import React, { useEffect, useState } from "react";
import { Shield, UserPlus, Activity } from "lucide-react";
import { api } from "../lib/api";

interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
}

interface AuditLogRow {
  id: string;
  action: string;
  entity: string;
  createdAt: string;
  user: { name: string; role: string } | null;
}

export const AdminPage: React.FC<{ mode: "employees" | "audit" }> = ({ mode }) => {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "CASHIER" });
  const [error, setError] = useState("");

  const load = async () => {
    if (mode === "employees") {
      const res = await api<StaffUser[]>("/auth/users");
      setUsers(res);
    } else {
      const res = await api<AuditLogRow[]>("/erp/audit/logs");
      setLogs(res);
    }
  };

  useEffect(() => {
    load();
  }, [mode]);

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api("/auth/users", { method: "POST", body: JSON.stringify(form) });
      setShowAdd(false);
      setForm({ name: "", email: "", password: "", role: "CASHIER" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user");
    }
  };

  if (mode === "audit") {
    return (
      <div className="glass-card rounded-2xl p-5 animate-fade-up">
        <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#6b1637]" /> System Audit Trail
        </h3>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-slate-400 border-b">
              <th className="pb-2.5">TIMESTAMP</th>
              <th className="pb-2.5">USER</th>
              <th className="pb-2.5">ACTION</th>
              <th className="pb-2.5">ENTITY</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 text-slate-500">{new Date(l.createdAt).toLocaleString("en-IN")}</td>
                <td className="py-2.5 font-semibold">{l.user?.name || "System"}</td>
                <td className="py-2.5">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                    {l.action}
                  </span>
                </td>
                <td className="py-2.5 text-slate-600">{l.entity}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="glass-card rounded-2xl p-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#6b1637]" /> Employees &amp; Roles
          </h3>
          <p className="text-xs text-slate-500">Manage staff access across POS, Inventory, and Accounting</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="rounded-xl px-4 py-2 text-xs font-semibold bg-[#5b122f] text-white flex items-center gap-1.5 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" /> Add Staff Member
        </button>
      </div>

      <div className="glass-card rounded-2xl p-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-slate-400 border-b">
              <th className="pb-2.5">NAME</th>
              <th className="pb-2.5">EMAIL</th>
              <th className="pb-2.5">ROLE</th>
              <th className="pb-2.5">LAST LOGIN</th>
              <th className="pb-2.5">STATUS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-3 font-bold text-slate-900">{u.name}</td>
                <td className="py-3 text-slate-600">{u.email}</td>
                <td className="py-3">
                  <span className="px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-700 font-semibold text-[10px]">
                    {u.role}
                  </span>
                </td>
                <td className="py-3 text-slate-500">
                  {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString("en-IN") : "Never"}
                </td>
                <td className="py-3">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold text-[10px]">
                    {u.isActive ? "ACTIVE" : "INACTIVE"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={createUser} className="glass-modal rounded-3xl max-w-md w-full p-6 space-y-3 animate-scale-in text-xs">
            <h3 className="text-base font-bold">Add Employee</h3>
            {error && <p className="text-rose-600">{error}</p>}
            <input required placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <input required type="password" minLength={8} placeholder="Password (min 8 chars)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2" />
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full glass-input rounded-xl px-3 py-2">
              <option value="STORE_MANAGER">Store Manager</option>
              <option value="CASHIER">Cashier</option>
              <option value="INVENTORY_STAFF">Inventory Staff</option>
              <option value="ACCOUNTANT">Accountant</option>
              <option value="SALES_STAFF">Sales Staff</option>
              <option value="AUDITOR">Auditor</option>
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl bg-white border cursor-pointer">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#5b122f] text-white font-semibold cursor-pointer">Create User</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
