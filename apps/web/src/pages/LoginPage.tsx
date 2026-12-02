import React, { useState } from "react";
import { Lock, Mail, Sparkles, ArrowRight, ShieldCheck } from "lucide-react";
import { api, setToken } from "../lib/api";
import { AuthUser } from "../types";
import payalLogo from "../assets/payal-logo.png";

interface LoginPageProps {
  onLogin: (user: AuthUser) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLogin }) => {
  const [email, setEmail] = useState("admin@payalerp.local");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api<{ accessToken: string; user: AuthUser }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setToken(res.accessToken);
      onLogin(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 overflow-hidden bg-gradient-to-br from-[#2d0817] via-[#4a1228] to-[#1a050e]">
      {/* Animated Ambient Orbs */}
      <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-amber-500/20 blur-3xl animate-pulse" />
      <div className="absolute -bottom-32 -right-32 w-[28rem] h-[28rem] rounded-full bg-rose-500/20 blur-3xl animate-pulse" />

      <div className="relative z-10 w-full max-w-md animate-scale-in">
        <div className="rounded-3xl bg-white/12 backdrop-blur-2xl border border-white/20 shadow-[0_24px_80px_rgba(0,0,0,0.45)] p-8 text-white">
          <div className="flex flex-col items-center text-center mb-8">
            <div className="bg-white/95 rounded-2xl px-5 py-3 shadow-lg mb-4">
              <img src={payalLogo} alt="Payal Trends" className="h-12 object-contain" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-200 text-xs font-medium mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              PayalERP Management v1.0
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Welcome Back</h1>
            <p className="text-rose-100/75 text-sm mt-1">
              Sign in to manage Payal Trends Retail, POS &amp; WooCommerce
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl bg-red-500/20 border border-red-300/30 px-4 py-3 text-sm text-red-100">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-rose-100/80 mb-1.5">
                Administrator / Staff Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-rose-200/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-rose-200/40 focus:outline-none focus:border-amber-300/70 focus:bg-white/15 transition"
                  placeholder="admin@payalerp.local"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-rose-100/80 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-rose-200/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-rose-200/40 focus:outline-none focus:border-amber-300/70 focus:bg-white/15 transition"
                  placeholder="Enter your password"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-semibold shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2 transition transform active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              {loading ? "Signing in..." : "Sign In to PayalERP"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between text-xs text-rose-100/60">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Role-Protected JWT Auth
            </span>
            <span>Main Store • Bengaluru</span>
          </div>
        </div>
      </div>
    </div>
  );
};
