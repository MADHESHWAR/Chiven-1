import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  ArrowUpRight,
  RotateCcw,
  ShieldAlert,
  BookOpen,
  History,
  FileBarChart2,
  Settings,
  LogOut,
  Menu,
  X,
  Factory,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/purchases', label: 'Purchases / Received', icon: ShoppingCart },
  { to: '/sales-issues', label: 'Issues / Sales', icon: ArrowUpRight },
  { to: '/returns', label: 'Returns', icon: RotateCcw },
  { to: '/quality-rejection', label: 'Quality Rejection', icon: ShieldAlert },
  { to: '/register', label: 'Stock Maintenance Register', icon: BookOpen },
  { to: '/history', label: 'Stock History', icon: History },
  { to: '/reports', label: 'Reports', icon: FileBarChart2 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function AppLayout() {
  const { user, companySettings, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderLinks = (onClick) => (
    <nav className="flex-1 space-y-1 px-3 py-3 overflow-y-auto">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onClick}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'text-slate-200 hover:bg-slate-800 hover:text-white'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 text-white border-r border-slate-800">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-800">
          {companySettings?.companyLogoUrl ? (
            <img
              src={companySettings.companyLogoUrl}
              alt="Company Logo"
              className="h-10 w-10 rounded-lg object-cover bg-white p-0.5"
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-700 text-white shadow">
              <Factory className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-wide truncate">
              {companySettings?.companyName || 'CHIVEN SPINNING'}
            </div>
            <div className="text-[11px] text-slate-400 truncate">Stock Management System</div>
          </div>
        </div>
        {renderLinks()}
        <div className="border-t border-slate-800 p-4 text-xs text-slate-400">
          <div className="flex items-center gap-2 text-slate-200 font-medium">
            <UserCheck className="w-4 h-4 text-blue-400" />
            <span className="truncate">{user?.name || user?.email}</span>
          </div>
          <div className="mt-0.5 pl-6 text-[11px] uppercase tracking-wider text-slate-400">
            {user?.role || 'STAFF'}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <div className="relative flex w-64 max-w-xs flex-col bg-slate-900 text-white">
            <div className="flex items-center justify-between px-4 py-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <Factory className="w-5 h-5 text-blue-400" />
                <span className="text-sm font-bold">{companySettings?.companyName || 'CHIVEN SPINNING'}</span>
              </div>
              <button onClick={() => setMobileOpen(false)} className="p-1 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderLinks(() => setMobileOpen(false))}
          </div>
        </div>
      )}

      {/* Main Area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-slate-900">
              {companySettings?.companyName || 'CHIVEN SPINNING'} — Stock Management System
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right">
              <div className="text-xs font-semibold text-slate-800">{user?.name}</div>
              <div className="text-[11px] text-slate-500">{user?.email}</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
