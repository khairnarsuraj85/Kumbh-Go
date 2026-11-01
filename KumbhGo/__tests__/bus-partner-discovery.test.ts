import { request } from '../src/core/api/api-client';
import { listBusPartnerRoutes } from '../src/features/discovery/api/category-apis';

jest.mock('../src/core/api/api-client', () => ({ request: jest.fn() }));

test('visitor bus partner discovery calls the approved public routes contract', async () => {
  (request as jest.Mock).mockResolvedValue({ data: [], pagination: { page: 1, total: 0, total_pages: 0 } });

  const response = await listBusPartnerRoutes({
    latitude: 19.9975,
    longitude: 73.7898,
    page: 1,
    limit: 20,
    search: 'Nashik',
  });

  expect(response.data).toEqual([]);
  expect(request).toHaveBeenCalledWith(
    '/bus/partner-routes?latitude=19.9975&longitude=73.7898&page=1&limit=20&q=Nashik',
  );
});
