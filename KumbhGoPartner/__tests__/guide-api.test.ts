import { request } from '../src/core/api/api-client';
import { saveGuideProfile, saveGuideTour } from '../src/features/guide/api/guide-api';

jest.mock('../src/core/api/api-client', () => ({ request: jest.fn() }));

test('guide profile edits use the authenticated guide profile endpoint', async () => {
  (request as jest.Mock).mockResolvedValue({ data: { id: 'guide-1' } });
  const details = { introduction: 'A local guide', languages: ['en-IN', 'hi-IN'] };

  await saveGuideProfile({ details });

  expect(request).toHaveBeenCalledWith('/partners/me/guide/profile', {
    method: 'PUT',
    body: JSON.stringify({ details }),
  });
});

test('guide tour edits stay scoped to the partner tour collection', async () => {
  (request as jest.Mock).mockResolvedValue({ data: { id: 'tour-1' } });

  await saveGuideTour({ title: 'Nashik heritage walk' }, 'tour-1');

  expect(request).toHaveBeenCalledWith('/partners/me/guide/tours/tour-1', {
    method: 'PATCH',
    body: JSON.stringify({ title: 'Nashik heritage walk' }),
  });
});
