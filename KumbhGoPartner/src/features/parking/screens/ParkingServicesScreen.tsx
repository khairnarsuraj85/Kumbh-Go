import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Text, View} from 'react-native';
import {useWorkspace} from '../../../app/providers/PartnerWorkspaceProvider';
import {getCurrentLocation} from '../../../services/location/location-service';
import {capturePartnerFailure} from '../../../core/monitoring';
import {useLanguage} from '../../../core/i18n/LanguageProvider';
import {Button, Choice, Field, Heading, Message, Page, useKit} from '../../../shared/components/Kit';
import {PartnerOptionPicker} from '../../partner/components/PartnerOptionPicker';
import {PartnerPhotoGallery, normalizeGallery} from '../../media/components/PartnerPhotoGallery';
import type {GalleryPhoto} from '../../media/types/media';
import {
  getParkingListing,
  saveParkingAvailability,
  saveParkingListing,
} from '../api/parking-api';
import type {
  ParkingListing,
  ParkingListingInput,
  ParkingRate,
  ParkingRateModel,
  ParkingStatus,
  ParkingVehicleCategory,
} from '../types/parking';

const DAYS = [
  ['0', 'Monday'],
  ['1', 'Tuesday'],
  ['2', 'Wednesday'],
  ['3', 'Thursday'],
  ['4', 'Friday'],
  ['5', 'Saturday'],
  ['6', 'Sunday'],
] as const;

type HoursForm = Record<string, {open: string; close: string}>;

function readText(value: unknown) {
  return value === undefined || value === null ? '' : String(value);
}
function readProfilePhotos(value: unknown): GalleryPhoto[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry, position) => {
    if (typeof entry !== 'string' || !entry.includes('::')) return [];
    const [category, url] = entry.split('::', 2);
    return url ? [{category, url, position}] : [];
  });
}

function readHours(value: ParkingListing['opening_hours']): HoursForm {
  const result: HoursForm = {};
  DAYS.forEach(([day]) => {
    const slot = value?.[day]?.[0];
    result[day] = {open: slot?.[0] ?? '', close: slot?.[1] ?? ''};
  });
  return result;
}

function toHours(value: HoursForm) {
  return Object.fromEntries(
    DAYS.map(([day]) => {
      const row = value[day] ?? {open: '', close: ''};
      return [day, row.open.trim() && row.close.trim() ? [[row.open.trim(), row.close.trim()]] : []];
    }),
  );
}
function legacyCapacities(listing?: ParkingListing | null) {
  if (listing?.vehicle_capacities && Object.keys(listing.vehicle_capacities).length)
    return listing.vehicle_capacities;
  return {
    car: listing?.car_capacity ?? 0,
    two_wheeler: listing?.bike_capacity ?? 0,
  };
}

