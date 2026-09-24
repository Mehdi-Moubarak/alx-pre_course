import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useApi } from '../lib/useApi';

const NAV = [
  { to: '/', label: 'Accueil', icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { to: '/carte', label: 'Carte', icon: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zm0 0v14m6-12v14' },
  { to: '/courses', label: 'Courses', icon: 'M4 6h16M4 12h16M4 18h10' },
  { to: '/recettes', label: 'Recettes', icon: 'M4 20V10m6 10V4m6 16v-7m4 7H2' },
  { to: '/alertes', label: 'Alertes', icon: 'M12 3l10 18H2zm0 6v5m0 3v.5' },
  { to: '/planning', label: 'Planning', icon: 'M4 6h16v14H4zM4 10h16M8 3v4m8-4v4' },
];

function Icon({ d }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { data: alerts } = useApi('/alerts', { status: 'open' }, { refreshMs: 30000 });
  const openCount = alerts ? Object.values(alerts.open_counts ?? {}).reduce((a, b) => a + b, 0) : 0;

  const link = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand-50 text-brand-800' : 'text-stone-600 hover:bg-stone-100'}`;

  return (
    <div className="min-h-screen md:flex">
      {/* Barre latérale (tablette / ordinateur) */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-stone-200 bg-white p-4 md:flex">
        <Brand />
        <nav className="mt-6 flex flex-1 flex-col gap-1">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={link}>
              <Icon d={n.icon} />
              {n.label}
              {n.to === '/alertes' && openCount > 0 && (
                <span className="ml-auto rounded-full bg-red-600 px-2 text-xs font-bold text-white">{openCount}</span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-stone-100 pt-3 text-sm">
          <div className="font-medium">{user.name}</div>
          <div className="truncate text-xs text-stone-500">{user.email}</div>
          <button onClick={logout} className="mt-2 text-xs font-semibold text-brand-700">Se déconnecter</button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* En-tête mobile */}
        <header className="sticky top-0 z-[1000] flex items-center justify-between border-b border-stone-200 bg-white/95 px-4 py-3 backdrop-blur md:hidden">
          <Brand />
          <button onClick={logout} className="text-xs font-semibold text-stone-500">Déconnexion</button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-4 md:px-8 md:pb-10 md:pt-8">
          <Outlet />
        </main>

        {/* Navigation basse (mobile) */}
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-[1000] grid grid-cols-6 border-t border-stone-200 bg-white md:hidden">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) => `relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium ${isActive ? 'text-brand-700' : 'text-stone-500'}`}
            >
              <Icon d={n.icon} />
              {n.label}
              {n.to === '/alertes' && openCount > 0 && (
                <span className="absolute right-2 top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-bold leading-4 text-white">{openCount}</span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2">
      <img src="/favicon.svg" alt="" className="h-8 w-8" />
      <div>
        <div className="text-base font-bold leading-4">TaxiWatch</div>
        <div className="text-[11px] text-stone-500">Petits taxis · Casablanca</div>
      </div>
    </div>
  );
}
