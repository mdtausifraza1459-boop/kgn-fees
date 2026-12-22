import React, { createContext, useContext, useEffect, useState } from 'react';

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  role?: string;
  isSuperAdmin?: boolean;
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
}

type Listener = (user: AuthUser | null) => void;
const listeners = new Set<Listener>();

let memoryUser: AuthUser | null = null;
let loadedOnce = false;

function notify(next: AuthUser | null) {
  memoryUser = next;
  listeners.forEach((fn) => fn(next));
}

export function getCurrentUser(): AuthUser | undefined {
  return memoryUser ?? undefined;
}

export async function refreshAuth(): Promise<AuthUser | null> {
  try {
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      notify(null);
      return null;
    }
    const data = (await res.json()) as { user?: AuthUser | null };
    const next = data?.user?.email ? data.user : null;
    notify(next);
    return next;
  } catch {
    notify(null);
    return null;
  }
}

export interface LoginResult {
  ok: boolean;
  error?: string;
}

export async function loginWithPassword(email: string, password: string): Promise<LoginResult> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const rawText = await res.text();
    let data: { user?: AuthUser; userFacingMessage?: string } = {};
    try {
      data = rawText ? (JSON.parse(rawText) as { user?: AuthUser; userFacingMessage?: string }) : {};
    } catch {
      return {
        ok: false,
        error:
          res.status === 404
            ? 'Login backend API (/api/auth/login) is not running on this host. Please deploy the Express backend with ADMIN_PASSWORD configured.'
            : 'Server returned an unexpected response while signing in. Please try again.',
      };
    }
    if (!res.ok || !data?.user?.email) {
      return {
        ok: false,
        error:
          data?.userFacingMessage ||
          (res.status === 404
            ? 'Login backend API (/api/auth/login) is not running on this host.'
            : 'Invalid email or password.'),
      };
    }
    notify(data.user);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not reach the server. Please try again.' };
  }
}

export async function logout(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    // still clear local state
  }
  notify(null);
}

const AuthContext = createContext<AuthState>({ user: null, isLoading: true });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(memoryUser);
  const [isLoading, setIsLoading] = useState(!loadedOnce);

  useEffect(() => {
    const handler: Listener = (next) => setUser(next);
    listeners.add(handler);
    if (!loadedOnce) {
      loadedOnce = true;
      refreshAuth().finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
    return () => {
      listeners.delete(handler);
    };
  }, []);

  return <AuthContext.Provider value={{ user, isLoading }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
