import React, {useCallback, useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import {useWorkspace} from '../../../app/providers/PartnerWorkspaceProvider';
import {getCurrentLocation} from '../../../services/location/location-service';
import {capturePartnerFailure} from '../../../core/monitoring';
import {useLanguage} from '../../../core/i18n/LanguageProvider';
import {Button, Field, Heading, Message, Page, useKit} from '../../../shared/components/Kit';
import {PartnerOptionPicker} from '../../partner/components/PartnerOptionPicker';
import {PartnerPhotoGallery, normalizeGallery} from '../../media/components/PartnerPhotoGallery';
import {GalleryPhoto} from '../../media/types/media';
import {HotelListing, HotelRoom} from '../types/hotel';
import {
  addHotelRoom,
  getHotelListing,
  listHotelRooms,
  saveHotelListing,
  setHotelRoomAvailability,
  updateHotelRoom,
} from '../api/hotel-api';

type PropertyForm = {
  name: string;
  description: string;
  hotel_type: string;
  address: string;
  area: string;
  city: string;
  pincode: string;
  phone: string;
  check_in: string;
  check_out: string;
  latitude: string;
  longitude: string;
  amenities: string[];
};
type RoomForm = {
  name: string;
  description: string;
  capacity: string;
  beds: string;
  bed_type: string;
  quantity: string;
  price: string;
  amenities: string[];
};

function text(value: unknown) {
  return value === undefined || value === null ? '' : String(value);
}

function nullable(value: string) {
  return value.trim() || null;
}

export function HotelServicesScreen() {
  const {ui} = useKit();
  const {t} = useLanguage();
  const {profile, catalog, developmentPreview} = useWorkspace();
  const role = catalog?.roles.find(item => item.type === 'HOTEL');
  const settings = role?.settings;
  const [listing, setListing] = useState<HotelListing | null>(null);
  const [rooms, setRooms] = useState<HotelRoom[]>([]);
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState('');
  const [availability, setAvailability] = useState<Record<string, {date: string; count: string}>>({});
  const [property, setProperty] = useState<PropertyForm>(() => ({
    name: text(profile?.common.business_name),
    description: text(profile?.details.description),
    hotel_type: text(profile?.details.property_type) || 'hotel',
    address: text(profile?.common.address),
    area: text(profile?.common.area),
    city: text(profile?.common.city),
    pincode: text(profile?.common.pincode),
    phone: text(profile?.common.contact_number ?? profile?.common.phone),
    check_in: text(profile?.details.check_in),
    check_out: text(profile?.details.check_out),
    latitude: text(profile?.common.latitude),
    longitude: text(profile?.common.longitude),
    amenities: Array.isArray(profile?.details.amenities)
      ? profile.details.amenities
      : [],
  }));
  const [room, setRoom] = useState<RoomForm>({
    name: '',
    description: '',
    capacity: '',
    beds: '',
    bed_type: '',
    quantity: '',
    price: '',
    amenities: [],
  });
  const businessId = profile?.business_id;
  const previewOnly = developmentPreview || !businessId;
  const photoCategories = role?.media_categories ?? [];

  const makeListingInput = useCallback(
    (images: GalleryPhoto[]) => ({
      name: property.name.trim(),
      description: nullable(property.description),
      hotel_type: property.hotel_type || 'hotel',
      address: property.address.trim(),
      area: nullable(property.area),
      city: nullable(property.city),
      pincode: nullable(property.pincode),
      phone: nullable(property.phone),
      check_in: nullable(property.check_in),
      check_out: nullable(property.check_out),
      amenities: property.amenities,
      latitude: Number(property.latitude),
      longitude: Number(property.longitude),
      images,
    }),
    [property],
  );

  const load = useCallback(async () => {
    if (previewOnly || !businessId) {
      setMessage(t('Connect a registered hotel profile to manage live property data.'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await getHotelListing(businessId);
      setListing(result.data);
      if (!result.data) {
        setRooms([]);
        setPhotos([]);
        setLoaded(true);
        return;
      }
      const roomResult = await listHotelRooms(businessId);
      setRooms(roomResult.data);
      setLoaded(true);
      setPhotos(normalizeGallery(result.data.images));
      setProperty(current => ({
        ...current,
        name: result.data!.name,
        description: text(result.data!.description),
        hotel_type: result.data!.hotel_type || current.hotel_type,
        address: result.data!.address,
        area: text(result.data!.area),
        city: text(result.data!.city),
        pincode: text(result.data!.pincode),
        phone: text(result.data!.phone),
        check_in: text(result.data!.check_in),
        check_out: text(result.data!.check_out),
        latitude: text(result.data!.latitude),
        longitude: text(result.data!.longitude),
        amenities: result.data!.amenities ?? [],
      }));
    } catch (error) {
      capturePartnerFailure('hotel', 'load_property', error);
      setMessage(error instanceof Error ? error.message : t('Could not load property details.'));
    } finally {
      setBusy(false);
    }
  }, [businessId, previewOnly, t]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(operation: string, action: () => Promise<void>) {
    if (previewOnly || !businessId) {
      setMessage(t('Live property updates require a connected partner business.'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      capturePartnerFailure('hotel', operation, error);
      setMessage(error instanceof Error ? error.message : t('Could not update hotel information.'));
    } finally {
      setBusy(false);
    }
  }

  async function updateGallery(operation: string, action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      capturePartnerFailure('hotel', operation, error);
      setMessage(error instanceof Error ? error.message : t('Could not update hotel photos.'));
      throw error;
    } finally {
      setBusy(false);
    }
  }

  async function persistListing(images = photos) {
    if (!businessId) throw new Error(t('A registered partner business is required.'));
    const data = makeListingInput(images);
    if (!data.name || !data.address || !property.latitude.trim() || !property.longitude.trim() ||
      !Number.isFinite(data.latitude) || Math.abs(data.latitude) > 90 ||
      !Number.isFinite(data.longitude) || Math.abs(data.longitude) > 180)
      throw new Error(t('Enter the property name, address and valid map coordinates.'));
    const result = await saveHotelListing(businessId, data);
    setListing(result.data);
    setPhotos(images);
    setMessage(t('Property details saved.'));
  }

  async function createRoom() {
    if (!businessId || !listing) throw new Error(t('Save the property profile before adding rooms.'));
    const capacity = Number(room.capacity);
    const beds = Number(room.beds);
    const quantity = Number(room.quantity);
    const price = Number(room.price);
    if (!room.name.trim() || !Number.isInteger(capacity) || capacity < 1 ||
      !Number.isInteger(quantity) || quantity < 1 || !Number.isFinite(price) || price < 0 ||
      (room.beds && (!Number.isInteger(beds) || beds < 1))) {
      throw new Error(t('Enter a room name, guest capacity, room count and a valid price.'));
    }
    const result = await addHotelRoom(businessId, {
      name: room.name.trim(),
      description: nullable(room.description),
      capacity,
      beds: room.beds ? beds : null,
      bed_type: nullable(room.bed_type),
      amenities: room.amenities,
      images: [],
      quantity,
      price,
      is_active: true,
    });
    setRooms(current => [...current, result.data]);
    setRoom({name: '', description: '', capacity: '', beds: '', bed_type: '', quantity: '', price: '', amenities: []});
    setMessage(t('Room type saved.'));
  }

  async function saveRoomPhotos(current: HotelRoom, images: GalleryPhoto[]) {
    if (!businessId) throw new Error(t('A registered partner business is required.'));
    const result = await updateHotelRoom(businessId, current.id, {images});
    setRooms(existing => existing.map(item => item.id === current.id ? result.data : item));
  }

  if (!profile) return null;
  if (previewOnly) {
    return (
      <Page>
        <Heading eyebrow="HOTEL / STAY" title="Property and rooms" subtitle={String(profile.common.business_name ?? '')} />
        <View style={ui.card}>
          <Text style={ui.heading}>{t('Development preview')}</Text>
          <Text style={ui.body}>{t('This preview has no connected hotel record. Live property, room, availability and photo data will appear after you sign in to the backend.')}</Text>
        </View>
        <Message text={message} />
      </Page>
    );
  }
  const propertyAmenities = settings?.amenities ?? [];
  const roomTypes = settings?.room_types ?? [];
  const bedTypes = settings?.bed_types ?? [];

  return (
    <Page>
      <Heading eyebrow="HOTEL / STAY" title="Property and rooms" subtitle={String(profile.common.business_name ?? '')} />
      {previewOnly ? (
        <View style={ui.card}>
          <Text style={ui.heading}>{t('Preview workspace')}</Text>
          <Text style={ui.body}>{t('Property, inventory and photos are shown from the connected backend after verification.')}</Text>
        </View>
      ) : null}
      <Message text={busy && !loaded ? t('Loading property and rooms...') : message} />
      <View style={ui.card}>
        <Text style={ui.heading}>{t('Property details')}</Text>
        <Field label="Property name" value={property.name} onChangeText={value => setProperty(current => ({...current, name: value}))} />
        <Field label="Description" multiline numberOfLines={4} value={property.description} onChangeText={value => setProperty(current => ({...current, description: value}))} />
        <PartnerOptionPicker
          title="Property type"
          options={settings?.property_types ?? []}
          value={property.hotel_type}
          onChange={value => setProperty(current => ({...current, hotel_type: String(value)}))}
        />
        <Field label="Address" value={property.address} onChangeText={value => setProperty(current => ({...current, address: value}))} />
        <Field label="Area" value={property.area} onChangeText={value => setProperty(current => ({...current, area: value}))} />
        <Field label="City" value={property.city} onChangeText={value => setProperty(current => ({...current, city: value}))} />
        <Field label="PIN code" keyboardType="number-pad" value={property.pincode} onChangeText={value => setProperty(current => ({...current, pincode: value}))} />
        <Field label="Business phone" keyboardType="phone-pad" value={property.phone} onChangeText={value => setProperty(current => ({...current, phone: value}))} />
        <Field label="Check-in time" placeholder="HH:MM" value={property.check_in} onChangeText={value => setProperty(current => ({...current, check_in: value}))} />
        <Field label="Check-out time" placeholder="HH:MM" value={property.check_out} onChangeText={value => setProperty(current => ({...current, check_out: value}))} />
        <Field label="Latitude" keyboardType="numbers-and-punctuation" value={property.latitude} onChangeText={value => setProperty(current => ({...current, latitude: value}))} />
        <Field label="Longitude" keyboardType="numbers-and-punctuation" value={property.longitude} onChangeText={value => setProperty(current => ({...current, longitude: value}))} />
        <Button
          quiet
          title="Use current location"
          busy={busy}
          onPress={() => run('get_current_location', async () => {
            const result = await getCurrentLocation();
            if (!result.coordinates) throw new Error(result.message || t('Location unavailable.'));
            setProperty(current => ({
              ...current,
              latitude: String(result.coordinates!.latitude),
              longitude: String(result.coordinates!.longitude),
            }));
          })}
        />
        <PartnerOptionPicker
          title="Property amenities"
          options={propertyAmenities}
          value={property.amenities}
          multiple
          onChange={value => setProperty(current => ({...current, amenities: value as string[]}))}
        />
        <Button title={listing ? 'Save property' : 'Publish property'} busy={busy} onPress={() => run('save_property', () => persistListing())} />
      </View>
      {listing ? (
        <PartnerPhotoGallery
          title="Property photos"
          scope="hotel"
          categories={photoCategories}
          photos={photos}
          busy={busy}
          onChange={next => updateGallery('update_property_photos', () => persistListing(next))}
        />
      ) : null}
      {listing ? (
        <View style={ui.card}>
          <Text style={ui.heading}>{t('Add a room type')}</Text>
          <Text style={ui.body}>{t('Set the guest capacity and price for each room type. Values are saved to your property listing.')}</Text>
          <PartnerOptionPicker
            title="Room type"
            options={roomTypes}
            value={room.name && roomTypes.includes(room.name) ? room.name : ''}
            onChange={value => setRoom(current => ({...current, name: String(value)}))}
          />
          <Field label="Room name (including custom room type)" value={room.name} onChangeText={value => setRoom(current => ({...current, name: value}))} />
          <Field label="Room description" multiline numberOfLines={3} value={room.description} onChangeText={value => setRoom(current => ({...current, description: value}))} />
          <Field label="Maximum guests" keyboardType="number-pad" value={room.capacity} onChangeText={value => setRoom(current => ({...current, capacity: value}))} />
          <Field label="Beds" keyboardType="number-pad" value={room.beds} onChangeText={value => setRoom(current => ({...current, beds: value}))} />
          <PartnerOptionPicker title="Bed type" options={bedTypes} value={room.bed_type} onChange={value => setRoom(current => ({...current, bed_type: String(value)}))} />
          <Field label="Number of rooms" keyboardType="number-pad" value={room.quantity} onChangeText={value => setRoom(current => ({...current, quantity: value}))} />
          <Field label="Price per night (₹)" keyboardType="number-pad" value={room.price} onChangeText={value => setRoom(current => ({...current, price: value}))} />
          <PartnerOptionPicker title="Room amenities" options={propertyAmenities} value={room.amenities} multiple onChange={value => setRoom(current => ({...current, amenities: value as string[]}))} />
          <Button title="Add room type" busy={busy} onPress={() => run('add_room', createRoom)} />
        </View>
      ) : null}
      {rooms.map(item => (
        <View key={item.id} style={ui.card}>
          <Text style={ui.heading}>{item.name}</Text>
          <Text style={ui.body}>{item.capacity} {t('guests')} · {item.quantity} {t('rooms')} · ₹{item.price}</Text>
          <Text style={ui.body}>{item.is_active ? t('Available for booking') : t('Hidden from booking')}</Text>
          <Button
            quiet
            title={item.is_active ? 'Hide room type' : 'Publish room type'}
            busy={busy}
            onPress={() => run('update_room', async () => {
              const result = await updateHotelRoom(businessId!, item.id, {is_active: !item.is_active});
              setRooms(current => current.map(roomItem => roomItem.id === item.id ? result.data : roomItem));
            })}
          />
          <PartnerPhotoGallery
            title="Room photos"
            scope="hotel"
            categories={photoCategories}
            photos={normalizeGallery(item.images)}
            busy={busy}
            onChange={next => updateGallery('update_room_photos', () => saveRoomPhotos(item, next))}
          />
          <Field
            label="Availability date (YYYY-MM-DD)"
            value={availability[item.id]?.date ?? ''}
            onChangeText={value => setAvailability(current => ({...current, [item.id]: {...(current[item.id] ?? {count: ''}), date: value}}))}
          />
          <Field
            label="Available rooms for date"
            keyboardType="number-pad"
            value={availability[item.id]?.count ?? ''}
            onChangeText={value => setAvailability(current => ({...current, [item.id]: {...(current[item.id] ?? {date: ''}), count: value}}))}
          />
          <Button
            quiet
            title="Save room availability"
            busy={busy}
            onPress={() => run('set_room_availability', async () => {
              const current = availability[item.id];
              if (!current?.date || !Number.isInteger(Number(current.count)) || Number(current.count) < 0 || Number(current.count) > item.quantity)
                throw new Error(t('Enter a date and an available count within this room quantity.'));
              await setHotelRoomAvailability(businessId!, item.id, current.date, Number(current.count));
              setMessage(t('Room availability saved.'));
            })}
          />
        </View>
      ))}
      {listing && loaded && rooms.length === 0 ? (
        <View style={ui.card}>
          <Text style={ui.heading}>{t('No rooms yet')}</Text>
          <Text style={ui.body}>{t('Add your first room to start managing your property.')}</Text>
        </View>
      ) : null}
      <Button quiet title="Refresh property" busy={busy} onPress={() => load()} />
    </Page>
  );
}
