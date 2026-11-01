import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useWorkspace } from '../../../app/providers/PartnerWorkspaceProvider';
import { useLanguage } from '../../../core/i18n/LanguageProvider';
import {
  Button,
  Choice,
  Field,
  Heading,
  Message,
  Page,
  useKit,
} from '../../../shared/components/Kit';
import {
  deleteBusResource,
  loadBusInventory,
  saveBusResource,
} from '../api/bus-api';
import type {
  BusInventoryCounts,
  BusRoute,
  BusService,
  BusTrip,
  BusVehicle,
} from '../types/bus';
import { uploadPartnerPhoto } from '../../media/api/media-api';
import { captureTransportFailure } from '../services/transport-monitoring';

type BusInventory = {
  services: BusService[];
  routes: BusRoute[];
  vehicles: BusVehicle[];
  trips: BusTrip[];
};
type Resource = keyof BusInventory;
type BusOperationsPanelProps = {
  setupMode?: boolean;
  onInventoryChange?: (counts: BusInventoryCounts) => void;
};

const EMPTY_INVENTORY: BusInventory = {
  services: [],
  routes: [],
  vehicles: [],
  trips: [],
};
const CATEGORIES = [
  'local_shuttle',
  'kumbh_shuttle',
  'intercity',
  'private_bus',
  'tourist_bus',
  'contract_group',
];
function splitList(value: string) {
  return value
    .split(/[,\n]/)
    .map(item => item.trim())
    .filter(Boolean);
}

function joinList(value: unknown) {
  return Array.isArray(value) ? value.filter(item => typeof item === 'string').join(', ') : '';
}

function textValue(value: unknown) {
  return value === null || value === undefined ? '' : String(value);
}

function optionalNumber(value: string) {
  return value.trim() ? Number(value.trim()) : null;
}

function title(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, character => character.toUpperCase());
}

function formFrom(item?: Record<string, unknown>): Record<string, string> {
  const next: Record<string, string> = {};
  Object.entries(item ?? {}).forEach(([key, value]) => {
    next[key] = Array.isArray(value)
      ? joinList(value)
      : typeof value === 'boolean'
        ? String(value)
        : textValue(value);
  });
  return next;
}

function resourcePayload(resource: Resource, form: Record<string, string>) {
  if (resource === 'services') {
    return {
      ...form,
      pickup_locations: splitList(form.pickup_locations ?? ''),
      dropoff_locations: splitList(form.dropoff_locations ?? ''),
      operating_days: splitList(form.operating_days ?? '').map(day => day.toLowerCase()),
      passenger_capacity: optionalNumber(form.passenger_capacity ?? ''),
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      service_start_date: form.service_start_date || null,
      service_end_date: form.service_end_date || null,
      is_active: form.is_active === 'true',
      is_kumbh_service: form.is_kumbh_service === 'true',
    };
  }
  if (resource === 'routes') {
    return {
      ...form,
      service_id: form.service_id || null,
      stops: splitList(form.stops ?? ''),
      operating_days: splitList(form.operating_days ?? '').map(day => day.toLowerCase()),
      capacity: optionalNumber(form.capacity ?? ''),
      estimated_arrival_time: form.estimated_arrival_time || null,
    };
  }
  if (resource === 'vehicles') {
    return {
      ...form,
      seating_capacity: Number(form.seating_capacity),
      amenities: splitList(form.amenities ?? ''),
      photos: splitList(form.photos ?? ''),
    };
  }
  return {
    ...form,
    arrival_at: form.arrival_at || null,
    passenger_capacity: Number(form.passenger_capacity),
  };
}

