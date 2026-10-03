import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { request } from '../../core/api/api-client';
import { Catalog, Partner } from '../../features/onboarding/types/partner';
import { useSession } from './SessionProvider';
type Workspace = {
  profile: Partner | null;
  catalog: Catalog | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  update: (partner: Partner) => void;
};
const Context = createContext<Workspace | null>(null);
export function PartnerWorkspaceProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useSession();
  const [profile, setProfile] = useState<Partner | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setError('');
    try {
      const [p, c] = await Promise.all([
        request<Partner | null>('/partners/me'),
        request<Catalog>('/partners/catalog'),
      ]);
      setProfile(p.data);
      setCatalog(c.data);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not load your workspace.',
      );
    } finally {
      setLoading(false);
    }
  }, [user]);
  useEffect(() => {
    setLoading(true);
    refresh();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, 60000);
    return () => {
      listener.remove();
      clearInterval(timer);
    };
  }, [refresh]);
  return (
    <Context.Provider
      value={{ profile, catalog, loading, error, refresh, update: setProfile }}
    >
      {children}
    </Context.Provider>
  );
}
export function useWorkspace() {
  const value = useContext(Context);
  if (!value) throw new Error('PartnerWorkspaceProvider is required');
  return value;
}