function positiveInteger(value: string) {
  return /^\d+$/.test(value.trim()) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

export function ParkingServicesScreen() {
  const {ui, palette} = useKit();
  const {t} = useLanguage();
  const {profile, catalog, developmentPreview} = useWorkspace();
  const role = catalog?.roles.find(item => item.type === 'PARKING');
  const settings = role?.settings;
  const businessId = profile?.business_id;
  const previewOnly = developmentPreview || !businessId;
  const categories = useMemo(
    () => (settings?.vehicle_categories ?? []) as ParkingVehicleCategory[],
    [settings?.vehicle_categories],
  );
  const [listing, setListing] = useState<ParkingListing | null>(null);
  const [photos, setPhotos] = useState<GalleryPhoto[]>(() => readProfilePhotos(profile?.details.facility_photos));
  const [facility, setFacility] = useState({
    name: readText(profile?.common.business_name),
    facility_type: readText(profile?.details.facility_type),
    description: readText(profile?.details.description),
    address: readText(profile?.common.address),
    area: readText(profile?.common.area),
    city: readText(profile?.common.city),
    pincode: readText(profile?.common.pincode),
    phone: readText(profile?.common.contact_number ?? profile?.common.phone),
    contact_person: readText(profile?.common.full_name),
    latitude: readText(profile?.common.latitude),
    longitude: readText(profile?.common.longitude),
  });
  const initialVehicles = Array.isArray(profile?.details.vehicle_types)
    ? profile.details.vehicle_types.filter((item): item is ParkingVehicleCategory =>
        typeof item === 'string' && categories.includes(item as ParkingVehicleCategory),
      )
    : [];
  const [vehicleTypes, setVehicleTypes] = useState<string[]>(initialVehicles);
  const [capacityText, setCapacityText] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    categories.forEach(category => {
      initial[category] = readText(profile?.details[`${category}_capacity`]);
    });
    return initial;
  });
  const [pricing, setPricing] = useState<Record<string, {model: string; amount: string; duration: string; description: string}>>(() =>
    Object.fromEntries(categories.map(category => [category, {
      model: readText(profile?.details[`${category}_rate_model`]),
      amount: readText(profile?.details[`${category}_rate_amount`]),
      duration: readText(profile?.details[`${category}_rate_duration`]),
      description: readText(profile?.details[`${category}_rate_description`]),
    }])),
  );
  const [hours, setHours] = useState<HoursForm>(() => readHours(null));
  const [availabilityText, setAvailabilityText] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<ParkingStatus>('unknown');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const mediaCategories = role?.media_categories ?? [];

  const load = useCallback(async () => {
    if (previewOnly || !businessId) {
      setLoaded(true);
      setMessage(t('Development preview: connect a verified partner account to publish facility changes.'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await getParkingListing(businessId);
      setListing(result.data);
      if (result.data) {
        const item = result.data;
        const availabilityUpdated = item.availability_at
          ? new Date(item.availability_at).getTime()
          : 0;
        const hasFreshAvailability = availabilityUpdated > 0 &&
          Date.now() - availabilityUpdated >= 0 &&
          Date.now() - availabilityUpdated <= 15 * 60 * 1000;
        setFacility({
          name: item.name,
          facility_type: item.facility_type ?? '',
          description: item.description ?? '',
          address: item.address,
          area: item.area ?? '',
          city: item.city ?? '',
          pincode: item.pincode ?? '',
          phone: item.phone ?? '',
          contact_person: item.contact_person ?? '',
          latitude: String(item.latitude),
          longitude: String(item.longitude),
        });
        const capacities = legacyCapacities(item);
        setVehicleTypes(Object.entries(capacities).filter(([, total]) => Number(total) > 0).map(([key]) => key));
        setCapacityText(Object.fromEntries(Object.entries(capacities).map(([key, total]) => [key, String(total ?? '')])));
        setPricing(Object.fromEntries(Object.entries(item.pricing ?? {}).map(([key, rate]) => [key, {
          model: rate?.model ?? '',
          amount: rate?.amount === undefined ? '' : String(rate.amount),
          duration: rate?.duration_minutes === undefined ? '' : String(rate.duration_minutes),
          description: rate?.description ?? '',
        }])));
        setHours(readHours(item.opening_hours));
        const liveValues = item.available_by_vehicle && Object.keys(item.available_by_vehicle).length
          ? item.available_by_vehicle
          : {car: item.available_car_spaces, two_wheeler: item.available_bike_spaces};
        setAvailabilityText(hasFreshAvailability
          ? Object.fromEntries(Object.entries(liveValues).filter(([, count]) => count !== null && count !== undefined).map(([key, count]) => [key, String(count)]))
          : {});
        setStatus(hasFreshAvailability ? item.status ?? 'unknown' : 'unknown');
        setPhotos(item.photos?.length ? normalizeGallery(item.photos) : readProfilePhotos(profile?.details.facility_photos));
      } else {
        setPhotos(readProfilePhotos(profile?.details.facility_photos));
      }
      setLoaded(true);
    } catch (error) {
      capturePartnerFailure('parking', 'load_facility', error);
      setMessage(error instanceof Error ? error.message : t('Could not load the parking facility.'));
    } finally {
      setBusy(false);
    }
  }, [businessId, previewOnly, profile?.details.facility_photos, t]);

  useEffect(() => {
    load();
  }, [load]);

  function makeInput(nextPhotos = photos): ParkingListingInput {
    const latitude = Number(facility.latitude);
    const longitude = Number(facility.longitude);
    const capacities: Partial<Record<ParkingVehicleCategory, number>> = {};
    vehicleTypes.forEach(category => {
      const value = capacityText[category] ?? '';
      if (positiveInteger(value)) capacities[category as ParkingVehicleCategory] = Number(value);
    });
    const rates: Partial<Record<ParkingVehicleCategory, ParkingRate>> = {};
    vehicleTypes.forEach(category => {
      const row = pricing[category];
      if (!row?.model || row.amount.trim() === '') return;
      const rate: ParkingRate = {
        model: row.model as ParkingRateModel,
        amount: Number(row.amount),
      };
      if (row.model === 'fixed_duration' && row.duration.trim())
        rate.duration_minutes = Number(row.duration);
      if (row.model === 'other' && row.description.trim())
        rate.description = row.description.trim();
      rates[category as ParkingVehicleCategory] = rate;
    });
    return {
      name: facility.name.trim(),
      facility_type: facility.facility_type,
      description: facility.description.trim() || null,
      address: facility.address.trim(),
      area: facility.area.trim() || null,
      city: facility.city.trim() || null,
      pincode: facility.pincode.trim() || null,
      phone: facility.phone.trim() || null,
      contact_person: facility.contact_person.trim() || null,
      latitude,
      longitude,
      vehicle_capacities: capacities,
      pricing: rates,
      opening_hours: toHours(hours),
      photos: nextPhotos,
    };
  }

  function validateFacility(input: ParkingListingInput) {
    if (!input.name || !input.address || !facility.latitude.trim() || !facility.longitude.trim())
      throw new Error(t('Enter the facility name, address and map coordinates.'));
    if (!facility.facility_type)
      throw new Error(t('Choose a facility type.'));
    if (!Number.isFinite(input.latitude) || Math.abs(input.latitude) > 90 ||
      !Number.isFinite(input.longitude) || Math.abs(input.longitude) > 180)
      throw new Error(t('Enter valid latitude and longitude values.'));
    if (!vehicleTypes.length)
      throw new Error(t('Select at least one vehicle category.'));
    for (const category of vehicleTypes) {
      if (!positiveInteger(capacityText[category] ?? ''))
        throw new Error(t('Enter a positive whole capacity for every selected vehicle category.'));
      const row = pricing[category];
      if (row && (row.model || row.amount) && (
        !row.model ||
        !/^\d+$/.test(row.amount) ||
        !Number.isSafeInteger(Number(row.amount))
      )) throw new Error(t('Choose a pricing model and enter a whole rupee amount for each published rate.'));
      if (row?.model === 'fixed_duration' && (!/^\d+$/.test(row.duration) || Number(row.duration) < 1))
        throw new Error(t('Enter the fixed rate duration in minutes.'));
      if (row?.model === 'other' && !row.description.trim())
        throw new Error(t('Describe the custom rate unit.'));
    }
    for (const [, row] of Object.entries(hours)) {
      if (Boolean(row.open.trim()) !== Boolean(row.close.trim()))
        throw new Error(t('Enter both opening and closing time, or leave both blank for a closed day.'));
      if (row.open && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.open) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.close) || row.open >= row.close))
        throw new Error(t('Use valid 24-hour hours and make closing time later than opening time.'));
    }
  }

  async function run(operation: string, action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      capturePartnerFailure('parking', operation, error);
      setMessage(error instanceof Error ? error.message : t('Could not update parking details.'));
    } finally {
      setBusy(false);
    }
  }

  async function persistListing(nextPhotos = photos) {
    if (previewOnly || !businessId) {
      setMessage(t('Development preview only: changes are not published to the backend.'));
      return;
    }
    const input = makeInput(nextPhotos);
    validateFacility(input);
    const result = await saveParkingListing(businessId, input);
    setListing(result.data);
    setPhotos(nextPhotos);
    setMessage(t('Facility profile, capacity and published rates saved.'));
  }

  async function saveAvailability() {
    if (previewOnly || !businessId) {
      setMessage(t('Development preview only: availability is not published to the backend.'));
      return;
    }
    const input = makeInput();
    validateFacility(input);
    const available: Partial<Record<ParkingVehicleCategory, number>> = {};
    for (const category of vehicleTypes) {
      const raw = (availabilityText[category] ?? '').trim();
      if (!raw) continue;
      if (!/^\d+$/.test(raw) || Number(raw) > (input.vehicle_capacities?.[category as ParkingVehicleCategory] ?? 0))
        throw new Error(t('Available spaces must be whole numbers within the configured capacity.'));
      available[category as ParkingVehicleCategory] = Number(raw);
    }
    const result = await saveParkingAvailability(businessId, input, status, available);
    setListing(result.data);
    setMessage(t('Availability update saved. Live availability is time-limited.'));
  }

  if (!profile) return null;
  const freshAvailability = Boolean(
    listing?.availability_at &&
      Date.now() - new Date(listing.availability_at).getTime() >= 0 &&
      Date.now() - new Date(listing.availability_at).getTime() <= 15 * 60 * 1000,
  );
  const capacityCategories = categories.length ? categories : vehicleTypes;

  return (
    <Page>
      <Heading
        eyebrow="PARKING FACILITY"
        title="Facility profile and operations"
        subtitle={String(profile.common.business_name ?? '')}
      />
      {developmentPreview ? (
        <View style={[ui.card, {backgroundColor: palette.light}]}>
          <Text style={ui.heading}>{t('Development preview')}</Text>
          <Text style={ui.body}>{t('This preview uses no backend facility, capacity, availability or reservation data.')}</Text>
        </View>
      ) : null}
      <Message text={busy && !loaded ? t('Loading facility details…') : message} />
      {!loaded && !busy ? (
        <Button quiet title="Retry loading facility" onPress={() => load()} />
      ) : null}

      <View style={ui.card}>
        <Text style={ui.heading}>{t('Facility profile and location')}</Text>
        <Field label="Facility name" value={facility.name} onChangeText={value => setFacility(current => ({...current, name: value}))} />
        <PartnerOptionPicker title="Facility type" options={settings?.facility_types ?? []} value={facility.facility_type} onChange={value => setFacility(current => ({...current, facility_type: String(value)}))} />
        <Field label="Description" multiline numberOfLines={4} value={facility.description} onChangeText={value => setFacility(current => ({...current, description: value}))} />
        <Field label="Address" value={facility.address} onChangeText={value => setFacility(current => ({...current, address: value}))} />
        <Field label="Area" value={facility.area} onChangeText={value => setFacility(current => ({...current, area: value}))} />
        <Field label="City" value={facility.city} onChangeText={value => setFacility(current => ({...current, city: value}))} />
        <Field label="PIN code" keyboardType="number-pad" value={facility.pincode} onChangeText={value => setFacility(current => ({...current, pincode: value}))} />
        <Field label="Contact number" keyboardType="phone-pad" value={facility.phone} onChangeText={value => setFacility(current => ({...current, phone: value}))} />
        <Field label="Contact person" value={facility.contact_person} onChangeText={value => setFacility(current => ({...current, contact_person: value}))} />
        <Field label="Latitude" keyboardType="numbers-and-punctuation" value={facility.latitude} onChangeText={value => setFacility(current => ({...current, latitude: value}))} />
        <Field label="Longitude" keyboardType="numbers-and-punctuation" value={facility.longitude} onChangeText={value => setFacility(current => ({...current, longitude: value}))} />
        <Button quiet title="Use current location" busy={busy} onPress={() => run('use_current_location', async () => {
          const result = await getCurrentLocation();
          if (!result.coordinates) throw new Error(result.message || t('Location unavailable.'));
          setFacility(current => ({...current, latitude: String(result.coordinates!.latitude), longitude: String(result.coordinates!.longitude)}));
        })} />
      </View>

      <View style={ui.card}>
        <Text style={ui.heading}>{t('Accepted vehicle categories')}</Text>
        <Text style={ui.body}>{t('Select only the types this facility accepts. Capacity is configured separately for each selected type.')}</Text>
        <PartnerOptionPicker title="Vehicle categories" options={capacityCategories} value={vehicleTypes} multiple onChange={value => setVehicleTypes(value as string[])} />
        {vehicleTypes.map(category => (
          <Field key={category} label={`${category.replace(/_/g, ' ')} total spaces`} keyboardType="number-pad" value={capacityText[category] ?? ''} onChangeText={value => setCapacityText(current => ({...current, [category]: value}))} />
        ))}
        <Text style={ui.caption}>{t('These are configured totals. They do not indicate live occupancy.')}</Text>
      </View>

      <View style={ui.card}>
        <Text style={ui.heading}>{t('Published parking rates')}</Text>
        <Text style={ui.body}>{t('These are published rates, not a final customer charge. The backend must calculate any transaction amount.')}</Text>
        {vehicleTypes.map(category => {
          const row = pricing[category] ?? {model: '', amount: '', duration: '', description: ''};
          return (
            <View key={category} style={ui.cardInset}>
              <Text style={ui.heading}>{t(category.replace(/_/g, ' '))}</Text>
              <PartnerOptionPicker title="Pricing model" options={settings?.pricing_models ?? []} value={row.model} onChange={value => setPricing(current => ({...current, [category]: {...row, model: String(value)}}))} />
              <Field label="Rate in rupees (₹)" keyboardType="number-pad" value={row.amount} onChangeText={value => setPricing(current => ({...current, [category]: {...row, amount: value}}))} />
              {row.model === 'fixed_duration' ? <Field label="Duration in minutes" keyboardType="number-pad" value={row.duration} onChangeText={value => setPricing(current => ({...current, [category]: {...row, duration: value}}))} /> : null}
              {row.model === 'other' ? <Field label="Describe this rate (for example, per entry)" value={row.description} onChangeText={value => setPricing(current => ({...current, [category]: {...row, description: value}}))} /> : null}
            </View>
          );
        })}
        {!vehicleTypes.length ? <Text style={ui.caption}>{t('Select at least one vehicle category before publishing rates.')}</Text> : null}
      </View>

      <View style={ui.card}>
        <Text style={ui.heading}>{t('Operating hours')}</Text>
        <Text style={ui.caption}>{t('Leave both times blank on a closed day. Use 24-hour HH:MM format.')}</Text>
        {DAYS.map(([day, label]) => (
          <View key={day}>
            <Text style={ui.body}>{t(label)}</Text>
            <View style={ui.row}>
              <View style={ui.grow}><Field label="Opens" placeholder="08:00" value={hours[day]?.open ?? ''} onChangeText={value => setHours(current => ({...current, [day]: {...(current[day] ?? {open: '', close: ''}), open: value}}))} /></View>
              <View style={ui.grow}><Field label="Closes" placeholder="20:00" value={hours[day]?.close ?? ''} onChangeText={value => setHours(current => ({...current, [day]: {...(current[day] ?? {open: '', close: ''}), close: value}}))} /></View>
            </View>
          </View>
        ))}
      </View>

      <Button title={listing ? 'Save facility details' : 'Create facility listing'} busy={busy} onPress={() => run('save_facility', () => persistListing())} />

      {listing ? (
        <PartnerPhotoGallery
          title="Facility photos"
          scope="parking"
          categories={mediaCategories}
          photos={photos}
          busy={busy}
          onChange={next => run('update_photos', () => persistListing(next))}
        />
      ) : null}

      <View style={ui.card}>
        <Text style={ui.heading}>{t('Operating status and live availability')}</Text>
        <Text style={ui.body}>{freshAvailability
          ? t('Values below were reported within the last 15 minutes.')
          : t('Live availability is unavailable or older than 15 minutes. Configured capacity remains available above.')}</Text>
        <View style={ui.wrap}>
          {(['open', 'closed', 'unavailable', 'unknown'] as ParkingStatus[]).map(value => (
            <Choice key={value} label={value.replace(/_/g, ' ')} selected={status === value} onPress={() => setStatus(value)} />
          ))}
        </View>
        {vehicleTypes.map(category => (
          <Field
            key={category}
            label={`${category.replace(/_/g, ' ')} currently available`}
            keyboardType="number-pad"
            value={availabilityText[category] ?? ''}
            onChangeText={value => setAvailabilityText(current => ({...current, [category]: value}))}
          />
        ))}
        <Text style={ui.caption}>{t('Occupied, reserved and unavailable counts are not supplied by the current backend.')}</Text>
        <Button title="Save availability update" busy={busy} onPress={() => run('save_availability', saveAvailability)} />
      </View>

      {listing ? (
        <View style={ui.card}>
          <Text style={ui.heading}>{t('Latest saved availability')}</Text>
          <Text style={ui.body}>{freshAvailability ? t('Updated') + ': ' + new Date(listing.availability_at!).toLocaleString() : t('No current live availability data.')}</Text>
          {freshAvailability ? Object.entries(listing.available_by_vehicle ?? {}).map(([category, count]) => (
            <Text key={category} style={ui.body}>{t(category.replace(/_/g, ' '))}: {count}</Text>
          )) : null}
        </View>
      ) : null}
      <Message text={message} />
      <Button quiet title="Refresh facility" busy={busy} onPress={() => load()} />
    </Page>
  );
}
