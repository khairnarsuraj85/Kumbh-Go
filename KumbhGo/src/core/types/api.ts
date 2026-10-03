export type Language = 'en-IN' | 'hi-IN' | 'mr-IN';

export type User = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  language: Language;
  role: string;
};

export type SessionPayload = {
  user: User;
  access_token: string;
  refresh_token?: string;
};

export type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  message?: string;
  pagination?: {
    page: number;
    limit?: number;
    total: number;
    total_pages: number;
  };
  error?: {
    code?: string;
    message: string;
    fields?: Record<string, string[]>;
  };
};

export type DiscoveryItem = {
  route_name?: string;
  id: string;
  name?: string;
  title?: string;
  description?: string;
  address?: string;
  status?: string;
  [key: string]: unknown;
};
