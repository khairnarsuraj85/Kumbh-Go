import React, { useState } from 'react';
import { getCurrentLocation } from '../../services/location/location-service';
import { Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  estimateFare,
  getRideRequest,
  requestRide,
} from './api/rickshaw-api';
import { useLanguage } from '../../app/providers/LanguageProvider';
import {
  Page,
  Heading,
  Button,
  Field,
  Message,
  useKit,
} from '../../shared/components/Kit';
export function RideScreen() {
  const { ui } = useKit();
  const { t } = useLanguage();

  const nav = useNavigation();
  const [values, setValues] = useState<Record<string, string>>({});
  const [id, setId] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function act(kind: 'estimate' | 'request' | 'status') {
    setBusy(true);
    try {
      if (kind === 'status') {
        const r = await getRideRequest(id);
        setMessage(t('Ride status: {status}', { status: t(r.data.status) }));
        return;
      }
      const point = (prefix: string) => {
        const lat = Number(values[prefix + ' latitude']),
          lon = Number(values[prefix + ' longitude']);
        if (
          !values[prefix + ' latitude'] ||
          !values[prefix + ' longitude'] ||
          !Number.isFinite(lat) ||
          !Number.isFinite(lon) ||
          Math.abs(lat) > 90 ||
          Math.abs(lon) > 180
        )
          throw new Error(t('Enter valid pickup and destination coordinates.'));
        return { latitude: lat, longitude: lon };
      };
      const body = {
        pickup: point('Pickup'),
        destination: point('Destination'),
      };
      if (kind === 'estimate') {
        const r = await estimateFare(body.pickup, body.destination);
        setMessage(
          t('Estimated fare ₹{fare} · {source}. Final fare may vary.', {
            fare: r.data.estimated_fare ?? '—',
            source: t((r.data.source || 'estimate').replace(/_/g, ' ')),
          }),
        );
      } else {
        const r = await requestRide(body.pickup, body.destination);
        setId(r.data.id);
        setMessage(t('Request sent. Waiting for an available driver.'));
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('Ride request failed.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page back={() => nav.goBack()}>
      <Heading
        title={t('Find an auto')}
        subtitle={t('Request an auto rickshaw using your pickup and destination coordinates.')}
      />
      <Text style={ui.body}>
        {t('Driver availability is confirmed after you request a ride.')}
      </Text>
      <Button
        quiet
        title={t('Use my current pickup location')}
        busy={busy}
        onPress={async () => {
          setBusy(true);
          try {
            const result = await getCurrentLocation();
            if (result.coordinates)
              setValues(v => ({
                ...v,
                'Pickup latitude': String(result.coordinates!.latitude),
                'Pickup longitude': String(result.coordinates!.longitude),
              }));
            else setMessage(result.message || t('Location unavailable.'));
          } finally {
            setBusy(false);
          }
        }}
      />
      {[
        'Pickup latitude',
        'Pickup longitude',
        'Destination latitude',
        'Destination longitude',
      ].map(label => (
        <Field
          key={label}
          label={t(label)}
          keyboardType="numbers-and-punctuation"
          value={values[label] || ''}
          onChangeText={value => setValues(v => ({ ...v, [label]: value }))}
        />
      ))}
      <Message text={message} />
      {id ? (
        <Button
          title={t('Refresh ride status')}
          busy={busy}
          onPress={() => act('status')}
        />
      ) : (
        <>
          <Button
            quiet
            title={t('Estimate fare')}
            busy={busy}
            onPress={() => act('estimate')}
          />
          <Button
            title={t('Request auto')}
            busy={busy}
            onPress={() => act('request')}
          />
        </>
      )}
    </Page>
  );
}
