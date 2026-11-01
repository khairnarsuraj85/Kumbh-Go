import { request } from '../src/core/api/api-client';
import {
  deleteBusResource,
  loadBusInventory,
  saveBusResource,
} from '../src/features/transport/api/bus-api';

jest.mock('../src/core/api/api-client', () => ({ request: jest.fn() }));

test('bus inventory loads services, routes, vehicles and trip records from the partner API', async () => {
  (request as jest.Mock).mockImplementation(async (path: string) => ({
    data: path.endsWith('/services')
      ? [{ id: 'service-1' }]
      : path.endsWith('/routes')
        ? [{ id: 'route-1' }]
        : path.endsWith('/vehicles')
          ? [{ id: 'vehicle-1' }]
          : [{ id: 'trip-1' }],
  }));

  const result = await loadBusInventory();

  expect(result).toEqual({
    services: [{ id: 'service-1' }],
    routes: [{ id: 'route-1' }],
    vehicles: [{ id: 'vehicle-1' }],
    trips: [{ id: 'trip-1' }],
  });
  expect(request).toHaveBeenCalledTimes(4);
});

test('bus route updates use the authenticated partner-owned resource path', async () => {
  (request as jest.Mock).mockResolvedValue({ data: { id: 'route-1' } });
  const route = await saveBusResource(
    'routes',
    { route_name: 'Central shuttle' },
    'route-1',
  );

  expect(route).toEqual({ id: 'route-1' });
  expect(request).toHaveBeenCalledWith(
    '/partners/me/bus/routes/route-1',
    {
      method: 'PATCH',
      body: JSON.stringify({ route_name: 'Central shuttle' }),
    },
  );
});

test('bus records are deleted through their owner-scoped endpoint', async () => {
  (request as jest.Mock).mockResolvedValue({ data: { deleted: true } });
  await deleteBusResource('vehicles', 'vehicle-1');

  expect(request).toHaveBeenCalledWith(
    '/partners/me/bus/vehicles/vehicle-1',
    { method: 'DELETE' },
  );
});
