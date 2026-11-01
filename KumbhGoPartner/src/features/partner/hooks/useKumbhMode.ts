import {useCallback, useEffect, useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useWorkspace} from '../../../app/providers/PartnerWorkspaceProvider';

export type KumbhMode = 'NORMAL' | 'KUMBH';

export function useKumbhMode() {
  const {profile} = useWorkspace();
  const key = profile
    ? `partner.kumbh-mode.${profile.partner_type}.${profile.id}`
    : '';
  const [mode, setMode] = useState<KumbhMode>('NORMAL');

  useEffect(() => {
    let active = true;
    if (!key) return;
    AsyncStorage.getItem(key)
      .then(value => {
        if (active && (value === 'NORMAL' || value === 'KUMBH')) setMode(value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [key]);

  const selectMode = useCallback(
    async (value: KumbhMode) => {
      setMode(value);
      if (key) await AsyncStorage.setItem(key, value);
    },
    [key],
  );

  return {mode, selectMode};
}
