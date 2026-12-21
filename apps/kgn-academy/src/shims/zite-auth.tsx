import React, { createContext, useContext, useEffect, useState } from 'react';

export interface AuthUser {
  id: string;
  email: string;
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
}

const STORAGE_KEY = 'kgn_academy_auth_user';
const DEFAULT_ADMIN: AuthUser = {
  id: 'admin-local-1',
  email: 'mdtausifraza1459@gmail.com',
};

type Listener = (user: AuthUser | null) => void;
const listeners = new Set<Listener>();

let memoryUser: AuthUser | null = (() => {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as AuthUser;
      if (parsed?.email) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
})();

function setSessionUser(next: AuthUser | null) {
  memoryUser = next;
  try {
    if (typeof window !== 'undefined') {
      if (next) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      else window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  listeners.forEach((fn) => fn(next));
}

export function getCurrentUser(): AuthUser | undefined {
  return memoryUser ?? undefined;
}

export function loginWithRedirect(): void {
  // Local stub: sign in directly as the default authorised administrator.
  setSessionUser(DEFAULT_ADMIN);
}

export function logout(): void {
  setSessionUser(null);
}

const AuthContext = createContext<AuthState>({ user: null, isLoading: false });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(memoryUser);

  useEffect(() => {
    const handler: Listener = (next) => setUser(next);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  return <AuthContext.Provider value={{ user, isLoading: false }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
