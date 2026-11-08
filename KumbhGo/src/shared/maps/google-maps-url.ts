const GOOGLE_DIRECTIONS_URL = 'https://www.google.com/maps/dir/';
const MAX_PORTABLE_WAYPOINTS = 3;

function cleanLocation(value: unknown): string | null {
  if (typeof value === 'string') {
    const cleaned = value.trim();
    return cleaned || null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const location = value as Record<string, unknown>;
  if (
    typeof location.latitude === 'number' &&
    Number.isFinite(location.latitude) &&
    Math.abs(location.latitude) <= 90 &&
    typeof location.longitude === 'number' &&
    Number.isFinite(location.longitude) &&
    Math.abs(location.longitude) <= 180
  ) {
    return `${location.latitude},${location.longitude}`;
  }
  for (const key of ['name', 'address', 'stop_name']) {
    const candidate = cleanLocation(location[key]);
    if (candidate) return candidate;
  }
  return null;
}

export function googleDirectionsUrl({
  origin,
  destination,
  waypoints = [],
  travelMode = 'driving',
}: {
  origin?: unknown;
  destination: unknown;
  waypoints?: unknown[];
  travelMode?: 'driving' | 'walking' | 'bicycling' | 'transit';
}): string | null {
  const destinationValue = cleanLocation(destination);
  if (!destinationValue) return null;

  const query = new URLSearchParams({
    api: '1',
    destination: destinationValue,
    travelmode: travelMode,
  });
  const originValue = cleanLocation(origin);
  if (originValue) query.set('origin', originValue);

  // Three waypoints work consistently when a universal URL falls back to a
  // mobile browser. Longer stop lists remain visible in KumbhGo.
  const waypointValues = waypoints
    .map(cleanLocation)
    .filter((value): value is string => Boolean(value))
    .filter(value => value !== originValue && value !== destinationValue)
    .slice(0, MAX_PORTABLE_WAYPOINTS);
  if (waypointValues.length) query.set('waypoints', waypointValues.join('|'));

  return `${GOOGLE_DIRECTIONS_URL}?${query.toString()}`;
}
