import { useState } from 'react';
import { useAuth } from '../lib/auth';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState('proprietaire@taxiwatch.ma');
  const [password, setPassword] = useState('password');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.errors?.email?.[0] ?? err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-b from-brand-700 to-brand-800 p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-6">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="h-11 w-11" />
          <div>
            <h1 className="text-xl font-bold">TaxiWatch</h1>
            <p className="text-sm text-stone-500">Espace propriétaire</p>
          </div>
        </div>
        <label className="block">
          <span className="label">Adresse e-mail</span>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </label>
        <label className="block">
          <span className="label">Mot de passe</span>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
        <p className="text-center text-xs text-stone-500">
          Démo : proprietaire@taxiwatch.ma / password<br />(ou proprietaire2@taxiwatch.ma)
        </p>
      </form>
    </div>
  );
}
