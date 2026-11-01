import React, {useCallback, useEffect, useState} from 'react';
import {Image, Text, View} from 'react-native';
import {launchImageLibrary} from 'react-native-image-picker';
import {useWorkspace} from '../../../app/providers/PartnerWorkspaceProvider';
import {capturePartnerFailure} from '../../../core/monitoring';
import {API_BASE_URL} from '../../../core/config/env';
import {useLanguage} from '../../../core/i18n/LanguageProvider';
import {Button, Choice, Field, Heading, Message, Page, useKit} from '../../../shared/components/Kit';
import {PartnerOptionPicker} from '../../partner/components/PartnerOptionPicker';
import {PartnerPhotoGallery, normalizeGallery} from '../../media/components/PartnerPhotoGallery';
import {uploadPartnerPhoto} from '../../media/api/media-api';
import {getCurrentLocation} from '../../../services/location/location-service';
import {GalleryPhoto} from '../../media/types/media';
import {
  MenuCategory,
  MenuItem,
  OpeningSlot,
  RestaurantListing,
  WeeklyHours,
} from '../types/restaurant';
import {
  addMenuCategory,
  addMenuItem,
  deleteMenuCategory,
  deleteMenuItem,
  getRestaurantListing,
  listMenuCategories,
  listMenuItems,
  saveRestaurantListing,
  updateMenuCategory,
  updateMenuItem,
} from '../api/restaurant-api';

const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const EMPTY_HOURS: WeeklyHours = Object.fromEntries(
  WEEKDAYS.map((_, index) => [String(index), []]),
);
type RestaurantForm = {
  name: string;
  description: string;
  address: string;
  area: string;
  city: string;
  pincode: string;
  phone: string;
  latitude: string;
  longitude: string;
  cuisines: string[];
  capacity: string;
  foodType: string;
  isOpen: boolean;
  hours: WeeklyHours;
};
type MenuForm = {
  category_id: string;
  name: string;
  description: string;
  price: string;
  food_type: string;
  image: string | null;
  is_available: boolean;
};

function text(value: unknown) {
  return value === undefined || value === null ? '' : String(value);
}

function cuisinesFrom(value: unknown) {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  if (typeof value === 'string' && value.trim()) return value.split(',').map(item => item.trim()).filter(Boolean);
  return [];
}

function normalizeHours(hours: WeeklyHours | null | undefined): WeeklyHours {
  const normalized = {...EMPTY_HOURS};
  if (!hours || typeof hours !== 'object') return normalized;
  for (const day of Object.keys(normalized)) {
    const slots = hours[day];
    if (Array.isArray(slots)) {
      normalized[day] = slots
        .filter(slot => Array.isArray(slot) && slot.length === 2)
        .map(slot => [String(slot[0]), String(slot[1])] as OpeningSlot);
    }
  }
  return normalized;
}

