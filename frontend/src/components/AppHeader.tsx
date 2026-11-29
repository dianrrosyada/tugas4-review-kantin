import { Loader2, LogIn, LogOut, ScrollText, UserPlus, UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { btnPrimary, btnSecondary, btnSmall } from '../lib/ui';
import RoleBadge from './RoleBadge';

const navClass = (isActive: boolean) =>
  `inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition ${
    isActive ? 'bg-primary-soft text-primary' : 'text-text-muted hover:text-primary'
  }`;

function AppHeader() {
  const { user, status, logout } = useAuth();
  const { pathname } = useLocation();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  // "Warung" aktif di beranda dan semua halaman /stalls/...
  const stallsActive = pathname === '/' || pathname.startsWith('/stalls');

  async function handleLogout(): Promise<void> {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3">
          <span
            className="grid size-9 shrink-0 place-items-center rounded-control bg-primary text-white"
            aria-hidden="true"
          >
            <UtensilsCrossed className="size-5" />
          </span>
          <span className="font-heading text-lg font-bold tracking-tight text-text">Review Kantin</span>
        </Link>

        <nav aria-label="Navigasi utama" className="flex items-center gap-1">
          <Link to="/" className={navClass(stallsActive)} aria-current={stallsActive ? 'page' : undefined}>
            Warung
          </Link>
          {user?.role === 'admin' ? (
            <NavLink to="/audit-logs" className={({ isActive }) => navClass(isActive)}>
              <ScrollText className="size-4" aria-hidden="true" />
              Audit Log
            </NavLink>
          ) : null}
        </nav>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {status === 'loading' ? (
            <span className="h-9 w-40 animate-pulse rounded-control bg-surface-muted" role="status" aria-label="Memeriksa sesi" />
          ) : user ? (
            <>
              <div className="flex items-center gap-2 text-sm font-medium">
                <span className="max-w-40 truncate">{user.name}</span>
                <RoleBadge role={user.role} />
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={isLoggingOut}
                className={`${btnSecondary} ${btnSmall}`}
              >
                {isLoggingOut ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="size-4" aria-hidden="true" />
                )}
                {isLoggingOut ? 'Keluar...' : 'Keluar'}
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className={`${btnSecondary} ${btnSmall}`}>
                <LogIn className="size-4" aria-hidden="true" />
                Masuk
              </Link>
              <Link to="/register" className={`${btnPrimary} ${btnSmall}`}>
                <UserPlus className="size-4" aria-hidden="true" />
                Daftar
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export default AppHeader;
