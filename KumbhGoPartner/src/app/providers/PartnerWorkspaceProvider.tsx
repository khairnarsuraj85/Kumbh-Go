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
import { PUBLIC_CONFIG } from '../../core/config/public-config';
import {
  createDevelopmentPartnerCatalog,
  createDevelopmentPartnerProfile,
  getDevelopmentPartnerType,
  isDevelopmentPartnerUser,
} from '../../core/config/development-preview';
import { Catalog, Partner } from '../../features/onboarding/types/partner';
import { useSession } from './SessionProvider';
type Workspace = {
  profile: Partner | null;
  catalog: Catalog | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  update: (partner: Partner) => void;
  developmentPreview: boolean;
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
  const developmentPreview =
    __DEV__ &&
    PUBLIC_CONFIG.environment === 'development' &&
    isDevelopmentPartnerUser(user?.id);
  const refresh = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setCatalog(null);
      setLoading(false);
      return;
    }
    if (
      __DEV__ &&
      PUBLIC_CONFIG.environment === 'development' &&
      isDevelopmentPartnerUser(user.id)
    ) {
      const partnerType = getDevelopmentPartnerType(user.id);
      setProfile(createDevelopmentPartnerProfile(partnerType));
      setCatalog(createDevelopmentPartnerCatalog(partnerType));
      setError('');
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
    if (developmentPreview) return;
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
  }, [developmentPreview, refresh]);
  return (
    <Context.Provider
      value={{
        profile,
        catalog,
        loading,
        error,
        refresh,
        update: setProfile,
        developmentPreview,
      }}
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
