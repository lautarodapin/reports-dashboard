import { Outlet, Link, useRouterState } from '@tanstack/react-router';

export function Layout() {
  const routerState = useRouterState();
  const currentPath = routerState.location.pathname;

  return (
    <div className="app">
      <header>
        <div className="container">
          <h1>Collector Foundry</h1>
          <p className="subtitle">Local Reports Dashboard</p>
        </div>
      </header>

      <main className="container">
        <nav className="tab-nav">
          <Link
            to="/"
            className={`tab-btn ${currentPath === '/' ? 'active' : ''}`}
          >
            Daily Reports
          </Link>
          <Link
            to="/articles"
            className={`tab-btn ${currentPath.startsWith('/articles') ? 'active' : ''}`}
          >
            Articles
          </Link>
        </nav>

        <Outlet />
      </main>

      <footer>
        <div className="container">
          <p>Local-only access — No public publishing — Read-only to public information</p>
        </div>
      </footer>
    </div>
  );
}
