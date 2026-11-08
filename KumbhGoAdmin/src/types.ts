export type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
  pagination?: {page: number; limit: number; total: number; total_pages: number};
  error?: {code?: string; message: string; fields?: Record<string, string[]>};
};

export type AdminUser = {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  role: 'admin' | 'super_admin';
};

export type RecordItem = Record<string, unknown> & {id: string};
