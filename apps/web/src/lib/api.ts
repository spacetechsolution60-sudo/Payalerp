const API_BASE = import.meta.env.VITE_API_URL || "/api/v1";

const clientCache = new Map<string, unknown>();

export function getCachedValue<T>(path: string): T | null {
  return (clientCache.get(path) as T | undefined) ?? null;
}

export function clearClientCache(prefix?: string) {
  if (!prefix) {
    clientCache.clear();
    return;
  }
  for (const key of clientCache.keys()) {
    if (key.startsWith(prefix)) clientCache.delete(key);
  }
}

export function getToken(): string | null {
  return localStorage.getItem("payalerp_token");
}

export function setToken(token: string | null) {
  if (token) {
    localStorage.setItem("payalerp_token", token);
  } else {
    localStorage.removeItem("payalerp_token");
    clientCache.clear();
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const method = (options.method || "GET").toUpperCase();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && !path.includes("/auth/login")) {
    setToken(null);
    window.dispatchEvent(new Event("payalerp:unauthorized"));
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }

  if (method === "GET") {
    clientCache.set(path, data);
  } else {
    clientCache.clear();
  }

  return data as T;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}
