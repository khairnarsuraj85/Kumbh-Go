import {request} from '../../../core/api/api-client';

export type LostFoundReport = {
  kind: 'lost' | 'found';
  description: string;
  location: string;
  contact_method: string;
  date_time: string;
};

export type LostFoundItem = {
  id: string;
  item_type: string;
  description: string;
  location: string;
};

export function listReports() {
  return request<LostFoundItem[]>('/lost-found');
}

export async function createReport(report: LostFoundReport) {
  return request<unknown>(`/lost-found/${report.kind}`, {method: 'POST', body: JSON.stringify(report)});
}
