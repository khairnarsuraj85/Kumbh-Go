import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useSession } from '../../../app/providers/SessionProvider';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import {
  Button,
  Heading,
  Message,
  Page,
  useKit,
} from '../../../shared/components/Kit';
import {
  listTransportRideRequests,
  updateTransportRideRequest,
} from '../api/transport-api';
import type { TransportRideAction } from '../api/transport-api';
import type { TransportRideRequest } from '../types/transport';
import { captureTransportFailure } from '../services/transport-monitoring';
import { useTransportLocalProfile } from '../hooks/useTransportLocalProfile';

function actionsFor(status: string, cab: boolean): TransportRideAction[] {
  const normalized = status.toLowerCase();
  if (cab) {
    if (normalized === 'pending' || normalized === 'requested') return ['accepted', 'failed'];
    if (normalized === 'confirmed') return ['completed', 'cancelled'];
    return [];
  }
  if (normalized === 'searching') return ['accepted'];
  if (normalized === 'accepted') return ['arriving', 'cancelled'];
  if (normalized === 'arriving') return ['trip_started', 'cancelled'];
  if (normalized === 'trip_started' || normalized === 'in_progress') return ['completed'];
  return [];
}

function actionTitle(action: TransportRideAction) {
  const titles: Record<TransportRideAction, string> = {
    accepted: 'Accept ride',
    arriving: 'Mark as arriving',
    trip_started: 'Start trip',
    completed: 'Mark completed',
    cancelled: 'Cancel request',
    confirmed: 'Confirm booking',
    failed: 'Decline request',
  };
  return titles[action];
}

export function TransportServicesScreen() {
  const { ui } = useKit();
  const { t } = useLanguage();
  const { user } = useSession();
  const { profile, developmentPreview } = useWorkspace();
  const local = useTransportLocalProfile(
    user?.id,
    profile?.partner_type === 'CAB' ? 'CAB' : 'AUTO_RICKSHAW',
  );
  const [requests, setRequests] = useState<TransportRideRequest[]>([]);
  const [supported, setSupported] = useState(true);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    if (!profile || !user) return;
    setLoading(true);
    setMessage('');
    try {
      const result = await listTransportRideRequests({ partner: profile, user, developmentPreview });
      setSupported(result.supported);
      setRequests(result.requests);
    } catch (error) {
      captureTransportFailure('load_requests', error);
      setMessage('Ride requests are temporarily unavailable.');
    } finally {
      setLoading(false);
    }
  }, [developmentPreview, profile, user]);

  useEffect(() => {
    load();
  }, [load]);

  if (!profile || !user || (profile.partner_type !== 'AUTO_RICKSHAW' && profile.partner_type !== 'CAB'))
    return null;

  const cab = profile.partner_type === 'CAB';
  const actions = (ride: TransportRideRequest) => actionsFor(ride.rideStatus || ride.status, cab);
  const changeStatus = async (ride: TransportRideRequest, action: TransportRideAction) => {
    setBusyId(ride.id);
    setMessage('');
    try {
      if (developmentPreview) {
        setRequests(current => current.map(item => item.id === ride.id
          ? { ...item, status: action, rideStatus: action }
          : item));
        setMessage('Request status changed in development preview only.');
        return;
      }
      await updateTransportRideRequest({
        partner: profile,
        user,
        requestId: ride.id,
        action,
      });
      await load();
    } catch (error) {
      captureTransportFailure('update_request', error);
      setMessage(error instanceof Error ? error.message : 'Could not update this request.');
    } finally {
      setBusyId('');
    }
  };

  const driverApiUnavailable = !cab && user.role !== 'driver';
  const supplemental = local.profile?.supplemental;

  return (
    <Page>
      <Heading
        eyebrow={cab ? 'CAB SERVICE' : 'AUTO RICKSHAW SERVICE'}
        title={cab ? 'Cab requests' : 'Ride requests'}
        subtitle="Only requests returned by KumbhGo are shown here."
      />
      <View style={ui.card}>
        <Text style={ui.eyebrow}>{t('YOUR VEHICLE')}</Text>
        <Text style={ui.heading}>{profile.details.vehicle_number || t('Vehicle details not provided')}</Text>
        {profile.details.vehicle_model || supplemental?.vehicleModel ? <Text style={ui.body}>{profile.details.vehicle_model || supplemental?.vehicleModel}</Text> : null}
        {supplemental?.vehicleColor ? <Text style={ui.body}>{t('Color: ')}{supplemental.vehicleColor}</Text> : null}
        {supplemental?.seatingCapacity ? <Text style={ui.body}>{t('Seats: ')}{supplemental.seatingCapacity}</Text> : null}
        {profile.details.service_area ? <Text style={ui.body}>{t('Service area: ')}{profile.details.service_area}</Text> : null}
        {supplemental ? <Text style={ui.caption}>{t('Vehicle extras and operating hours are saved locally until supported by the transport API.')}</Text> : null}
      </View>
      {developmentPreview ? <Message text="DEVELOPMENT PREVIEW: request data and actions are sample-only." /> : null}
      {driverApiUnavailable ? <Message text="Auto rickshaw ride requests need a driver-enabled account in the current API. The signed-in partner account cannot access driver dispatch." /> : null}
      {!supported && !driverApiUnavailable ? <Message text="The connected API does not provide ride requests for this account." /> : null}
      <Button title="Refresh requests" quiet busy={loading} disabled={Boolean(busyId)} onPress={() => { load(); }} />
      <Message text={message} />
      {!loading && supported && !requests.length ? <Text style={ui.body}>{t('No ride requests yet.')}</Text> : null}
      {requests.map(ride => (
        <View key={ride.id} style={ui.card}>
          <Text style={ui.eyebrow}>{t((ride.rideStatus || ride.status || 'REQUEST').replace(/_/g, ' ').toUpperCase())}</Text>
          <Text selectable style={ui.body}>{t('Reference: ')}{ride.id}</Text>
          {ride.pickup ? <Text style={ui.body}>{t('Pickup: ')}{ride.pickup}</Text> : null}
          {ride.destination ? <Text style={ui.body}>{t('Destination: ')}{ride.destination}</Text> : null}
          {ride.passengers ? <Text style={ui.body}>{t('Passengers: ')}{ride.passengers}</Text> : null}
          {ride.startTime ? <Text style={ui.body}>{new Date(ride.startTime).toLocaleString()}</Text> : null}
          {ride.message ? <Text style={ui.body}>{ride.message}</Text> : null}
          {ride.fareMinorUnits !== undefined ? <Text style={ui.body}>{t('Fare from API: ')}{ride.currency || ''} {(ride.fareMinorUnits / 100).toFixed(2)}</Text> : null}
          {actions(ride).map(action => (
            <Button
              key={action}
              title={actionTitle(action)}
              quiet={action === 'cancelled' || action === 'failed'}
              busy={busyId === ride.id}
              disabled={Boolean(busyId)}
              onPress={() => {
                if (action === 'cancelled' || action === 'failed') {
                  Alert.alert(
                    t(action === 'failed' ? 'Decline this request?' : 'Cancel this request?'),
                    t('The customer will see the updated request status.'),
                    [
                      { text: t('Keep request'), style: 'cancel' },
                      { text: t('Continue'), style: 'destructive', onPress: () => { changeStatus(ride, action); } },
                    ],
                  );
                  return;
                }
                changeStatus(ride, action);
              }}
            />
          ))}
        </View>
      ))}
    </Page>
  );
}
