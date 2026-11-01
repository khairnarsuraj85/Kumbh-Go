import { request } from '../../../core/api/api-client';
import type {
  BusRoute,
  BusService,
  BusTrip,
  BusVehicle,
} from '../types/bus';

type BusResource = 'services' | 'routes' | 'vehicles' | 'trips';

function endpoint(resource: BusResource) {
  return `/partners/me/bus/${resource}`;
}

export async function listBusServices() {
  return (await request<BusService[]>(endpoint('services'))).data ?? [];
}

export async function listBusRoutes() {
  return (await request<BusRoute[]>(endpoint('routes'))).data ?? [];
}

export async function listBusVehicles() {
  return (await request<BusVehicle[]>(endpoint('vehicles'))).data ?? [];
}

export async function listBusTrips() {
  return (await request<BusTrip[]>(endpoint('trips'))).data ?? [];
}

export async function loadBusInventory() {
  const [services, routes, vehicles, trips] = await Promise.all([
    listBusServices(),
    listBusRoutes(),
    listBusVehicles(),
    listBusTrips(),
  ]);
  return { services, routes, vehicles, trips };
}

export async function saveBusResource<T extends { id: string }>(
  resource: BusResource,
  values: Record<string, unknown>,
  id?: string,
) {
  const result = await request<T>(
    `${endpoint(resource)}${id ? `/${encodeURIComponent(id)}` : ''}`,
    { method: id ? 'PATCH' : 'POST', body: JSON.stringify(values) },
  );
  return result.data;
}

export async function deleteBusResource(
  resource: BusResource,
  id: string,
) {
  await request<{ deleted: boolean }>(
    `${endpoint(resource)}/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}
