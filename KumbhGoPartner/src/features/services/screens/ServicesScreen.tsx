import React, { useEffect, useState } from 'react';
import { getCurrentLocation } from '../../../services/location/location-service';
import { Text, View } from 'react-native';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import { request } from '../../../core/api/api-client';
import {
  Page,
  Heading,
  Button,
  Field,
  Choice,
  Message,
  useKit,
} from '../../../shared/components/Kit';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import { TransportServicesScreen } from '../../transport/screens/TransportServicesScreen';
import { HotelServicesScreen } from '../../hotel/screens/HotelServicesScreen';
import { RestaurantServicesScreen } from '../../restaurant/screens/RestaurantServicesScreen';
import { ParkingServicesScreen } from '../../parking/screens/ParkingServicesScreen';
import { BusOperationsScreen } from '../../transport/screens/BusOperationsScreen';
import { GuideServicesScreen } from '../../guide/screens/GuideServicesScreen';
type RecordItem = {
  id: string;
  name?: string;
  price?: number;
  quantity?: number;
  status?: string;
  ride_status?: string;
};
function LegacyServicesScreen() {
  const { ui } = useKit();
  const { t } = useLanguage();

  const { profile, catalog, refresh, developmentPreview } = useWorkspace();
  const [values, setValues] = useState<Record<string, string>>({});
  const [items, setItems] = useState<RecordItem[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [available, setAvailable] = useState(false);
  const [listingId, setListingId] = useState('');
  const role = profile?.partner_type;
  const business = '/businesses/' + profile?.business_id;
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : 'Could not update your service.',
      );
    } finally {
      setBusy(false);
    }
  };
  const load = async () => {
    if (!profile) return;
    if (developmentPreview) {
      setListingId('development-preview-listing');
      if (profile.partner_type === 'AUTO_RICKSHAW')
        setItems([
          {
            id: 'DEMO-RIDE-001',
            ride_status: 'searching',
          },
        ]);
      return;
    }
    if (['HOTEL', 'RESTAURANT', 'PARKING'].includes(profile.partner_type)) {
      const listing = await request<RecordItem | null>(business + '/listing');
      setListingId(listing.data?.id || '');
      if (listing.data && role !== 'PARKING')
        setItems(
          (
            await request<RecordItem[]>(
              '/' +
                (role === 'HOTEL' ? 'hotels' : 'restaurants') +
                '/' +
                listing.data.id +
                '/' +
                (role === 'HOTEL' ? 'rooms' : 'menu'),
            )
          ).data,
        );
    } else if (role === 'AUTO_RICKSHAW')
      setItems((await request<RecordItem[]>('/driver/requests')).data);
  };
  useEffect(() => {
    run(load);
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!profile) return null;
  const field = (key: string, label: string, numeric = false) => (
    <Field
      key={key}
      label={label}
      keyboardType={numeric ? 'numeric' : 'default'}
      value={values[key] || ''}
      onChangeText={value => setValues(v => ({ ...v, [key]: value }))}
    />
  );
  const publish = () =>
    run(async () => {
      if (developmentPreview) {
        setMessage('Saved in development preview.');
        return;
      }
      const common = profile.common;
      const body = {
        name: String(common.business_name),
        address: String(common.address),
        latitude: Number(common.latitude),
        longitude: Number(common.longitude),
        ...(role === 'PARKING'
          ? {
              car_capacity: Number(values.capacity),
              bike_capacity: 0,
              available_car_spaces: Number(values.available),
              available_bike_spaces: 0,
              status: 'open',
            }
          : { is_active: true }),
      };
      await request(business + '/listing', {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      await load();
      setMessage('Listing published.');
    });
  const add = () =>
    run(async () => {
      if (developmentPreview) {
        setItems(current => [
          ...current,
          {
            id: `DEMO-ROOM-${Date.now()}`,
            name: values.name,
            price: Number(values.price),
          },
        ]);
        setMessage('Saved in development preview.');
        return;
      }
      const payload = {
        name: values.name,
        price: Number(values.price),
        ...(role === 'HOTEL'
          ? {
              capacity: Number(values.capacity),
              quantity: Number(values.quantity),
            }
          : { description: values.description || '', is_available: true }),
      };
      await request(business + (role === 'HOTEL' ? '/rooms' : '/menu'), {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await load();
      setMessage('Saved.');
    });
  return (
    <Page>
      <Heading
        eyebrow={
          catalog?.roles.find(item => item.type === role)?.label ??
          role?.replace(/_/g, ' ')
        }
        title="Manage your service"
        subtitle={String(profile.common.business_name)}
      />
      <Message text={message} />
      {['HOTEL', 'RESTAURANT', 'PARKING'].includes(role!) ? (
        <>
          {role === 'PARKING' ? (
            <>
              {field('capacity', 'Total car spaces', true)}
              {field('available', 'Available car spaces', true)}
              <Button
                title="Publish parking availability"
                busy={busy}
                onPress={publish}
              />
            </>
          ) : !listingId ? (
            <>
              <Text style={ui.body}>
                {t('Publish your verified business profile before adding')}{' '}
                {t(role === 'HOTEL' ? 'rooms' : 'menu items')}.
              </Text>
              <Button title="Publish listing" busy={busy} onPress={publish} />
            </>
          ) : (
            <>
              <View style={ui.card}>
                <Text style={ui.heading}>
                  {t(role === 'HOTEL' ? 'Add a room type' : 'Add a menu item')}
                </Text>
                {field('name', 'Name')}
                {field('price', 'Price in rupees', true)}
                {role === 'HOTEL' ? (
                  <>
                    {field('capacity', 'Guests per room', true)}
                    {field('quantity', 'Number of rooms', true)}
                  </>
                ) : (
                  field('description', 'Description')
                )}
                <Button
                  title="Save"
                  busy={busy}
                  disabled={!values.name || !values.price}
                  onPress={add}
                />
              </View>
              {items.map(item => (
                <View key={item.id} style={ui.card}>
                  <Text style={ui.heading}>{item.name}</Text>
                  <Text style={ui.body}>₹{item.price}</Text>
                  {role === 'HOTEL' && (
                    <>
                      {field(
                        'date-' + item.id,
                        'Availability date (YYYY-MM-DD)',
                      )}
                      {field('count-' + item.id, 'Rooms available', true)}
                      <Button
                        quiet
                        title="Update availability"
                        busy={busy}
                        onPress={() =>
                          run(async () => {
                            if (developmentPreview) {
                              setMessage(
                                'Availability saved in development preview.',
                              );
                              return;
                            }
                            await request(
                              business + '/rooms/' + item.id + '/availability',
                              {
                                method: 'PUT',
                                body: JSON.stringify({
                                  date: values['date-' + item.id],
                                  available: Number(values['count-' + item.id]),
                                }),
                              },
                            );
                            setMessage('Room availability saved.');
                          })
                        }
                      />
                    </>
                  )}
                </View>
              ))}
            </>
          )}
        </>
      ) : role === 'AUTO_RICKSHAW' ? (
        <>
          <View style={ui.card}>
            <Text style={ui.heading}>{t('Your vehicle')}</Text>
            <Text style={ui.body}>{profile.details.vehicle_number}</Text>
            <Button
              quiet
              title="Use my current location"
              busy={busy}
              onPress={() =>
                run(async () => {
                  const result = await getCurrentLocation();
                  if (!result.coordinates)
                    throw new Error(result.message || 'Location unavailable.');
                  setValues(v => ({
                    ...v,
                    latitude: String(result.coordinates!.latitude),
                    longitude: String(result.coordinates!.longitude),
                  }));
                })
              }
            />
            {field('latitude', 'Current latitude')}
            {field('longitude', 'Current longitude')}
            <View style={ui.row}>
              <Choice
                label="Online"
                selected={available}
                onPress={() => setAvailable(true)}
              />
              <Choice
                label="Offline"
                selected={!available}
                onPress={() => setAvailable(false)}
              />
            </View>
            <Button
              title="Update driver status"
              busy={busy}
              onPress={() =>
                run(async () => {
                  if (developmentPreview) {
                    setMessage('Saved in development preview.');
                    return;
                  }
                  if (!values.latitude || !values.longitude)
                    throw new Error('Enter your current coordinates.');
                  await request('/driver/profile', {
                    method: 'PUT',
                    body: JSON.stringify({
                      vehicle_number: profile.details.vehicle_number,
                      latitude: Number(values.latitude),
                      longitude: Number(values.longitude),
                      available,
                    }),
                  });
                  setMessage(
                    'Driver status updated. Refresh your location at least every five minutes while available.',
                  );
                })
              }
            />
          </View>
          {items.map(item => (
            <View key={item.id} style={ui.card}>
              <Text style={ui.heading}>
                {t('Ride')} ·{' '}
                {t((item.ride_status ?? '').replace(/_/g, ' ').toUpperCase())}
              </Text>
              <Text style={ui.body}>{item.id}</Text>
              {(item.ride_status === 'searching'
                ? ['accepted']
                : item.ride_status === 'accepted'
                  ? ['arriving', 'cancelled']
                  : item.ride_status === 'arriving'
                    ? ['trip_started', 'cancelled']
                    : item.ride_status === 'trip_started'
                      ? ['completed']
                      : []
              ).map(status => (
                <Button
                  key={status}
                  quiet
                  title={t(status.replace(/_/g, ' ').toUpperCase())}
                  busy={busy}
                  onPress={() =>
                    run(async () => {
                      if (developmentPreview) {
                        setItems(current =>
                          current.map(currentItem =>
                            currentItem.id === item.id
                              ? { ...currentItem, ride_status: status }
                              : currentItem,
                          ),
                        );
                        return;
                      }
                      await request('/driver/requests/' + item.id + '/status', {
                        method: 'POST',
                        body: JSON.stringify({ status }),
                      });
                      await load();
                    })
                  }
                />
              ))}
            </View>
          ))}
        </>
      ) : (
        <>
          <Text style={ui.body}>
            {t(
              'Update your public service information and whether you are accepting new requests.',
            )}
          </Text>
          {(role === 'BUS'
            ? ['route', 'schedule']
            : role === 'CAB'
              ? ['service_area']
              : ['offerings', 'opening_hours']
          ).map(key => field(key, key.replace(/_/g, ' ')))}
          <View style={ui.row}>
            <Choice
              label="Available"
              selected={available}
              onPress={() => setAvailable(true)}
            />
            <Choice
              label="Unavailable"
              selected={!available}
              onPress={() => setAvailable(false)}
            />
          </View>
          <Button
            title="Save service information"
            busy={busy}
            onPress={() =>
              run(async () => {
                if (developmentPreview) {
                  setMessage('Saved in development preview.');
                  return;
                }
                await request('/partners/me/operations', {
                  method: 'PUT',
                  body: JSON.stringify({ ...values, available }),
                });
                await refresh();
                setMessage('Service information saved.');
              })
            }
          />
          {Object.entries(profile.operations || {}).map(([key, value]) => (
            <Text key={key} style={ui.body}>
              {t(key.replace(/_/g, ' '))}: {String(value)}
            </Text>
          ))}
        </>
      )}
      <Button quiet title="Refresh" busy={busy} onPress={() => run(load)} />
    </Page>
  );
}

export function ServicesScreen() {
  const { profile } = useWorkspace();
  if (profile?.partner_type === 'AUTO_RICKSHAW' || profile?.partner_type === 'CAB')
    return <TransportServicesScreen />;
  if (profile?.partner_type === 'HOTEL') return <HotelServicesScreen />;
  if (profile?.partner_type === 'RESTAURANT') return <RestaurantServicesScreen />;
  if (profile?.partner_type === 'PARKING') return <ParkingServicesScreen />;
  if (profile?.partner_type === 'BUS') return <BusOperationsScreen />;
  if (profile?.partner_type === 'TOUR_GUIDE') return <GuideServicesScreen />;
  return <LegacyServicesScreen />;
}
