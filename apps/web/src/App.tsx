import React, { useEffect, useState } from "react";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  Truck,
  Users,
  Landmark,
  FileText,
  Plug,
  Shield,
  LogOut,
  Search,
  Menu,
  X,
  Store,
  CheckCircle2,
} from "lucide-react";
import { api, getToken, setToken } from "./lib/api";
import { AuthUser } from "./types";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { PosPage } from "./pages/PosPage";
import { ProductsPage } from "./pages/ProductsPage";
import { InventoryPage } from "./pages/InventoryPage";
import { OrdersPage } from "./pages/OrdersPage";
import { CrmPage } from "./pages/CrmPage";
import { PurchasesPage } from "./pages/PurchasesPage";
import { FinancePage } from "./pages/FinancePage";
import { IntegrationsPage } from "./pages/IntegrationsPage";
import { AdminPage } from "./pages/AdminPage";
import payalLogo from "./assets/payal-logo.png";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "pos", label: "POS Billing", icon: ShoppingCart },
  { id: "orders", label: "Orders", icon: FileText },
  { id: "products", label: "Products & Catalog", icon: Package },
  { id: "inventory", label: "Inventory & Stock Audit", icon: Boxes },
  { id: "purchases", label: "Purchases & Suppliers", icon: Truck },
  { id: "crm", label: "CRM & Customers", icon: Users },
  { id: "finance", label: "Accounting & GST", icon: Landmark },
];

const SYSTEM_ITEMS = [
  { id: "integrations", label: "Integrations", icon: Plug },
  { id: "employees", label: "Employees & Roles", icon: Shield },
  { id: "audit", label: "Audit Logs", icon: FileText },
];

export const App: React.FC = () => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    const handleUnauth = () => setUser(null);
    window.addEventListener("payalerp:unauthorized", handleUnauth);

    const token = getToken();
    if (!token) {
      setBooting(false);
    } else {
      api<AuthUser>("/auth/me")
        .then(setUser)
        .catch(() => setToken(null))
        .finally(() => setBooting(false));
    }

    return () => window.removeEventListener("payalerp:unauthorized", handleUnauth);
  }, []);

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#270714] text-white">
        <div className="animate-pulse text-sm font-medium">Loading PayalERP Management...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLogin={setUser} />;
  }

  const renderPage = () => {
    switch (activeTab) {
      case "dashboard":
        return <DashboardPage user={user} onNavigate={setActiveTab} />;
      case "pos":
        return <PosPage />;
      case "orders":
        return <OrdersPage />;
      case "products":
        return <ProductsPage />;
      case "inventory":
        return <InventoryPage />;
      case "purchases":
        return <PurchasesPage />;
      case "crm":
        return <CrmPage />;
      case "finance":
        return <FinancePage />;
      case "integrations":
        return <IntegrationsPage />;
      case "employees":
        return <AdminPage mode="employees" />;
      case "audit":
        return <AdminPage mode="audit" />;
      default:
        return <DashboardPage user={user} onNavigate={setActiveTab} />;
    }
  };

  const NavButton: React.FC<{ id: string; label: string; Icon: React.FC<{ className?: string }> }> = ({
    id,
    label,
    Icon,
  }) => {
    const active = activeTab === id;
    return (
      <button
        onClick={() => {
          setActiveTab(id);
          setSidebarOpen(false);
        }}
        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
          active
            ? "bg-gradient-to-r from-amber-500/90 to-orange-500/85 text-slate-950 font-semibold shadow-lg shadow-amber-500/20"
            : "text-rose-100/80 hover:bg-white/10 hover:text-white"
        }`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span className="truncate">{label}</span>
      </button>
    );
  };

  return (
    <div className="min-h-screen flex">
      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Burgundy Glass Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 glass-sidebar text-white flex flex-col justify-between p-4 transition-transform duration-300 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="overflow-y-auto space-y-5">
          {/* Brand */}
          <div className="flex items-center justify-between px-2 pt-1">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-orange-600 p-0.5 shadow-lg shadow-amber-500/25 flex items-center justify-center overflow-hidden shrink-0">
                <img src={payalLogo} alt="PayalERP" className="w-full h-full object-cover rounded-[10px] bg-white" />
              </div>
              <div className="leading-tight">
                <span className="block text-base font-bold tracking-tight text-white">PayalERP</span>
                <span className="block text-[11px] font-medium text-amber-200/80">Management</span>
              </div>
            </div>
            <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-rose-200 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => (
              <NavButton key={item.id} id={item.id} label={item.label} Icon={item.icon} />
            ))}
          </nav>

          <div className="pt-3 border-t border-white/10">
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-rose-200/50 mb-2">
              System
            </p>
            <nav className="space-y-1">
              {SYSTEM_ITEMS.map((item) => (
                <NavButton key={item.id} id={item.id} label={item.label} Icon={item.icon} />
              ))}
            </nav>
          </div>
        </div>

        {/* Store Footer */}
        <div className="mt-4 p-3 rounded-2xl bg-white/8 border border-white/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
            <Store className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{user.storeName}</p>
            <p className="text-[11px] text-rose-200/70 truncate">{user.storeCity}</p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 glass-header px-4 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl glass-input text-slate-700 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="hidden sm:flex items-center gap-2 glass-input rounded-xl px-3.5 py-2 w-full max-w-md text-xs text-slate-600">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                placeholder="Jump to Products, Orders, Inventory, POS..."
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const v = e.currentTarget.value.toLowerCase();
                    if (v.includes("order")) setActiveTab("orders");
                    else if (v.includes("pos") || v.includes("bill")) setActiveTab("pos");
                    else if (v.includes("inv") || v.includes("stock") || v.includes("audit")) setActiveTab("inventory");
                    else if (v.includes("cust") || v.includes("crm")) setActiveTab("crm");
                    else if (v.includes("prod") || v.includes("sku")) setActiveTab("products");
                    else setActiveTab("products");
                    e.currentTarget.value = "";
                  }
                }}
                className="w-full bg-transparent focus:outline-none placeholder-slate-400"
              />
              <span className="ml-auto px-1.5 py-0.5 rounded bg-slate-200/70 text-[10px] font-semibold shrink-0">
                Enter
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveTab("integrations")}
              className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50/90 border border-emerald-200 text-emerald-700 text-xs font-semibold cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse-glow" />
              <CheckCircle2 className="w-3.5 h-3.5" />
              Sync: WooCommerce Ready
            </button>

            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200/70">
              <div className="w-9 h-9 rounded-full bg-[#3c0c1f] text-white flex items-center justify-center text-xs font-bold shadow">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-bold text-slate-900 leading-tight">{user.name}</p>
                <p className="text-[10px] font-medium text-slate-500">{user.role}</p>
              </div>
              <button
                onClick={logout}
                title="Sign out"
                className="p-2 rounded-xl hover:bg-rose-50 text-slate-500 hover:text-rose-600 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {renderPage()}
        </main>
      </div>
    </div>
  );
};

export default App;
