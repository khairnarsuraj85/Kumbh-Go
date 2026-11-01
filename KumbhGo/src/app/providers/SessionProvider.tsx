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
  restoreSession,
} from '../../core/api/api-client';
import { currentUser, logout } from '../../features/auth/api/auth-api';
import { User } from '../../core/types/api';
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
        const restoredUser = (await currentUser()).data;
        if (restoredUser.role.toLowerCase() !== 'user') {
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
    try {
      await logout();
    } finally {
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
