import { lazy } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useMe } from './api/queries';
import { Layout } from './components/Layout';
import { buttonClass, EmptyState, QueryState } from './components/ui';
import { Landing, Login, Register } from './pages/Public';
import DatasetsPage from './pages/DatasetsPage';

const DatasetPage = lazy(() => import('./pages/DatasetPage'));
const ExperimentPage = lazy(() => import('./pages/ExperimentPage'));
const MethodsPage = lazy(() => import('./pages/MethodsPage'));

function RequireSignIn() {
  const { data: user } = useMe();
  const { pathname } = useLocation();
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: pathname }} replace />;
}

function PublicOnly() {
  const { data: user } = useMe();
  const from = (useLocation().state as { from?: string } | null)?.from;
  return user ? <Navigate to={from ?? '/datasets'} replace /> : <Outlet />;
}

export default function App() {
  return (
    <QueryState query={useMe()}>
      {() => (
        <Routes>
          <Route element={<PublicOnly />}>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>
          <Route element={<RequireSignIn />}>
            <Route element={<Layout />}>
              <Route path="/datasets" element={<DatasetsPage />} />
              <Route path="/datasets/:id" element={<DatasetPage />} />
              <Route path="/experiments/:id" element={<ExperimentPage />} />
              <Route path="/methods" element={<MethodsPage />} />
            </Route>
          </Route>
          <Route path="*" element={
            <main className="pt-20">
              <EmptyState title="Page not found" text="The link may be old or mistyped."
                action={<Link to="/" className={buttonClass()}>Go to the home page</Link>} />
            </main>
          } />
        </Routes>
      )}
    </QueryState>
  );
}
