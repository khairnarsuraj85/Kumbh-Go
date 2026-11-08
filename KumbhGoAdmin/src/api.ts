import type { AdminUser, ApiEnvelope } from "./types";

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1"
).replace(/\/$/, "");
let accessToken = "";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

async function parse<T>(response: Response): Promise<ApiEnvelope<T>> {
  const text = await response.text();
  let body: ApiEnvelope<T> | undefined;
  try {
    body = text ? (JSON.parse(text) as ApiEnvelope<T>) : undefined;
  } catch {
    /* handled below */
  }
  if (!response.ok || !body?.success) {
    throw new ApiError(
      body?.error?.message || `Request failed (${response.status})`,
      response.status,
      body?.error?.code,
    );
  }
  return body;
}

let refreshInFlight: Promise<boolean> | null = null;

async function performRefresh(): Promise<boolean> {
  try {
    const csrfResponse = await fetch(`${API_BASE}/auth/csrf`, {
      credentials: "include",
    });
    const csrf = await parse<{ csrf_token: string }>(csrfResponse);
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "X-CSRF-TOKEN": csrf.data.csrf_token },
    });
    const body = await parse<{ access_token: string; user: AdminUser }>(
      response,
    );
    accessToken = body.data.access_token;
    return true;
  } catch {
    accessToken = "";
    return false;
  }
}

function refresh(): Promise<boolean> {
  refreshInFlight ??= performRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

export async function request<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<ApiEnvelope<T>> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...options.headers,
    },
  });
  if (response.status === 401 && retry && (await refresh()))
    return request<T>(path, options, false);
  return parse<T>(response);
}

export async function requestBlob(path: string, retry = true): Promise<Blob> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });
  if (response.status === 401 && retry && (await refresh())) {
    return requestBlob(path, false);
  }
  if (!response.ok) {
    let message = `Download failed (${response.status})`;
    try {
      const body = (await response.json()) as ApiEnvelope<unknown>;
      message = body.error?.message || message;
    } catch {
      // Keep the status-based message for non-JSON responses.
    }
    throw new ApiError(message, response.status);
  }
  return response.blob();
}

export async function login(phone: string, password: string) {
  const body = await request<{ access_token: string; user: AdminUser }>(
    "/auth/login",
    {
      method: "POST",
      headers: { "X-Client-Platform": "web" },
      body: JSON.stringify({ phone, password }),
    },
    false,
  );
  accessToken = body.data.access_token;
  if (!["admin", "super_admin"].includes(body.data.user.role)) {
    try {
      await request("/auth/logout", { method: "POST" }, false);
    } catch {
      /* best-effort revocation */
    } finally {
      accessToken = "";
    }
    throw new ApiError("This account does not have administrator access.", 403);
  }
  return body.data.user;
}

export async function developmentLogin() {
  if (!import.meta.env.DEV)
    throw new ApiError("Development login is unavailable.", 404);
  let body: ApiEnvelope<{ access_token: string; user: AdminUser }>;
  try {
    body = await request<{ access_token: string; user: AdminUser }>(
      "/auth/development/admin-login",
      { method: "POST", headers: { "X-Client-Platform": "web" } },
      false,
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      throw new ApiError(
        "Development login is disabled. Set DEV_ADMIN_LOGIN_BYPASS=true in the API .env and restart it.",
        404,
      );
    }
    throw error;
  }
  accessToken = body.data.access_token;
  return body.data.user;
}

let restoreInFlight: Promise<AdminUser | null> | null = null;
async function performRestore() {
  if (!(await refresh())) return null;
  const body = await request<AdminUser>("/auth/me");
  if (!["admin", "super_admin"].includes(body.data.role)) {
    try {
      await request("/auth/logout", { method: "POST" }, false);
    } catch {
      /* best-effort revocation */
    } finally {
      accessToken = "";
    }
    return null;
  }
  return body.data;
}

export function restoreSession() {
  restoreInFlight ??= performRestore().finally(() => {
    window.setTimeout(() => {
      restoreInFlight = null;
    }, 0);
  });
  return restoreInFlight;
}

export async function logout() {
  try {
    await request("/auth/logout", { method: "POST" });
  } finally {
    accessToken = "";
  }
}
