import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { useAuth } from './lib/auth';
import Alerts from './pages/Alerts';
import LiveMap from './pages/LiveMap';
import Login from './pages/Login';
import Overview from './pages/Overview';
import Planning from './pages/Planning';
import Revenue from './pages/Revenue';
import TripDetail from './pages/TripDetail';
import Trips from './pages/Trips';

export default function App() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="grid h-screen place-items-center text-stone-500">Chargement…</div>;
  if (!user) return <Login />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Overview />} />
        <Route path="carte" element={<LiveMap />} />
        <Route path="courses" element={<Trips />} />
        <Route path="courses/:id" element={<TripDetail />} />
        <Route path="recettes" element={<Revenue />} />
        <Route path="alertes" element={<Alerts />} />
        <Route path="planning" element={<Planning />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
