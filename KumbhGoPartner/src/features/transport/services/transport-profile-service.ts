import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  TransportAvailabilityStatus,
  TransportLocalProfile,
  TransportSupplementalDetails,
} from '../types/transport';
import { getDefaultTransportDetails } from '../config/transport-config';
import type { TransportPartnerType } from '../types/transport';

const storageKey = (userId: string, partnerType: TransportPartnerType) =>
  `transport-partner:${userId}:${partnerType}`;

export function createEmptyTransportLocalProfile(
  partnerType: TransportPartnerType,
): TransportLocalProfile {
  return {
    supplemental: getDefaultTransportDetails(partnerType),
    availabilityStatus: 'OFFLINE',
    documentPreviewUris: {},
  };
}

export async function loadTransportLocalProfile(
  userId: string,
  partnerType: TransportPartnerType,
): Promise<TransportLocalProfile> {
  const fallback = createEmptyTransportLocalProfile(partnerType);
  try {
    const stored = await AsyncStorage.getItem(storageKey(userId, partnerType));
    if (!stored) return fallback;
    const parsed = JSON.parse(stored) as Partial<TransportLocalProfile>;
    return {
      supplemental: {
        ...fallback.supplemental,
        ...(parsed.supplemental ?? {}),
      },
      availabilityStatus:
        parsed.availabilityStatus === 'ONLINE' ||
        parsed.availabilityStatus === 'BUSY'
          ? parsed.availabilityStatus
          : 'OFFLINE',
      documentPreviewUris:
        parsed.documentPreviewUris &&
        typeof parsed.documentPreviewUris === 'object'
          ? parsed.documentPreviewUris
          : {},
    };
  } catch {
    return fallback;
  }
}

export async function saveTransportLocalProfile(
  userId: string,
  partnerType: TransportPartnerType,
  update: Partial<TransportLocalProfile>,
) {
  const current = await loadTransportLocalProfile(userId, partnerType);
  const next: TransportLocalProfile = {
    ...current,
    ...update,
    supplemental: {
      ...current.supplemental,
      ...(update.supplemental ?? {}),
    },
    documentPreviewUris: {
      ...current.documentPreviewUris,
      ...(update.documentPreviewUris ?? {}),
    },
  };
  await AsyncStorage.setItem(storageKey(userId, partnerType), JSON.stringify(next));
  return next;
}

export async function saveTransportSupplementalDetails(
  userId: string,
  partnerType: TransportPartnerType,
  supplemental: TransportSupplementalDetails,
) {
  return saveTransportLocalProfile(userId, partnerType, { supplemental });
}

export async function saveTransportAvailabilityStatus(
  userId: string,
  partnerType: TransportPartnerType,
  availabilityStatus: TransportAvailabilityStatus,
) {
  return saveTransportLocalProfile(userId, partnerType, {
    availabilityStatus,
  });
}

export async function saveTransportDocumentPreview(
  userId: string,
  partnerType: TransportPartnerType,
  documentType: string,
  uri: string,
) {
  return saveTransportLocalProfile(userId, partnerType, {
    documentPreviewUris: { [documentType]: uri },
  });
}
