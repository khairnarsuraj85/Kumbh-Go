import { request } from '../src/core/api/api-client';
import { createGuideInquiry, listDirectory } from '../src/features/discovery/api/discovery-api';

jest.mock('../src/core/api/api-client', () => ({ request: jest.fn() }));

test('guide discovery sends only the public directory filters', async () => {
  (request as jest.Mock).mockResolvedValue({ data: [] });

  await listDirectory('guides', 1, 'Nashik', {
    location: 'trimbakeshwar',
    language: 'hi-IN',
    category: 'pilgrimage',
  });

  expect(request).toHaveBeenCalledWith(
    '/guides?page=1&q=Nashik&location=trimbakeshwar&language=hi-IN&category=pilgrimage',
  );
});

test('guide inquiries are sent as visitor requests with requested tour details', async () => {
  (request as jest.Mock).mockResolvedValue({ data: { status: 'pending' } });
  const inquiry = {
    tour_id: 'tour-1',
    requested_start: '2026-11-01T10:00:00+05:30',
    participants: 2,
    preferred_language: 'hi-IN',
    message: 'Please confirm this requested time.',
  };

  await createGuideInquiry('guide-1', inquiry);

  expect(request).toHaveBeenCalledWith('/partner-services/guide-1/requests', {
    method: 'POST',
    body: JSON.stringify(inquiry),
  });
});
