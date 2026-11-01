import { useCallback, useEffect, useState } from 'react';
import type {
  TransportLocalProfile,
  TransportPartnerType,
} from '../types/transport';
import {
  loadTransportLocalProfile,
  saveTransportLocalProfile,
} from '../services/transport-profile-service';
import { captureTransportFailure } from '../services/transport-monitoring';

export function useTransportLocalProfile(
  userId: string | undefined,
  partnerType: TransportPartnerType,
) {
  const [profile, setProfile] = useState<TransportLocalProfile | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      setProfile(await loadTransportLocalProfile(userId, partnerType));
      setError('');
    } catch (e) {
      captureTransportFailure('load_profile', e);
      setError('Could not load saved transport details.');
    }
  }, [partnerType, userId]);

  useEffect(() => {
    let active = true;
    if (userId) {
      loadTransportLocalProfile(userId, partnerType)
        .then(value => {
          if (active) setProfile(value);
        })
        .catch(e => {
          captureTransportFailure('load_profile', e);
          if (active) setError('Could not load saved transport details.');
        });
    }
    return () => {
      active = false;
    };
  }, [partnerType, userId]);

  const save = useCallback(
    async (update: Partial<TransportLocalProfile>) => {
      if (!userId) throw new Error('Sign in to save transport details.');
      try {
        const updated = await saveTransportLocalProfile(
          userId,
          partnerType,
          update,
        );
        setProfile(updated);
        setError('');
        return updated;
      } catch (e) {
        captureTransportFailure('save_profile', e);
        setError('Could not save transport details on this device.');
        throw e;
      }
    },
    [partnerType, userId],
  );

  return { profile, error, refresh, save };
}
