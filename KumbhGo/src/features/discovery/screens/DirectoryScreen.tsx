import React, { useEffect, useRef, useState } from 'react';
import { DateField } from '../../../shared/components/DateField';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { MapPin } from 'lucide-react-native';
import { RootNavigation, RootParams } from '../../../navigation/root-types';
import { DiscoveryItem } from '../../../core/types/api';
import {
  createGuideInquiry,
  createPartnerServiceRequest,
  getDirectoryItem,
  listDirectory,
  listDirectoryExtras,
} from '../api/discovery-api';
import { createBooking } from '../../bookings/api/bookings-api';
import { createRestaurantOrder } from '../../orders/api/orders-api';
import { savePlace } from '../../saved-places/api/saved-places-api';
import { useLanguage } from '../../../app/providers/LanguageProvider';
import { API_BASE_URL } from '../../../core/config/env';
import { googleDirectionsUrl } from '../../../shared/maps/google-maps-url';
import {
  Page,
  Heading,
  Button,
  Field,
  SearchField,
  SectionHeader,
  Choice,
  Message,
  Tile,
  useKit,
} from '../../../shared/components/Kit';
const styles = StyleSheet.create({
  galleryImage: {width: '100%', height: 150, borderRadius: 14},
  menuImage: {width: '100%', height: 170, borderRadius: 14},
});
export function DirectoryScreen() {
  const { t } = useLanguage();
  const { ui } = useKit();
  const nav = useNavigation<RootNavigation>();
  const { params } = useRoute<RouteProp<RootParams, 'Directory'>>();
  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [listError, setListError] = useState(false);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [guideLocation, setGuideLocation] = useState('');
  const [guideLanguage, setGuideLanguage] = useState('');
  const [guideCategory, setGuideCategory] = useState('');
  const [guideType, setGuideType] = useState('');
  const [guideMinPrice, setGuideMinPrice] = useState('');
  const [guideMaxPrice, setGuideMaxPrice] = useState('');
  const [guideMaxDuration, setGuideMaxDuration] = useState('');
  const load = async (next = 1) => {
    setBusy(true);
    setMessage('');
    setListError(false);
    try {
      const filters: Record<string, string> = params.category === 'guides' ? {
        location: guideLocation,
        language: guideLanguage,
        category: guideCategory,
        tour_type: guideType,
        min_price: guideMinPrice,
        max_price: guideMaxPrice,
        duration_minutes: guideMaxDuration,
      } : {};
      const r = await listDirectory(params.category, next, search, filters);
      setItems(current => (next === 1 ? r.data : [...current, ...r.data]));
      setPage(next);
      setMore(next < (r.pagination?.total_pages || 1));
      if (!r.data.length && next === 1)
        setMessage(t('No places found. Try a different search.'));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('Could not load places.'));
      setListError(true);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    load();
  }, [params.category]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Page back={() => nav.goBack()}>
      <Heading eyebrow={t('EXPLORE AT YOUR PACE')} title={t(params.title)} />
      <SearchField
        accessibilityLabel="Search this category"
        placeholder={t('Search this category')}
        value={search}
        onChangeText={value => {
          setSearch(value);
          setMessage('');
          setListError(false);
        }}
        onSubmitEditing={() => load()}
      />
      {params.category === 'guides' ? (
        <View>
          <Field label="Location (Nashik or Trimbakeshwar)" value={guideLocation} onChangeText={setGuideLocation} />
          <Text style={ui.body}>{t('Language')}</Text>
          <View style={ui.wrap}>
            {[['', 'Any language'], ['en-IN', 'English'], ['hi-IN', 'Hindi'], ['mr-IN', 'Marathi']].map(([value, label]) => (
              <Choice key={value || 'any-language'} label={label} selected={guideLanguage === value} onPress={() => setGuideLanguage(value)} />
            ))}
          </View>
          <Text style={ui.body}>{t('Tour category')}</Text>
          <View style={ui.wrap}>
            {[['', 'Any category'], ['pilgrimage', 'Pilgrimage'], ['local_sightseeing', 'Local sightseeing'], ['cultural_history', 'Cultural and historical'], ['walking_tour', 'Walking tour'], ['customized', 'Customized']].map(([value, label]) => (
              <Choice key={value || 'any-category'} label={label} selected={guideCategory === value} onPress={() => setGuideCategory(value)} />
            ))}
          </View>
          <Text style={ui.body}>{t('Tour type')}</Text>
          <View style={ui.wrap}>
            {[['', 'Any tour type'], ['private', 'Private'], ['group', 'Group'], ['walking', 'Walking'], ['customized', 'Customized']].map(([value, label]) => (
              <Choice key={value || 'any-type'} label={label} selected={guideType === value} onPress={() => setGuideType(value)} />
            ))}
          </View>
          <View style={ui.row}>
            <View style={ui.grow}>
              <Field label="Minimum price (₹)" value={guideMinPrice} keyboardType="number-pad" onChangeText={setGuideMinPrice} />
            </View>
            <View style={ui.grow}>
              <Field label="Maximum price (₹)" value={guideMaxPrice} keyboardType="number-pad" onChangeText={setGuideMaxPrice} />
            </View>
          </View>
          <Field label="Maximum tour duration (minutes)" value={guideMaxDuration} keyboardType="number-pad" onChangeText={setGuideMaxDuration} />
          <Text style={ui.caption}>{t('Configured hours are not live availability. Confirm your requested date with the guide.')}</Text>
        </View>
      ) : null}
      <Button title={t('Search')} busy={busy} onPress={() => load()} />
      {listError ? (
        <Message text={message} />
      ) : message ? (
        <View style={[ui.card, ui.cardSoft]}>
          <Text style={ui.body}>{message}</Text>
        </View>
      ) : null}
      {items.length > 0 && <SectionHeader title={t('Results')} />}
      {items.map(item => (
        <Tile
          key={item.id}
          icon={MapPin}
          title={item.name || item.route_name || item.title || t('Local service')}
          description={item.address || item.description}
          onPress={() =>
            nav.navigate('Detail', {
              category:
                params.category === 'places/nearby'
                  ? 'places'
                  : params.category,
              id: item.id,
            })
          }
        />
      ))}
      {more && (
        <Button
          quiet
          title={t('Load more')}
          busy={busy}
          onPress={() => load(page + 1)}
        />
      )}
    </Page>
  );
}
export function DetailScreen() {
  const { ui } = useKit();
  const { t } = useLanguage();

  const nav = useNavigation<RootNavigation>();
  const { params } = useRoute<RouteProp<RootParams, 'Detail'>>();
  const [item, setItem] = useState<DiscoveryItem>();
  const [extra, setExtra] = useState<DiscoveryItem[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [room, setRoom] = useState('');
  const [serviceMessage, setServiceMessage] = useState('');
  const [guideTourId, setGuideTourId] = useState('');
  const [guideRequestedStart, setGuideRequestedStart] = useState('');
  const [guideParticipants, setGuideParticipants] = useState('1');
  const [guideLanguage, setGuideLanguage] = useState('');
  const [guideMessage, setGuideMessage] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [paymentMethod, setPaymentMethod] = useState<'pay_at_restaurant' | 'razorpay'>('pay_at_restaurant');
  const [orderSubmitted, setOrderSubmitted] = useState(false);
  const orderIdempotencyKey = useRef('');
  const load = async () => {
    setBusy(true);
    try {
      const result = await getDirectoryItem(params.category, params.id);
      setItem(result.data);
      if (params.category === 'guides' && Array.isArray(result.data.tours)) {
        const firstTour = result.data.tours.find((tour): tour is Record<string, unknown> => Boolean(tour && typeof tour === 'object'));
        if (firstTour && typeof firstTour.id === 'string') {
          setGuideTourId(firstTour.id);
          setGuideLanguage(Array.isArray(firstTour.languages) && typeof firstTour.languages[0] === 'string' ? firstTour.languages[0] : '');
        }
      }
      if (['hotels', 'restaurants'].includes(params.category))
        setExtra(
          (
            await listDirectoryExtras(
              params.category,
              params.id,
              params.category === 'hotels' ? 'rooms' : 'menu',
            )
          ).data,
        );
      setMessage('');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('Could not load this place.'));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    orderIdempotencyKey.current = '';
    setCart({});
    setPaymentMethod('pay_at_restaurant');
    setOrderSubmitted(false);
    load();
  }, [params.category, params.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const action = async (kind: 'save' | 'book') => {
    setBusy(true);
    try {
      const type = (
        {
          hotels: 'hotel',
          restaurants: 'restaurant',
          places: 'place',
          parking: 'parking',
        } as Record<string, string>
      )[params.category];
      if (!type) throw new Error(t('This place cannot be saved or booked.'));
      if (kind === 'save') {
        await savePlace(
          params.id,
          type as 'hotel' | 'restaurant' | 'parking' | 'place',
        );
        setMessage(t('Place saved.'));
      } else {
        if (!start || !end)
          throw new Error(t('Enter start and end times, including timezone.'));
        await createBooking({
          service_type: type,
          service_id: type === 'hotel' ? room : params.id,
          start_time: start,
          end_time: end,
          metadata:
            type === 'hotel'
              ? { room_id: room, quantity: 1 }
              : { vehicle_type: 'car' },
        });
        setMessage(t('Booking requested. View its status in My bookings.'));
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t('Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  const updateQuantity = (menuItemId: string, quantity: number) => {
    orderIdempotencyKey.current = '';
    setOrderSubmitted(false);
    setCart(current => {
      const next = {...current};
      if (quantity > 0) next[menuItemId] = quantity;
      else delete next[menuItemId];
      return next;
    });
  };
  const cartItems = Object.entries(cart)
    .filter(([, quantity]) => quantity > 0)
    .map(([menu_item_id, quantity]) => ({menu_item_id, quantity}));
  const cartTotal = extra.reduce(
    (total, menuItem) =>
      total +
      (typeof menuItem.price === 'number'
        ? menuItem.price * (cart[menuItem.id] || 0)
        : 0),
    0,
  );
  const submitRestaurantOrder = async () => {
    if (!cartItems.length) return;
    setBusy(true);
    setMessage('');
    if (!orderIdempotencyKey.current) {
      orderIdempotencyKey.current = `restaurant-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    }
    try {
      const result = await createRestaurantOrder(params.id, {
        idempotency_key: orderIdempotencyKey.current,
        items: cartItems,
        payment_method: paymentMethod,
      });
      orderIdempotencyKey.current = '';
      setCart({});
      setOrderSubmitted(true);
      setMessage(
        t(paymentMethod === 'razorpay'
          ? 'Pickup order request {id} sent. Pay online after the restaurant accepts it.'
          : 'Pickup order request {id} sent. The restaurant must confirm it. Pay directly at the restaurant.', {
          id: result.data.id,
        }),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t('Could not submit your order. If the connection failed, retry to check its status.'));
    } finally {
      setBusy(false);
    }
  };
  const photoUri = (value: unknown): string | null => {
    const path = typeof value === 'string'
      ? value
      : value && typeof value === 'object' && 'url' in value && typeof value.url === 'string'
        ? value.url
        : null;
    if (!path) return null;
    return path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
  };
  const displayHours = (value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    return Object.entries(value).flatMap(([day, slots]) => {
      if (!Array.isArray(slots)) return [];
      return slots.map(slot =>
        Array.isArray(slot) && slot.length === 2
          ? `${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][Number(day)] ?? day}: ${String(slot[0])}–${String(slot[1])}`
          : '',
      ).filter(Boolean);
    });
  };
  const leadImage = Array.isArray(item?.images) ? photoUri(item.images[0]) : null;
  const openingHours = displayHours(item?.opening_hours);
  const guidePhoto = photoUri(item?.profile_photo);
  const guideTours = Array.isArray(item?.tours)
    ? item.tours.filter((tour): tour is Record<string, unknown> => Boolean(tour && typeof tour === 'object'))
    : [];
  const selectedGuideTour = guideTours.find(tour => tour.id === guideTourId);
  const guideAvailability = item?.availability && typeof item.availability === 'object' && !Array.isArray(item.availability)
    ? item.availability as Record<string, unknown>
    : null;
  const canRequestRestaurantPickup =
    item?.is_open === true &&
    item.is_active === true &&
    typeof item.business_id === 'string' &&
    item.business_id.length > 0;
  const isBusRoute =
    params.category === 'bus/routes' ||
    params.category === 'bus/partner-routes';
  const routeOrigin =
    params.category === 'bus/partner-routes' ? item?.start_location : item?.from;
  const routeDestination =
    params.category === 'bus/partner-routes' ? item?.destination : item?.to;
  const routeStops = Array.isArray(item?.stops) ? item.stops : [];
  const openGoogleDirections = (
    origin: unknown,
    destination: unknown,
    waypoints: unknown[] = [],
  ) => {
    const url = googleDirectionsUrl({
      origin,
      destination,
      waypoints,
      travelMode: 'transit',
    });
    if (!url) {
      setMessage(t('Route location is unavailable.'));
      return;
    }
    Linking.openURL(url).catch(() =>
      setMessage(t('Unable to open Google Maps.')),
    );
  };
  return (
    <Page back={() => nav.goBack()}>
      <Heading
        title={item?.name || item?.route_name || item?.title || t('Place details')}
        subtitle={params.category === 'guides' ? String(item?.operating_area ?? '') : item?.address}
      />
      <Message text={message} />
      {item ? (
        <>
          {params.category === 'guides' && guidePhoto ? (
            <Image
              accessibilityLabel={item.name || t('Guide profile photo')}
              source={{ uri: guidePhoto }}
              style={ui.mediaImageTall}
              resizeMode="cover"
            />
          ) : null}
          {params.category === 'guides' && item.verified_badge === true ? (
            <Text style={ui.eyebrow}>{t('KumbhGo verified partner')}</Text>
          ) : null}
          {leadImage ? (
            <Image
              accessibilityLabel={item.name || t('Business photo')}
              source={{uri: leadImage}}
              style={ui.mediaImage}
              resizeMode="cover"
            />
          ) : null}
          <Text style={ui.body}>{item.description}</Text>
          {params.category === 'guides' ? (
            <>
              {typeof item.biography === 'string' && item.biography ? <Text style={ui.body}>{item.biography}</Text> : null}
              {typeof item.operating_area === 'string' ? <Text style={ui.body}>{t('Operating area')}: {item.operating_area}</Text> : null}
              {Array.isArray(item.service_locations) ? <Text style={ui.body}>{t('Service locations')}: {item.service_locations.map(String).join(', ')}</Text> : null}
              {Array.isArray(item.languages) ? <Text style={ui.body}>{t('Languages')}: {item.languages.map(String).join(', ')}</Text> : null}
              {Array.isArray(item.specializations) ? <Text style={ui.body}>{t('Specializations')}: {item.specializations.map(value => String(value).replace(/_/g, ' ')).join(', ')}</Text> : null}
              {typeof item.years_experience === 'number' ? <Text style={ui.body}>{t('Guiding experience')}: {item.years_experience} {t('years')}</Text> : null}
              {guideAvailability ? (
                <View style={ui.card}>
                  <Text style={ui.heading}>{t('Configured availability')}</Text>
                  <Text style={ui.body}>{guideAvailability.is_paused === true ? t('This guide is temporarily not accepting inquiries.') : t('The guide has configured regular guiding hours.')}</Text>
                  <Text style={ui.caption}>{t('These hours do not confirm a booking. Ask the guide to confirm the requested date.')}</Text>
                </View>
              ) : null}
              <View style={ui.card}>
                <Text style={ui.heading}>{t('Tour experiences')}</Text>
                {!guideTours.length ? <Text style={ui.body}>{t('No published tour experiences are listed.')}</Text> : null}
                {guideTours.map(tour => {
                  const tourId = typeof tour.id === 'string' ? tour.id : '';
                  const cover = photoUri(tour.cover_photo);
                  const price = typeof tour.price_rupees === 'number' ? `₹${tour.price_rupees.toLocaleString('en-IN')}` : t('Custom quotation');
                  const pricingUnit = typeof tour.pricing_unit === 'string' ? tour.pricing_unit.replace(/_/g, ' ') : '';
                  const tourLanguages = Array.isArray(tour.languages) ? tour.languages.map(String) : [];
                  return (
                    <View key={tourId} style={ui.card}>
                      {cover ? <Image accessibilityLabel={String(tour.title || t('Tour photo'))} source={{ uri: cover }} style={ui.mediaImageCompact} resizeMode="cover" /> : null}
                      <Text style={ui.heading}>{String(tour.title || t('Guided tour'))}</Text>
                      <Text style={ui.body}>{String(tour.short_description || '')}</Text>
                      <Text style={ui.body}>{price}{tour.is_starting_price === true ? ` · ${t('starting from')}` : ''}{pricingUnit ? ` ${t(pricingUnit)}` : ''}</Text>
                      <Text style={ui.body}>{Number(tour.duration_minutes || 0)} {t('minutes')} · {t(String(tour.tour_type || '').replace(/_/g, ' '))}</Text>
                      <Text style={ui.body}>{t('Starting point')}: {String(tour.start_location || '—')}</Text>
                      <Text style={ui.body}>{t('Meeting point')}: {String(tour.meeting_point || '—')}</Text>
                      {typeof tour.end_location === 'string' && tour.end_location ? <Text style={ui.body}>{t('End location')}: {tour.end_location}</Text> : null}
                      {Array.isArray(tour.itinerary) && tour.itinerary.length ? <Text style={ui.body}>{t('Itinerary')}: {tour.itinerary.map(String).join(' · ')}</Text> : null}
                      <Text style={ui.body}>{t('Languages')}: {tourLanguages.join(', ')}</Text>
                      <Text style={ui.caption}>{t('Group size')}: {String(tour.min_group_size || 1)}–{tour.max_group_size ? String(tour.max_group_size) : '—'}</Text>
                      {typeof tour.accessibility_info === 'string' && tour.accessibility_info ? <Text style={ui.body}>{t('Accessibility')}: {tour.accessibility_info}</Text> : null}
                      {typeof tour.visitor_instructions === 'string' && tour.visitor_instructions ? <Text style={ui.body}>{tour.visitor_instructions}</Text> : null}
                      <Choice label="Request this tour" selected={guideTourId === tourId} onPress={() => { setGuideTourId(tourId); setGuideLanguage(tourLanguages[0] || ''); }} />
                    </View>
                  );
                })}
              </View>
              {selectedGuideTour ? (
                <View style={ui.card}>
                  <Text style={ui.heading}>{t('Ask about this tour')}</Text>
                  <Text style={ui.body}>{t('This sends an inquiry only. The guide must confirm the time and availability; no payment is taken.')}</Text>
                  <DateField label={t('Requested tour date and time')} value={guideRequestedStart} onChange={setGuideRequestedStart} />
                  <Field label={t('Number of participants')} value={guideParticipants} keyboardType="number-pad" onChangeText={setGuideParticipants} />
                  <Text style={ui.body}>{t('Preferred language')}</Text>
                  <View style={ui.wrap}>
                    {(Array.isArray(selectedGuideTour.languages) ? selectedGuideTour.languages.map(String) : []).map(value => (
                      <Choice key={value} label={value} selected={guideLanguage === value} onPress={() => setGuideLanguage(value)} />
                    ))}
                  </View>
                  <Field label={t('Message (optional)')} value={guideMessage} multiline onChangeText={setGuideMessage} />
                  <Button
                    title={t('Send tour inquiry')}
                    busy={busy}
                    disabled={!guideRequestedStart || !/^\d+$/.test(guideParticipants) || Number(guideParticipants) < Number(selectedGuideTour.min_group_size || 1) || Boolean(selectedGuideTour.max_group_size) && Number(guideParticipants) > Number(selectedGuideTour.max_group_size) || guideAvailability?.is_paused === true}
                    onPress={async () => {
                      setBusy(true);
                      setMessage('');
                      try {
                        await createGuideInquiry(params.id, {
                          tour_id: String(selectedGuideTour.id),
                          requested_start: guideRequestedStart,
                          participants: Number(guideParticipants),
                          preferred_language: guideLanguage || undefined,
                          message: guideMessage,
                        });
                        setGuideMessage('');
                        setMessage(t('Inquiry sent. The guide must confirm your requested date and availability.'));
                      } catch (error) {
                        setMessage(error instanceof Error ? error.message : t('Could not send this tour inquiry.'));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  />
                </View>
              ) : null}
            </>
          ) : null}
          {params.category === 'bus/partner-routes' ? (
            <View style={ui.card}>
              <Text style={ui.body}>{t('Operator')}: {String(item.operator_name ?? '—')}</Text>
              <Text style={ui.body}>{t('Service category')}: {String(item.service_category ?? '—').replace(/_/g, ' ')}</Text>
              <Text style={ui.body}>{t('Route')}: {String(item.start_location ?? '—')} → {String(item.destination ?? '—')}</Text>
              <Text style={ui.body}>{t('Departure')}: {String(item.departure_time ?? '—')}</Text>
              <Text style={ui.body}>{t('Operating days')}: {Array.isArray(item.operating_days) ? item.operating_days.map(String).join(', ') : '—'}</Text>
              <Text style={ui.body}>{t('Intermediate stops')}: {Array.isArray(item.stops) ? item.stops.map(String).join(' · ') || t('No intermediate stops listed.') : t('No intermediate stops listed.')}</Text>
              <Text style={ui.caption}>{t('Schedule information only. No live bus location or seat availability is provided.')}</Text>
            </View>
          ) : null}
          {params.category === 'bus/routes' ? (
            <View style={ui.card}>
              <Text style={ui.body}>{t('Route number')}: {String(item.route_number ?? '—')}</Text>
              <Text style={ui.body}>{t('Route')}: {String(item.from ?? '—')} → {String(item.to ?? '—')}</Text>
              <Text style={ui.body}>{t('Fare')}: {typeof item.fare === 'number' ? `₹${item.fare}` : '—'}</Text>
              <Text style={ui.body}>{t('Duration')}: {typeof item.duration === 'number' ? `${item.duration} ${t('minutes')}` : '—'}</Text>
              <Text style={ui.body}>{t('Scheduled times')}: {Array.isArray(item.scheduled_times) ? item.scheduled_times.map(String).join(' · ') || '—' : '—'}</Text>
              <Text style={ui.body}>{t('Stops')}: {routeStops.map(stop => typeof stop === 'string' ? stop : String((stop as Record<string, unknown>)?.name ?? '')).filter(Boolean).join(' · ') || t('No intermediate stops listed.')}</Text>
            </View>
          ) : null}
          {isBusRoute ? (
            <View style={ui.card}>
              <Text style={ui.heading}>{t('Continue in Google Maps')}</Text>
              <Text style={ui.caption}>{t('Google Maps calculates the directions. This is not an official Citilinc timetable, live bus location, or guaranteed bus path.')}</Text>
              <Button
                title={t('View route in Google Maps')}
                onPress={() => openGoogleDirections(routeOrigin, routeDestination, routeStops)}
              />
              <Button
                quiet
                title={t('Directions to boarding point')}
                onPress={() => openGoogleDirections(undefined, routeOrigin)}
              />
            </View>
          ) : null}
          {Array.isArray(item.cuisines) && item.cuisines.length > 0 ? (
            <Text style={ui.body}>
              {t('Cuisine')}: {item.cuisines.map(String).join(', ')}
            </Text>
          ) : null}
          {typeof item.is_open === 'boolean' ? (
            <Text style={ui.body}>{t(item.is_open ? 'Open' : 'Closed')}</Text>
          ) : null}
          {typeof item.hotel_type === 'string' ? (
            <Text style={ui.body}>{item.hotel_type.replace(/_/g, ' ')}</Text>
          ) : null}
          {typeof item.check_in === 'string' || typeof item.check_out === 'string' ? (
            <Text style={ui.body}>
              {t('Check-in')}: {typeof item.check_in === 'string' ? item.check_in : '—'} · {t('Check-out')}: {typeof item.check_out === 'string' ? item.check_out : '—'}
            </Text>
          ) : null}
          {openingHours.map((hours, index) => (
            <Text key={`hours-${index}`} style={ui.body}>{hours}</Text>
          ))}
          {Array.isArray(item.amenities) && item.amenities.length > 0 ? (
            <Text style={ui.body}>
              {t('Amenities')}: {item.amenities.map(String).join(', ')}
            </Text>
          ) : null}
          {params.category === 'partner-services' &&
            ['CAB', 'OTHER'].includes(String(item.partner_type)) && (
              <View style={ui.card}>
                <Text style={ui.heading}>{t('Contact this partner')}</Text>
                <Text style={ui.body}>
                  {t('Describe your request. The partner will confirm price and availability separately.')}
                </Text>
                <Field
                  label={t('Your request')}
                  value={serviceMessage}
                  onChangeText={setServiceMessage}
                />
                <Button
                  title={
                    item.available ? t('Send request') : t('Currently unavailable')
                  }
                  busy={busy}
                  disabled={!item.available || !serviceMessage.trim()}
                  onPress={async () => {
                    setBusy(true);
                    try {
                      await createPartnerServiceRequest(
                        item.id,
                        serviceMessage,
                      );
                      setServiceMessage('');
                      setMessage(t('Request sent. Follow it in My bookings.'));
                    } catch (e) {
                      setMessage(
                        e instanceof Error
                          ? e.message
                          : t('Could not send request.'),
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                />
              </View>
            )}
          {typeof item.phone === 'string' && (
            <Button
              quiet
              title={t('Call {phone}', { phone: item.phone })}
              onPress={() => {
                Linking.openURL('tel:' + item.phone).catch(() =>
                  setMessage(t('Could not open the dialler.')),
                );
              }}
            />
          )}
          {typeof item.latitude === 'number' &&
            typeof item.longitude === 'number' && (
              <Button
                quiet
                title={t('Open map & directions')}
                onPress={() => {
                  Linking.openURL(
                    'https://www.google.com/maps/search/?api=1&query=' +
                      item.latitude +
                      ',' +
                      item.longitude,
                  ).catch(() => setMessage(t('Could not open maps.')));
                }}
              />
            )}
          {['hotels', 'restaurants', 'parking', 'places'].includes(
            params.category,
          ) && (
            <Button
              quiet
              title={t('Save this place')}
              busy={busy}
              onPress={() => action('save')}
            />
          )}
          {extra.map(entry => (
            <View key={entry.id} style={ui.card}>
              {Array.isArray(entry.images) ? entry.images.slice(0, 3).map((photo, index) => {
                const uri = photoUri(photo);
                return uri ? (
                  <Image
                    key={`${entry.id}-photo-${index}`}
                    accessibilityLabel={entry.name || t('Business photo')}
                    source={{uri}}
                    style={styles.galleryImage}
                    resizeMode="cover"
                  />
                ) : null;
              }) : null}
              {photoUri(entry.image) ? (
                <Image
                  accessibilityLabel={entry.name || t('Menu item photo')}
                  source={{uri: photoUri(entry.image)!}}
                  style={styles.menuImage}
                  resizeMode="cover"
                />
              ) : null}
              <Text style={ui.heading}>{entry.name}</Text>
              {typeof entry.category === 'string' ? (
                <Text style={ui.body}>{entry.category}</Text>
              ) : null}
              {typeof entry.food_type === 'string' ? (
                <Text style={ui.body}>{entry.food_type.replace(/_/g, ' ')}</Text>
              ) : null}
              {Array.isArray(entry.amenities) && entry.amenities.length ? (
                <Text style={ui.body}>{entry.amenities.map(String).join(', ')}</Text>
              ) : null}
              {typeof entry.beds === 'number' || typeof entry.bed_type === 'string' ? (
                <Text style={ui.body}>
                  {typeof entry.beds === 'number' ? `${entry.beds} ${t('beds')}` : ''}
                  {typeof entry.bed_type === 'string' ? ` · ${entry.bed_type.replace(/_/g, ' ')}` : ''}
                </Text>
              ) : null}
              <Text style={ui.body}>{entry.description}</Text>
              {entry.price !== undefined && (
                <Text style={ui.body}>₹{String(entry.price)}</Text>
              )}
              {params.category === 'restaurants' && typeof entry.price === 'number' ? (
                <View style={ui.row}>
                  <Button
                    quiet
                    title="−"
                    disabled={!cart[entry.id] || busy}
                    onPress={() => updateQuantity(entry.id, (cart[entry.id] || 0) - 1)}
                  />
                  <Text style={ui.body}>{cart[entry.id] || 0}</Text>
                  <Button
                    quiet
                    title="+"
                    disabled={(cart[entry.id] || 0) >= 20 || entry.is_available === false || busy}
                    onPress={() => updateQuantity(entry.id, (cart[entry.id] || 0) + 1)}
                  />
                </View>
              ) : null}
              {params.category === 'hotels' && (
                <Button
                  quiet
                  title={
                    room === entry.id ? t('Room selected') : t('Choose this room')
                  }
                  onPress={() => setRoom(entry.id)}
                />
              )}
            </View>
          ))}
          {params.category === 'restaurants' ? (
            <View style={ui.card}>
              <Text style={ui.heading}>{t('Pickup order')}</Text>
              <Text style={ui.body}>
                {t('The restaurant confirms your request first. Choose to pay at pickup or pay online after acceptance.')}
              </Text>
              <Text style={ui.body}>{t('Payment method')}</Text>
              <View style={ui.wrap}>
                <Choice label={t('Pay at restaurant')} selected={paymentMethod === 'pay_at_restaurant'} onPress={() => { orderIdempotencyKey.current = ''; setPaymentMethod('pay_at_restaurant'); }} />
                <Choice label={t('Pay online after acceptance')} selected={paymentMethod === 'razorpay'} onPress={() => { orderIdempotencyKey.current = ''; setPaymentMethod('razorpay'); }} />
              </View>
              {cartItems.map(line => {
                const menuItem = extra.find(entry => entry.id === line.menu_item_id);
                const price = typeof menuItem?.price === 'number' ? menuItem.price : 0;
                return (
                  <Text key={line.menu_item_id} style={ui.body}>
                    {menuItem?.name || t('Menu item')} x {line.quantity} · INR {price * line.quantity}
                  </Text>
                );
              })}
              <Text style={ui.heading}>
                {t('Menu subtotal')}: INR {cartTotal.toLocaleString('en-IN')}
              </Text>
              <Text style={ui.caption}>
                {t('Prices are based on the menu when you submit. Confirm any taxes or additional charges with the restaurant.')}
              </Text>
              {paymentMethod === 'razorpay' ? (
                <Text style={ui.caption}>{t('Razorpay Route online checkout appears in My restaurant orders after the restaurant accepts. The restaurant receives the order amount through its linked account.')}</Text>
              ) : null}
              {canRequestRestaurantPickup ? (
                <Button
                  title={t('Request pickup order')}
                  busy={busy}
                  disabled={
                    !cartItems.length ||
                    extra.some(entry => (cart[entry.id] || 0) > 0 && entry.is_available === false)
                  }
                  onPress={submitRestaurantOrder}
                />
              ) : item.is_open === false ? (
                <Text style={ui.body}>{t('This restaurant is closed and cannot accept orders right now.')}</Text>
              ) : (
                <Text style={ui.body}>{t('Pickup ordering is not available for this restaurant.')}</Text>
              )}
              {orderSubmitted ? (
                <Button
                  quiet
                  title={t('View my restaurant orders')}
                  onPress={() => nav.push('Account', {section: 'orders'})}
                />
              ) : null}
            </View>
          ) : null}
          {['hotels', 'parking'].includes(params.category) && (
            <View style={ui.card}>
              <Text style={ui.heading}>{t('Request a booking')}</Text>
              <Text style={ui.body}>
                {t('Confirmed only after availability is checked. Choose the start and end of your visit.')}
              </Text>
              <DateField
                label={t('Start date & time')}
                value={start}
                onChange={setStart}
              />
              <DateField
                label={t('End date & time')}
                value={end}
                onChange={setEnd}
              />
              <Button
                title={t('Request booking')}
                busy={busy}
                disabled={params.category === 'hotels' && !room}
                onPress={() => action('book')}
              />
            </View>
          )}
        </>
      ) : (
        <Button title={t('Retry')} busy={busy} onPress={load} />
      )}
    </Page>
  );
}
