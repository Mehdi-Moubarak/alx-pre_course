import { createContext, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());

  useEffect(() => {
    if (getToken()) {
      api('/me').then(setUser).catch(() => setToken(null)).finally(() => setReady(true));
    }
    const onLogout = () => setUser(null);
    window.addEventListener('taxiwatch:logout', onLogout);
    return () => window.removeEventListener('taxiwatch:logout', onLogout);
  }, []);

  const login = async (email, password) => {
    const res = await api('/login', { method: 'POST', body: { email, password } });
    setToken(res.token);
    setUser(res.user);
  };

  const logout = async () => {
    await api('/logout', { method: 'POST' }).catch(() => {});
    setToken(null);
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, ready, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
