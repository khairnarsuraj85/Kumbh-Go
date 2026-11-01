import {request} from '../../../core/api/api-client';

export type UploadedPhoto = {
  id: string;
  url: string;
  mime_type: string;
};

export async function uploadPartnerPhoto(file: {
  uri: string;
  type: string;
  name: string;
}) {
  const body = new FormData();
  body.append('purpose', 'photo');
  body.append('file', file as unknown as Blob);
  return request<UploadedPhoto>('/uploads', {method: 'POST', body});
}

export async function deletePartnerPhoto(path: string) {
  const match = path.match(/\/api\/v1\/uploads\/([A-Za-z0-9-]+)(?:$|\?)/);
  if (!match) throw new Error('This photo cannot be deleted from the current storage provider.');
  return request<null>(`/uploads/${encodeURIComponent(match[1])}`, {method: 'DELETE'});
}
