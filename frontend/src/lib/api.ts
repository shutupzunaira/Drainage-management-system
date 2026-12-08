/**
 * Thin fetch client for the Flask API.
 *
 * - Cookies carry the JWTs (httpOnly), so every request uses credentials: "include".
 * - Mutations send X-CSRF-TOKEN (double-submit). Same-origin (proxy) mode reads the
 *   csrf_access_token cookie; cross-origin mode falls back to the value the API returns
 *   from login / refresh / me.
 * - A 401 triggers one silent refresh, then the request is retried once.
 */

const ORIGIN = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
export const API_BASE = `${ORIGIN}/api/v1`;

let csrfAccess: string | null = null;
export function setCsrfToken(token: string | null | undefined) {
  if (token) csrfAccess = token;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=")[1]) : null;
}

function csrfHeader(): Record<string, string> {
  const token = readCookie("csrf_access_token") ?? csrfAccess;
  return token ? { "X-CSRF-TOKEN": token } : {};
}

export class ApiError extends Error {
  status: number;
  code?: string;
  errors?: Record<string, string[] | Record<string, string[]>>;
  constructor(status: number, message: string, code?: string, errors?: ApiError["errors"]) {
    super(message);
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
  get isNetwork() {
    return this.status === 0;
  }
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    const walk = (obj: unknown) => {
      if (!obj || typeof obj !== "object") return;
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (Array.isArray(v) && typeof v[0] === "string") out[k] = v[0];
        else walk(v);
      }
    };
    walk(this.errors);
    return out;
  }
}

async function toApiError(res: Response): Promise<ApiError> {
  let body: { message?: string; error?: string; errors?: ApiError["errors"] } = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON error */
  }
  const fallback = res.status >= 500 ? "The server had a problem. Please try again." : `Request failed (${res.status}).`;
  return new ApiError(res.status, body.message ?? fallback, body.error, body.errors);
}

let refreshing: Promise<boolean> | null = null;
export const AUTH_EXPIRED_EVENT = "aquatrace:auth-expired";

export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = fetch(`${API_BASE}/auth/refresh`, { method: "POST", credentials: "include" })
      .then(async (res) => {
        if (!res.ok) return false;
        const data = await res.json();
        setCsrfToken(data?.csrf?.access);
        return true;
      })
      .catch(() => false)
      .finally(() => {
        setTimeout(() => (refreshing = null), 0);
      });
  }
  return refreshing;
}

const NO_REFRESH = ["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"];

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  json?: unknown;
  form?: FormData;
  query?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
  raw?: boolean;
}

function buildUrl(path: string, query?: RequestOptions["query"]) {
  const url = new URL(`${API_BASE}${path}`, window.location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
    }
  }
  return ORIGIN ? url.toString() : url.pathname + url.search;
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const method = opts.method ?? (opts.json !== undefined || opts.form ? "POST" : "GET");
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET") Object.assign(headers, csrfHeader());
  let body: BodyInit | undefined;
  if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  } else if (opts.form) {
    body = opts.form;
  }

  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method,
      headers,
      body,
      credentials: "include",
      signal: opts.signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError(0, "You appear to be offline. Check your connection.", "network");
  }

  if (res.status === 401 && !retried && !NO_REFRESH.some((p) => path.startsWith(p))) {
    if (await refreshSession()) return api<T>(path, opts, true);
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  }
  if (!res.ok) throw await toApiError(res);
  if (opts.raw) return res as unknown as T;
  if (res.status === 204) return undefined as T;
  const type = res.headers.get("content-type") ?? "";
  return (type.includes("application/json") ? res.json() : res.text()) as Promise<T>;
}

/** Multipart upload with progress (XHR — fetch has no upload progress). */
export function uploadForm<T>(
  path: string,
  form: FormData,
  onProgress?: (fraction: number) => void,
  retried = false,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", buildUrl(path));
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    for (const [k, v] of Object.entries(csrfHeader())) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new ApiError(0, "You appear to be offline. Check your connection.", "network"));
    xhr.ontimeout = xhr.onerror;
    xhr.onload = async () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        /* ignore */
      }
      if (xhr.status === 401 && !retried) {
        if (await refreshSession()) {
          uploadForm<T>(path, form, onProgress, true).then(resolve, reject);
          return;
        }
        window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1);
        resolve(data as T);
      } else {
        reject(
          new ApiError(
            xhr.status,
            (data.message as string) ?? `Upload failed (${xhr.status}).`,
            data.error as string | undefined,
            data.errors as ApiError["errors"],
          ),
        );
      }
    };
    xhr.timeout = 60_000;
    xhr.send(form);
  });
}

export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${ORIGIN}${path}`;
}

export function qrUrl(siteId: string, ext: "svg" | "png" = "svg", download = false) {
  return `${API_BASE}/sites/${siteId}/qr.${ext}${download ? "?download=1" : ""}`;
}

export async function downloadFile(path: string, query: RequestOptions["query"], fallbackName: string) {
  const res = await api<Response>(path, { query, raw: true });
  const blob = await res.blob();
  const disposition = res.headers.get("content-disposition") ?? "";
  const name = /filename="?([^"]+)"?/.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
