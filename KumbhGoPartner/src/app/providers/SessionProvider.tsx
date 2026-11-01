import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  ApiError,
  clearSession,
  onSessionExpired,
  request,
  restoreSession,
} from '../../core/api/api-client';
import { PartnerUser as User } from '../../core/types/api';
import { PUBLIC_CONFIG } from '../../core/config/public-config';
import { isDevelopmentPartnerUser } from '../../core/config/development-preview';
const PARTNER_ROLES = new Set(['business_owner', 'driver', 'admin', 'super_admin']);
type ContextValue = {
  user: User | null;
  ready: boolean;
  error: string;
  retry: () => void;
  signIn: (user: User) => void;
  signOut: () => Promise<void>;
};
const Context = createContext<ContextValue | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const restore = useCallback(async () => {
    setError('');
    setReady(false);
    try {
      if (await restoreSession()) {
        const restoredUser = (await request<User>('/auth/me')).data;
        if (!PARTNER_ROLES.has(restoredUser.role.toLowerCase())) {
          await clearSession();
          setUser(null);
          return;
        }
        setUser(restoredUser);
      }
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) setError(
        e instanceof Error ? e.message : 'Could not restore your session.',
      );
    } finally {
      setReady(true);
    }
  }, []);
  useEffect(() => {
    restore();
    return onSessionExpired(() => setUser(null));
  }, [restore]);
  const signOut = async () => {
    if (
      __DEV__ &&
      PUBLIC_CONFIG.environment === 'development' &&
      isDevelopmentPartnerUser(user?.id)
    ) {
      await clearSession();
      setUser(null);
      setError('');
      return;
    }
    try {
      await request('/auth/logout', { method: 'POST' });
    } finally {
      await clearSession();
      setUser(null);
      setError('');
    }
  };
  return (
    <Context.Provider
      value={{ user, ready, error, retry: restore, signIn: setUser, signOut }}
    >
      {children}
    </Context.Provider>
  );
}
export function useSession() {
  const value = useContext(Context);
  if (!value) throw new Error('SessionProvider is required');
  return value;
}