export function RestaurantServicesScreen() {
  const {ui} = useKit();
  const {t} = useLanguage();
  const {profile, catalog, developmentPreview} = useWorkspace();
  const role = catalog?.roles.find(item => item.type === 'RESTAURANT');
  const businessId = profile?.business_id;
  const previewOnly = developmentPreview || !businessId;
  const [listing, setListing] = useState<RestaurantListing | null>(null);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [form, setForm] = useState<RestaurantForm>(() => ({
    name: text(profile?.common.business_name),
    description: text(profile?.details.description),
    address: text(profile?.common.address),
    area: text(profile?.common.area),
    city: text(profile?.common.city),
    pincode: text(profile?.common.pincode),
    phone: text(profile?.common.contact_number ?? profile?.common.phone),
    latitude: text(profile?.common.latitude),
    longitude: text(profile?.common.longitude),
    cuisines: cuisinesFrom(profile?.details.cuisine),
    capacity: text(profile?.details.seating_capacity),
    foodType: '',
    isOpen: true,
    hours: EMPTY_HOURS,
  }));
  const [menu, setMenu] = useState<MenuForm>({
    category_id: '',
    name: '',
    description: '',
    price: '',
    food_type: 'OTHER',
    image: null,
    is_available: true,
  });

  const makeListingInput = useCallback((images: GalleryPhoto[]) => ({
    name: form.name.trim(),
    description: form.description.trim() || null,
    category: 'restaurant',
    cuisines: form.cuisines,
    food_type: form.foodType,
    pure_veg: ['vegetarian', 'vegan'].includes(form.foodType),
    address: form.address.trim(),
    area: form.area.trim() || null,
    city: form.city.trim() || null,
    pincode: form.pincode.trim() || null,
    latitude: Number(form.latitude),
    longitude: Number(form.longitude),
    phone: form.phone.trim() || null,
    opening_hours: form.hours,
    seating_capacity: form.capacity ? Number(form.capacity) : null,
    images,
    is_open: form.isOpen,
    is_active: listing?.is_active ?? true,
  }), [form, listing?.is_active]);

  const load = useCallback(async () => {
    if (previewOnly || !businessId) {
      setMessage(t('Connect a registered restaurant profile to manage live business data.'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const listingResult = await getRestaurantListing(businessId);
      const [categoryResult, menuResult] = listingResult.data
        ? await Promise.all([
            listMenuCategories(businessId),
            listMenuItems(businessId),
          ])
        : [{data: [] as MenuCategory[]}, {data: [] as MenuItem[]}];
      const saved = listingResult.data;
      setListing(saved);
      setCategories(categoryResult.data);
      setItems(menuResult.data);
      setLoaded(true);
      if (!saved) return;
      setPhotos(normalizeGallery(saved.images));
      setForm(current => ({
        ...current,
        name: saved.name,
        description: text(saved.description),
        address: saved.address,
        area: text(saved.area),
        city: text(saved.city),
        pincode: text(saved.pincode),
        phone: text(saved.phone),
        latitude: text(saved.latitude),
        longitude: text(saved.longitude),
        cuisines: cuisinesFrom(saved.cuisines),
        capacity: text(saved.seating_capacity),
        foodType: saved.food_type || current.foodType,
        isOpen: saved.is_open,
        hours: normalizeHours(saved.opening_hours),
      }));
    } catch (error) {
      capturePartnerFailure('restaurant', 'load_management', error);
      setMessage(error instanceof Error ? error.message : t('Could not load restaurant details.'));
    } finally {
      setBusy(false);
    }
  }, [businessId, previewOnly, t]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(operation: string, action: () => Promise<void>) {
    if (previewOnly || !businessId) {
      setMessage(t('Live restaurant updates require a connected partner business.'));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      capturePartnerFailure('restaurant', operation, error);
      setMessage(error instanceof Error ? error.message : t('Could not update restaurant information.'));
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
      capturePartnerFailure('restaurant', operation, error);
      setMessage(error instanceof Error ? error.message : t('Could not update restaurant photos.'));
      throw error;
    } finally {
      setBusy(false);
    }
  }

  async function persistListing(images = photos) {
    if (!businessId) throw new Error(t('A registered partner business is required.'));
    const data = makeListingInput(images);
    if (!data.name || !data.address || !form.latitude.trim() || !form.longitude.trim() ||
      !Number.isFinite(data.latitude) || Math.abs(data.latitude) > 90 ||
      !Number.isFinite(data.longitude) || Math.abs(data.longitude) > 180)
      throw new Error(t('Enter the restaurant name, address and valid map coordinates.'));
    if (!data.food_type) throw new Error(t('Choose the restaurant food type.'));
    if (data.seating_capacity !== null && (!Number.isInteger(data.seating_capacity) || data.seating_capacity < 0))
      throw new Error(t('Enter a valid seating capacity.'));
    const result = await saveRestaurantListing(businessId, data);
    setListing(result.data);
    setPhotos(images);
    setMessage(t('Restaurant profile saved.'));
  }

  async function createCategory() {
    if (!businessId || !categoryName.trim()) throw new Error(t('Enter a menu category name.'));
    const result = await addMenuCategory(businessId, categoryName.trim(), categories.length);
    setCategories(current => [...current, result.data].sort((a, b) => a.position - b.position));
    setCategoryName('');
    setMessage(t('Menu category added.'));
  }

  async function reorderCategory(categoryId: string, direction: -1 | 1) {
    const currentIndex = categories.findIndex(item => item.id === categoryId);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= categories.length) return;
    const reordered = [...categories];
    [reordered[currentIndex], reordered[nextIndex]] = [reordered[nextIndex], reordered[currentIndex]];
    const saved = await Promise.all(
      reordered.map((category, position) =>
        updateMenuCategory(businessId!, category.id, {position}),
      ),
    );
    setCategories(saved.map(item => item.data));
  }

  async function saveCategoryEdit(category: MenuCategory) {
    if (!categoryName.trim()) throw new Error(t('Enter a menu category name.'));
    const result = await updateMenuCategory(businessId!, category.id, {
      name: categoryName.trim(),
    });
    setCategories(current => current.map(item => item.id === category.id ? result.data : item));
    setEditingCategoryId(null);
    setCategoryName('');
    setMessage(t('Menu category updated.'));
  }

  async function createItem() {
    if (!businessId || !menu.name.trim()) throw new Error(t('Enter a menu item name.'));
    const price = Number(menu.price);
    if (!Number.isInteger(price) || price < 0) throw new Error(t('Enter a valid item price.'));
    const payload = {
      category_id: menu.category_id || null,
      name: menu.name.trim(),
      description: menu.description.trim() || null,
      price,
      food_type: menu.food_type as MenuItem['food_type'],
      image: menu.image,
      is_available: menu.is_available,
    } as const;
    if (editingMenuId) {
      const result = await updateMenuItem(businessId, editingMenuId, payload);
      setItems(current => current.map(item => item.id === editingMenuId ? result.data : item));
    } else {
      const result = await addMenuItem(businessId, payload);
      setItems(current => [...current, result.data]);
    }
    setEditingMenuId(null);
    setMenu({category_id: categories[0]?.id ?? '', name: '', description: '', price: '', food_type: 'OTHER', image: null, is_available: true});
    setMessage(t(editingMenuId ? 'Menu item updated.' : 'Menu item saved.'));
  }

  async function uploadMenuImage() {
    const selection = await launchImageLibrary({mediaType: 'photo', selectionLimit: 1, maxWidth: 1800, maxHeight: 1800, quality: 0.8});
    if (selection.didCancel) return null;
    const asset = selection.assets?.[0];
    if (selection.errorCode || !asset?.uri) throw new Error(selection.errorMessage || t('Could not select a photo.'));
    const uploaded = await uploadPartnerPhoto({
      uri: asset.uri,
      type: asset.type || 'image/jpeg',
      name: asset.fileName || 'menu-item.jpg',
    });
    return uploaded.data.url;
  }

  async function pickMenuImage() {
    const image = await uploadMenuImage();
    if (image) setMenu(current => ({...current, image}));
  }

  async function saveHours(next: WeeklyHours) {
    setForm(current => ({...current, hours: next}));
    const previous = form.hours;
    try {
      const data = makeListingInput(photos);
      const result = await saveRestaurantListing(businessId!, {...data, opening_hours: next});
      setListing(result.data);
      setMessage(t('Operating hours saved.'));
    } catch (error) {
      setForm(current => ({...current, hours: previous}));
      throw error;
    }
  }

  if (!profile) return null;
  if (previewOnly) {
    return (
      <Page>
        <Heading eyebrow="RESTAURANT" title="Restaurant profile and menu" subtitle={String(profile.common.business_name ?? '')} />
        <View style={ui.card}>
          <Text style={ui.heading}>{t('Development preview')}</Text>
          <Text style={ui.body}>{t('This preview has no connected restaurant record. Live restaurant, menu, hours and photo data will appear after you sign in to the backend.')}</Text>
        </View>
        <Message text={message} />
      </Page>
    );
  }
  const cuisineOptions = role?.settings?.cuisines ?? [];
  const mealTypes = role?.settings?.menu_food_types ?? [];
  const mediaCategories = role?.media_categories ?? [];
  const restaurantTypes = role?.settings?.restaurant_food_types ?? [];

  return (
    <Page>
      <Heading eyebrow="RESTAURANT" title="Restaurant profile and menu" subtitle={String(profile.common.business_name ?? '')} />
      {previewOnly ? (
        <View style={ui.card}>
          <Text style={ui.heading}>{t('Preview workspace')}</Text>
          <Text style={ui.body}>{t('Restaurant details and menu changes are stored on the backend after partner verification.')}</Text>
        </View>
      ) : null}
      <Message text={busy && !loaded ? t('Loading restaurant data...') : message} />
      <View style={ui.card}>
        <Text style={ui.heading}>{t('Restaurant profile')}</Text>
        <Field label="Restaurant name" value={form.name} onChangeText={value => setForm(current => ({...current, name: value}))} />
        <Field label="Description" multiline numberOfLines={4} value={form.description} onChangeText={value => setForm(current => ({...current, description: value}))} />
        <Field label="Address" value={form.address} onChangeText={value => setForm(current => ({...current, address: value}))} />
        <Field label="Area" value={form.area} onChangeText={value => setForm(current => ({...current, area: value}))} />
        <Field label="City" value={form.city} onChangeText={value => setForm(current => ({...current, city: value}))} />
        <Field label="PIN code" keyboardType="number-pad" value={form.pincode} onChangeText={value => setForm(current => ({...current, pincode: value}))} />
        <Field label="Phone" keyboardType="phone-pad" value={form.phone} onChangeText={value => setForm(current => ({...current, phone: value}))} />
        <Field label="Latitude" keyboardType="numbers-and-punctuation" value={form.latitude} onChangeText={value => setForm(current => ({...current, latitude: value}))} />
        <Field label="Longitude" keyboardType="numbers-and-punctuation" value={form.longitude} onChangeText={value => setForm(current => ({...current, longitude: value}))} />
        <Button quiet title="Use current location" busy={busy} onPress={() => run('get_current_location', async () => {
          const result = await getCurrentLocation();
          if (!result.coordinates) throw new Error(result.message || t('Location unavailable.'));
          setForm(current => ({
            ...current,
            latitude: String(result.coordinates!.latitude),
            longitude: String(result.coordinates!.longitude),
          }));
        })} />
        <Field label="Seating capacity" keyboardType="number-pad" value={form.capacity} onChangeText={value => setForm(current => ({...current, capacity: value}))} />
        <PartnerOptionPicker title="Cuisine" options={cuisineOptions} value={form.cuisines} multiple onChange={value => setForm(current => ({...current, cuisines: value as string[]}))} />
        <PartnerOptionPicker title="Restaurant food type" options={restaurantTypes} value={form.foodType} onChange={value => setForm(current => ({...current, foodType: String(value)}))} />
        <View style={ui.row}>
          <Choice label="Open" selected={form.isOpen} onPress={() => setForm(current => ({...current, isOpen: true}))} />
          <Choice label="Closed" selected={!form.isOpen} onPress={() => setForm(current => ({...current, isOpen: false}))} />
        </View>
        <Button title={listing ? 'Save restaurant profile' : 'Publish restaurant profile'} busy={busy} onPress={() => run('save_profile', () => persistListing())} />
      </View>
      {listing ? (
        <PartnerPhotoGallery title="Restaurant photos" scope="restaurant" categories={mediaCategories} photos={photos} busy={busy} onChange={next => updateGallery('update_photos', () => persistListing(next))} />
      ) : null}
      <View style={ui.card}>
        <Text style={ui.heading}>{t('Operating hours')}</Text>
        <Text style={ui.body}>{t('Set up to three opening slots for each day. Leave a day closed when there are no slots.')}</Text>
        {WEEKDAYS.map((day, dayIndex) => {
          const key = String(dayIndex);
          const slots = form.hours[key] ?? [];
          const opened = slots.length > 0;
          return (
            <View key={key} style={ui.cardInset}>
              <View style={ui.row}>
                <Text style={[ui.heading, ui.grow]}>{t(day)}</Text>
                <Choice label="Open" selected={opened} onPress={() => {
                  const next = {...form.hours, [key]: opened ? slots : [['', ''] as OpeningSlot]};
                  setForm(current => ({...current, hours: next}));
                }} />
                <Choice label="Closed" selected={!opened} onPress={() => {
                  const next = {...form.hours, [key]: []};
                  setForm(current => ({...current, hours: next}));
                }} />
              </View>
              {slots.map((slot, slotIndex) => (
                <View key={`${key}-${slotIndex}`} style={ui.row}>
                  <Field label="Opens (HH:MM)" placeholder="09:00" value={slot[0]} onChangeText={value => {
                    const next = {...form.hours, [key]: slots.map((current, index) => index === slotIndex ? [value, current[1]] as OpeningSlot : current)};
                    setForm(current => ({...current, hours: next}));
                  }} />
                  <Field label="Closes (HH:MM)" placeholder="17:00" value={slot[1]} onChangeText={value => {
                    const next = {...form.hours, [key]: slots.map((current, index) => index === slotIndex ? [current[0], value] as OpeningSlot : current)};
                    setForm(current => ({...current, hours: next}));
                  }} />
                  <Button quiet title="Remove slot" onPress={() => {
                    const next = {...form.hours, [key]: slots.filter((_, index) => index !== slotIndex)};
                    setForm(current => ({...current, hours: next}));
                  }} />
                </View>
              ))}
              {opened && slots.length < 3 ? (
                <Button quiet title="Add time slot" onPress={() => {
                  const newSlot: OpeningSlot = ['', ''];
                  const next: WeeklyHours = {...form.hours, [key]: [...slots, newSlot]};
                  setForm(current => ({...current, hours: next}));
                }} />
              ) : null}
            </View>
          );
        })}
        <Button title="Save operating hours" busy={busy} onPress={() => run('save_hours', () => saveHours(form.hours))} />
      </View>
      {listing ? (
        <View style={ui.card}>
          <Text style={ui.heading}>{t('Menu categories')}</Text>
          <Field label="New category" value={categoryName} onChangeText={setCategoryName} />
          <Button quiet title="Add category" busy={busy} onPress={() => run('add_menu_category', createCategory)} />
          {categories.map((category, index) => (
            <View key={category.id} style={ui.cardInset}>
              {editingCategoryId === category.id ? (
                <>
                  <Field label="Category name" value={categoryName} onChangeText={setCategoryName} />
                  <Button quiet title="Save category" busy={busy} onPress={() => run('edit_menu_category', () => saveCategoryEdit(category))} />
                  <Button quiet title="Cancel" onPress={() => {setEditingCategoryId(null); setCategoryName('');}} />
                </>
              ) : (
                <>
                  <Text style={ui.heading}>{category.name}</Text>
                  <Text style={ui.caption}>{category.is_active ? t('Active') : t('Hidden')}</Text>
                  <View style={ui.row}>
                    <Button quiet title="Edit" busy={busy} onPress={() => {setEditingCategoryId(category.id); setCategoryName(category.name);}} />
                    <Button quiet title="Move up" disabled={index === 0 || busy} onPress={() => run('reorder_menu_category', () => reorderCategory(category.id, -1))} />
                    <Button quiet title="Move down" disabled={index === categories.length - 1 || busy} onPress={() => run('reorder_menu_category', () => reorderCategory(category.id, 1))} />
                    <Button quiet title={category.is_active ? 'Disable' : 'Enable'} busy={busy} onPress={() => run('update_menu_category', async () => {
                      const result = await updateMenuCategory(businessId!, category.id, {is_active: !category.is_active});
                      setCategories(current => current.map(item => item.id === category.id ? result.data : item));
                    })} />
                    <Button quiet title="Delete" busy={busy} onPress={() => run('delete_menu_category', async () => {
                      await deleteMenuCategory(businessId!, category.id);
                      setCategories(current => current.filter(item => item.id !== category.id));
                      setMessage(t('Menu category deleted.'));
                    })} />
                  </View>
                </>
              )}
            </View>
          ))}
          {!categories.length ? <Text style={ui.body}>{t('No menu categories yet. Add categories that match your menu.')}</Text> : null}
        </View>
      ) : null}
      {listing ? (
        <View style={ui.card}>
          <Text style={ui.heading}>{t('Add a menu item')}</Text>
          <Field label="Item name" value={menu.name} onChangeText={value => setMenu(current => ({...current, name: value}))} />
          <Field label="Description" multiline numberOfLines={3} value={menu.description} onChangeText={value => setMenu(current => ({...current, description: value}))} />
          <Field label="Price (₹)" keyboardType="number-pad" value={menu.price} onChangeText={value => setMenu(current => ({...current, price: value}))} />
          <PartnerOptionPicker title="Category" options={categories.filter(item => item.is_active).map(item => item.name)} value={categories.find(item => item.id === menu.category_id)?.name ?? ''} onChange={value => setMenu(current => ({...current, category_id: categories.find(item => item.name === value)?.id ?? ''}))} />
          <PartnerOptionPicker title="Food type" options={mealTypes} value={menu.food_type} onChange={value => setMenu(current => ({...current, food_type: String(value)}))} />
          <Button quiet title={menu.image ? 'Change item photo' : 'Add item photo'} busy={busy} onPress={() => run('upload_menu_photo', async () => {
            try {
              await pickMenuImage();
            } catch (error) {
              capturePartnerFailure('restaurant', 'upload_menu_photo', error);
              throw error;
            }
          })} />
          {menu.image ? <Image accessibilityLabel={t('Menu item photo')} source={{uri: menu.image.startsWith('http') ? menu.image : `${API_BASE_URL}${menu.image}`}} style={ui.mediaThumbnail} /> : null}
          <Button title={editingMenuId ? 'Save menu item changes' : 'Save menu item'} busy={busy} onPress={() => run(editingMenuId ? 'update_menu_item' : 'add_menu_item', createItem)} />
          {editingMenuId ? <Button quiet title="Cancel edit" onPress={() => {setEditingMenuId(null); setMenu({category_id: '', name: '', description: '', price: '', food_type: 'OTHER', image: null, is_available: true});}} /> : null}
        </View>
      ) : null}
      {loaded && !items.length ? (
        <View style={ui.card}>
          <Text style={ui.heading}>{t('No menu items yet')}</Text>
          <Text style={ui.body}>{t('Add your first menu item to start serving KumbhGo users.')}</Text>
        </View>
      ) : null}
      {categories.map(category => (
        <View key={`${category.id}-items`} style={ui.card}>
          <Text style={ui.heading}>{category.name}</Text>
          {items.filter(item => item.category_id === category.id).map(item => (
            <View key={item.id} style={ui.cardInset}>
              <Text style={ui.heading}>{item.name}</Text>
              <Text style={ui.body}>{item.food_type.replace(/_/g, ' ')} · ₹{item.price}</Text>
              {item.description ? <Text style={ui.body}>{item.description}</Text> : null}
              {item.image ? <Image accessibilityLabel={`${item.name} photo`} source={{uri: item.image.startsWith('http') ? item.image : `${API_BASE_URL}${item.image}`}} style={ui.mediaThumbnail} /> : null}
              <Button quiet title="Edit menu item" busy={busy} onPress={() => {
                setEditingMenuId(item.id);
                setMenu({category_id: item.category_id ?? '', name: item.name, description: item.description ?? '', price: String(item.price), food_type: item.food_type, image: item.image ?? null, is_available: item.is_available});
              }} />
              <Button quiet title="Change item photo" busy={busy} onPress={() => run('update_menu_photo', async () => {
                const image = await uploadMenuImage();
                if (!image) return;
                const result = await updateMenuItem(businessId!, item.id, {image});
                setItems(current => current.map(currentItem => currentItem.id === item.id ? result.data : currentItem));
              })} />
              <Text style={ui.body}>{item.is_available ? t('Available') : t('Unavailable')}</Text>
              <Button quiet title={item.is_available ? 'Mark unavailable' : 'Mark available'} busy={busy} onPress={() => run('update_menu_item', async () => {
                const result = await updateMenuItem(businessId!, item.id, {is_available: !item.is_available});
                setItems(current => current.map(currentItem => currentItem.id === item.id ? result.data : currentItem));
              })} />
              <Button quiet title="Delete menu item" busy={busy} onPress={() => run('delete_menu_item', async () => {
                await deleteMenuItem(businessId!, item.id);
                setItems(current => current.filter(currentItem => currentItem.id !== item.id));
                setMessage(t('Menu item deleted.'));
              })} />
            </View>
          ))}
        </View>
      ))}
      {items.filter(item => !item.category_id).length > 0 ? (
        <View style={ui.card}>
          <Text style={ui.heading}>{t('Uncategorized items')}</Text>
          {items.filter(item => !item.category_id).map(item => (
            <Text key={item.id} style={ui.body}>{item.name} · ₹{item.price}</Text>
          ))}
        </View>
      ) : null}
      <Button quiet title="Refresh restaurant" busy={busy} onPress={() => load()} />
    </Page>
  );
}