export function BusOperationsPanel({
  setupMode = false,
  onInventoryChange,
}: BusOperationsPanelProps) {
  const { ui } = useKit();
  const { t } = useLanguage();
  const { profile, developmentPreview } = useWorkspace();
  const [inventory, setInventory] = useState(EMPTY_INVENTORY);
  const [resource, setResource] = useState<Resource>('services');
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const availableResources = useMemo<Resource[]>(
    () => setupMode ? ['services', 'routes', 'vehicles'] : ['services', 'routes', 'vehicles', 'trips'],
    [setupMode],
  );

  const refresh = useCallback(async () => {
    if (developmentPreview) {
      setInventory(EMPTY_INVENTORY);
      setLoading(false);
      onInventoryChange?.({ services: 0, routes: 0, vehicles: 0, trips: 0 });
      return;
    }
    setLoading(true);
    try {
      const result = await loadBusInventory();
      setInventory(result);
      onInventoryChange?.({
        services: result.services.length,
        routes: result.routes.length,
        vehicles: result.vehicles.length,
        trips: result.trips.length,
      });
      setMessage('');
    } catch (error) {
      captureTransportFailure('bus_load', error);
      setMessage(error instanceof Error ? error.message : 'Could not load bus operations.');
    } finally {
      setLoading(false);
    }
  }, [developmentPreview, onInventoryChange]);

  useEffect(() => {
    refresh();
  }, [refresh, profile?.id]);

  const items = inventory[resource] as Array<Record<string, unknown> & { id: string }>;
  const resourceName = resource.slice(0, -1);
  const beginCreate = (nextResource: Resource) => {
    setResource(nextResource);
    setEditingId('');
    setForm({
      status: nextResource === 'routes' ? 'draft' : nextResource === 'vehicles' ? 'inactive' : 'scheduled',
      is_active: 'false',
      is_kumbh_service: 'false',
      ...(nextResource === 'trips'
        ? { departure_at: '', passenger_capacity: '' }
        : {}),
    });
  };

  const beginEdit = (nextResource: Resource, item: Record<string, unknown> & { id: string }) => {
    setResource(nextResource);
    setEditingId(item.id);
    setForm(formFrom(item));
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      captureTransportFailure('bus_operation', error);
      setMessage(error instanceof Error ? error.message : 'Could not save bus operations.');
    } finally {
      setBusy(false);
    }
  };

  const addVehiclePhoto = () => run(async () => {
    const selection = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: 1,
      maxWidth: 1600,
      maxHeight: 1600,
      quality: 0.8,
    });
    if (selection.didCancel) return;
    const photo = selection.assets?.[0];
    if (selection.errorCode || !photo?.uri)
      throw new Error('Could not select a vehicle photo.');
    const uploaded = await uploadPartnerPhoto({
      uri: photo.uri,
      type: photo.type || 'image/jpeg',
      name: photo.fileName || 'bus-vehicle.jpg',
    });
    setForm(current => ({
      ...current,
      photos: [...splitList(current.photos ?? ''), uploaded.data.id].join(', '),
    }));
    setMessage('Vehicle photo uploaded. Save the vehicle to attach it.');
  });

  const save = () => run(async () => {
    if (developmentPreview) throw new Error('Bus operator management requires a live partner account. Preview data is not saved.');
    await saveBusResource(resource, resourcePayload(resource, form), editingId || undefined);
    setForm({});
    setEditingId('');
    await refresh();
    setMessage(editingId ? 'Changes saved.' : `${title(resourceName)} saved.`);
  });

  const remove = (itemId: string) => run(async () => {
    if (developmentPreview) throw new Error('Bus operator management requires a live partner account.');
    await deleteBusResource(resource, itemId);
    if (editingId === itemId) {
      setEditingId('');
      setForm({});
    }
    await refresh();
    setMessage(`${title(resourceName)} removed.`);
  });

  const fields: Record<Resource, { key: string; label: string; keyboardType?: 'default' | 'numeric' | 'phone-pad'; multiline?: boolean; hint?: string }[]> = {
    services: [
      { key: 'name', label: 'Service name' },
      { key: 'operating_area', label: 'Operating area' },
      { key: 'pickup_locations', label: 'Pickup locations (comma separated)' },
      { key: 'dropoff_locations', label: 'Drop-off locations (comma separated)' },
      { key: 'operating_days', label: 'Operating days (comma separated)' },
      { key: 'start_time', label: 'Service start time (HH:MM)' },
      { key: 'end_time', label: 'Service end time (HH:MM)' },
      { key: 'passenger_capacity', label: 'Configured passenger capacity', keyboardType: 'numeric' },
      { key: 'accessibility_info', label: 'Accessibility information' },
      { key: 'service_start_date', label: 'Service start date (YYYY-MM-DD)' },
      { key: 'service_end_date', label: 'Service end date (YYYY-MM-DD)' },
      { key: 'description', label: 'Description', multiline: true },
    ],
    routes: [
      { key: 'route_name', label: 'Route name' },
      { key: 'route_code', label: 'Route code' },
      { key: 'start_location', label: 'Starting location' },
      { key: 'destination', label: 'Destination' },
      { key: 'stops', label: 'Intermediate stops in sequence (comma separated)' },
      { key: 'departure_time', label: 'Scheduled departure (HH:MM)' },
      { key: 'estimated_arrival_time', label: 'Estimated arrival (HH:MM)' },
      { key: 'operating_days', label: 'Operating days (comma separated)' },
      { key: 'capacity', label: 'Configured route capacity', keyboardType: 'numeric' },
      { key: 'pickup_rules', label: 'Pickup rules' },
      { key: 'dropoff_rules', label: 'Drop-off rules' },
      { key: 'description', label: 'Route description', multiline: true },
    ],
    vehicles: [
      { key: 'display_name', label: 'Vehicle display name' },
      { key: 'vehicle_type', label: 'Vehicle type' },
      { key: 'registration_number', label: 'Registration number (private)' },
      { key: 'seating_capacity', label: 'Seating capacity', keyboardType: 'numeric' },
      { key: 'amenities', label: 'Amenities (comma separated)' },
      { key: 'accessibility_features', label: 'Accessibility features' },
    ],
    trips: [
      { key: 'departure_at', label: 'Departure date/time (ISO 8601 with timezone)', hint: 'Example format: 2026-10-17T09:30:00+05:30' },
      { key: 'arrival_at', label: 'Scheduled arrival date/time (ISO 8601 with timezone)' },
      { key: 'passenger_capacity', label: 'Configured passenger capacity', keyboardType: 'numeric' },
    ],
  };

  return (
    <View>
      {developmentPreview ? <Message text="Bus records are managed through the authenticated partner API. Development preview does not create sample routes, vehicles or trips." /> : null}
      <View style={ui.wrap}>
        {availableResources.map(item => (
          <Choice
            key={item}
            label={title(item)}
            selected={resource === item}
            onPress={() => {
              setResource(item);
              setEditingId('');
              setForm({});
              setMessage('');
            }}
          />
        ))}
      </View>
      <View style={ui.row}>
        <Text style={ui.heading}>{title(resource)}</Text>
        <Button quiet title={`Add ${resourceName}`} disabled={developmentPreview} onPress={() => beginCreate(resource)} />
      </View>
      {loading ? <Text style={ui.caption}>{t('Loading')}…</Text> : null}
      {!loading && !message && !developmentPreview && !items.length ? <Text style={ui.caption}>{t(`No ${resource} have been configured yet.`)}</Text> : null}
      {items.map(item => {
        const display = resource === 'services'
          ? `${textValue(item.name)} · ${title(textValue(item.category))}`
          : resource === 'routes'
            ? `${textValue(item.route_name)} · ${textValue(item.start_location)} → ${textValue(item.destination)}`
            : resource === 'vehicles'
              ? `${textValue(item.display_name)} · ${textValue(item.seating_capacity)} seats`
              : `${textValue(item.route_name)} · ${textValue(item.departure_at)}`;
        return (
          <View key={item.id} style={ui.card}>
            <Text style={ui.heading}>{display}</Text>
            <Text style={ui.body}>{title(textValue(item.status || (item.is_active ? 'active' : 'inactive')))}</Text>
            {resource === 'vehicles' ? <Text style={ui.caption}>{item.registration_on_file ? 'Registration number is stored privately.' : 'No registration number on file.'}</Text> : null}
            {resource === 'trips' ? <Text style={ui.caption}>Configured capacity: {textValue(item.passenger_capacity)}. Booking counts and remaining seats are not available here.</Text> : null}
            <View style={ui.row}>
              <Button quiet title="Edit" disabled={developmentPreview || (resource === 'trips' && ['completed', 'cancelled'].includes(textValue(item.status)))} onPress={() => beginEdit(resource, item)} />
              <Button quiet title="Delete" disabled={developmentPreview || (resource === 'trips' && item.status !== 'scheduled')} onPress={() => { remove(item.id); }} />
            </View>
          </View>
        );
      })}
      {form && Object.keys(form).length > 0 ? (
        <View style={ui.card}>
          <Text style={ui.heading}>{editingId ? `Edit ${resourceName}` : `Add ${resourceName}`}</Text>
          {resource === 'services' ? (
            <>
              <Text style={ui.body}>Service category</Text>
              <View style={ui.wrap}>{CATEGORIES.map(category => <Choice key={category} label={title(category)} selected={form.category === category} onPress={() => setForm(current => ({ ...current, category }))} />)}</View>
              <Text style={ui.body}>Kumbh Mela service designation</Text>
              <View style={ui.wrap}>{['true', 'false'].map(value => <Choice key={value} label={value === 'true' ? 'Yes' : 'No'} selected={form.is_kumbh_service === value} onPress={() => setForm(current => ({ ...current, is_kumbh_service: value }))} />)}</View>
              <Text style={ui.body}>Service availability</Text>
              <View style={ui.wrap}>{['true', 'false'].map(value => <Choice key={value} label={value === 'true' ? 'Active' : 'Inactive'} selected={form.is_active === value} onPress={() => setForm(current => ({ ...current, is_active: value }))} />)}</View>
            </>
          ) : null}
          {resource === 'routes' ? (
            <>
              <Text style={ui.body}>Associated service</Text>
              <View style={ui.wrap}>
                <Choice label="No service selected" selected={!form.service_id} onPress={() => setForm(current => ({ ...current, service_id: '' }))} />
                {inventory.services.map(service => <Choice key={service.id} label={service.name} selected={form.service_id === service.id} onPress={() => setForm(current => ({ ...current, service_id: service.id }))} />)}
              </View>
              <Text style={ui.body}>Route status</Text>
              <View style={ui.wrap}>{['draft', 'active', 'inactive'].map(status => <Choice key={status} label={title(status)} selected={form.status === status} onPress={() => setForm(current => ({ ...current, status }))} />)}</View>
            </>
          ) : null}
          {resource === 'vehicles' ? (
            <>
              <Text style={ui.body}>Vehicle status</Text>
              <View style={ui.wrap}>{['active', 'inactive', 'maintenance'].map(status => <Choice key={status} label={title(status)} selected={form.status === status} onPress={() => setForm(current => ({ ...current, status }))} />)}</View>
              <Text style={ui.body}>Public vehicle photos</Text>
              {splitList(form.photos ?? '').map(photoId => (
                <View key={photoId} style={ui.row}>
                  <Text style={ui.caption}>Uploaded vehicle photo</Text>
                  <Button quiet title="Remove photo" onPress={() => setForm(current => ({ ...current, photos: splitList(current.photos ?? '').filter(item => item !== photoId).join(', ') }))} />
                </View>
              ))}
              <Button quiet title="Upload vehicle photo" busy={busy} onPress={() => { addVehiclePhoto(); }} />
            </>
          ) : null}
          {resource === 'trips' ? (
            <>
              <Text style={ui.body}>Active route</Text>
              <View style={ui.wrap}>{inventory.routes.filter(route => route.status === 'active').map(route => <Choice key={route.id} label={route.route_name} selected={form.route_id === route.id} onPress={() => setForm(current => ({ ...current, route_id: route.id }))} />)}</View>
              <Text style={ui.body}>Active vehicle</Text>
              <View style={ui.wrap}>{inventory.vehicles.filter(vehicle => vehicle.status === 'active').map(vehicle => <Choice key={vehicle.id} label={vehicle.display_name} selected={form.vehicle_id === vehicle.id} onPress={() => setForm(current => ({ ...current, vehicle_id: vehicle.id }))} />)}</View>
              {editingId ? (() => {
                const currentStatus = inventory.trips.find(trip => trip.id === editingId)?.status ?? 'scheduled';
                const transitions: Record<string, string[]> = {
                  scheduled: ['scheduled', 'boarding', 'cancelled'],
                  boarding: ['boarding', 'departed', 'cancelled'],
                  departed: ['departed', 'completed'],
                };
                return (
                  <>
                    <Text style={ui.body}>Trip status</Text>
                    <View style={ui.wrap}>{(transitions[currentStatus] ?? []).map(status => <Choice key={status} label={title(status)} selected={form.status === status} onPress={() => setForm(current => ({ ...current, status }))} />)}</View>
                  </>
                );
              })() : <Text style={ui.caption}>New trips start as scheduled.</Text>}
            </>
          ) : null}
          {fields[resource].map(field => (
            <Field
              key={field.key}
              label={field.label}
              value={form[field.key] ?? ''}
              keyboardType={field.keyboardType ?? 'default'}
              multiline={field.multiline}
              numberOfLines={field.multiline ? 4 : 1}
              placeholder={field.hint}
              onChangeText={value => setForm(current => ({ ...current, [field.key]: value }))}
            />
          ))}
          <View style={ui.row}>
            <Button title={editingId ? 'Save changes' : `Save ${resourceName}`} busy={busy} onPress={() => { save(); }} />
            <Button quiet title="Cancel" disabled={busy} onPress={() => { setForm({}); setEditingId(''); }} />
          </View>
        </View>
      ) : null}
      <Message text={message} />
      <Button quiet title="Refresh bus records" busy={loading} onPress={() => { refresh(); }} />
    </View>
  );
}

export function BusOperationsScreen() {
  const { profile } = useWorkspace();
  const { ui } = useKit();
  const [counts, setCounts] = useState<BusInventoryCounts>({ services: 0, routes: 0, vehicles: 0, trips: 0 });
  if (!profile) return null;
  return (
    <Page>
      <Heading
        eyebrow="BUS / TRANSPORT OPERATOR"
        title={textValue(profile.common.business_name) || 'Transport operations'}
        subtitle="Manage configured services, routes, vehicles and schedules. No live location or seat availability is shown."
      />
      <View style={ui.card}>
        <Text style={ui.heading}>Operator setup</Text>
        <Text style={ui.body}>Verification: {title(profile.verification_status)}</Text>
        <Text style={ui.body}>Services {counts.services} · Routes {counts.routes} · Vehicles {counts.vehicles} · Trips {counts.trips}</Text>
      </View>
      <BusOperationsPanel onInventoryChange={setCounts} />
    </Page>
  );
}
