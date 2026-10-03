import React, { useState } from 'react';
import { getCurrentLocation } from '../../services/location/location-service';
import { Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { request } from '../../core/api/api-client';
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

  const nav = useNavigation();
  const [values, setValues] = useState<Record<string, string>>({});
  const [id, setId] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function act(kind: 'estimate' | 'request' | 'status') {
    setBusy(true);
    try {
      if (kind === 'status') {
        const r = await request<{ status: string }>('/rickshaw/requests/' + id);
        setMessage('Ride status: ' + r.data.status);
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
          throw new Error('Enter valid pickup and destination coordinates.');
        return { latitude: lat, longitude: lon };
      };
      const body = {
        pickup: point('Pickup'),
        destination: point('Destination'),
      };
      if (kind === 'estimate') {
        const r = await request<{ estimated_fare: number; source: string }>(
          '/rickshaw/estimate',
          { method: 'POST', body: JSON.stringify(body) },
        );
        setMessage(
          'Estimated fare ₹' +
            r.data.estimated_fare +
            ' · ' +
            r.data.source.replace(/_/g, ' ') +
            '. Final fare may vary.',
        );
      } else {
        const r = await request<{ id: string; status: string }>(
          '/rickshaw/requests',
          { method: 'POST', body: JSON.stringify(body) },
        );
        setId(r.data.id);
        setMessage('Request sent. Waiting for an available driver.');
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Ride request failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page back={() => nav.goBack()}>
      <Heading
        title="Find an auto"
        subtitle="Request an auto rickshaw using your pickup and destination coordinates."
      />
      <Text style={ui.body}>
        Driver availability is confirmed after you request a ride.
      </Text>
      <Button
        quiet
        title="Use my current pickup location"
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
            else setMessage(result.message || 'Location unavailable.');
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
          label={label}
          keyboardType="numbers-and-punctuation"
          value={values[label] || ''}
          onChangeText={value => setValues(v => ({ ...v, [label]: value }))}
        />
      ))}
      <Message text={message} />
      {id ? (
        <Button
          title="Refresh ride status"
          busy={busy}
          onPress={() => act('status')}
        />
      ) : (
        <>
          <Button
            quiet
            title="Estimate fare"
            busy={busy}
            onPress={() => act('estimate')}
          />
          <Button
            title="Request auto"
            busy={busy}
            onPress={() => act('request')}
          />
        </>
      )}
    </Page>
  );
}
