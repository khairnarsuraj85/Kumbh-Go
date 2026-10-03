import {request} from '../../../core/api/api-client';

export type LostFoundReport = {kind: 'lost' | 'found'; description: string; location?: string; occurred_at?: string};

export async function createReport(report: LostFoundReport) {
  return request<unknown>(`/lost-found/${report.kind}`, {method: 'POST', body: JSON.stringify(report)});
}
