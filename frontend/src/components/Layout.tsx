import { Suspense } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useMe, useSignOut } from '../api/queries';
import { LoadingRows } from './ui';

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5 font-serif text-xl font-semibold whitespace-nowrap">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <rect width="32" height="32" rx="16" fill="var(--color-accent-600)" />
        <path d="M5 16h7m8 0h7M16 6v20" stroke="white" strokeWidth="2.5" />
        <circle cx="16" cy="16" r="4.5" fill="white" />
      </svg>
      QMLCare
    </span>
  );
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  `flex h-14 items-center border-b-3 font-medium ${isActive ? 'border-accent-600' : 'border-transparent text-muted hover:text-ink'}`;

export function Layout() {
  const { data: user } = useMe();
  const signOut = useSignOut();
  return (
    <>
      <a href="#main" className="sr-only bg-white p-3 focus:not-sr-only focus:fixed focus:z-50">Skip to content</a>
      <header className="no-print border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 px-4 sm:px-6">
          <Link to="/datasets" className="flex h-14 items-center"><Logo /></Link>
          <nav aria-label="Main" className="flex gap-6 max-sm:order-last max-sm:w-full">
            <NavLink to="/datasets" className={navClass}>Datasets</NavLink>
            <NavLink to="/methods" className={navClass}>How it works</NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-4 text-sm">
            <span className="text-muted max-sm:hidden">{user?.fullName}</span>
            <button type="button" className="link min-h-10" disabled={signOut.isPending} onClick={() => signOut.mutate()}>Sign out</button>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <Suspense fallback={<LoadingRows />}><Outlet /></Suspense>
      </main>
    </>
  );
}
