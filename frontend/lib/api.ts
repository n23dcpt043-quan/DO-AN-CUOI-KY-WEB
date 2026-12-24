export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const STORAGE_KEY = "datve.session";

export interface Session {
  accessToken: string;
  refreshToken: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: any,
  ) {
    super(message);
  }
}

// Luu y bao mat: token luu o localStorage (don gian cho do an). Production nen dung cookie httpOnly.
export function getSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
export function setSession(s: Session | null) {
  if (typeof window === "undefined") return;
  if (s) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  else window.localStorage.removeItem(STORAGE_KEY);
}

let refreshing: Promise<boolean> | null = null;
async function tryRefresh(): Promise<boolean> {
  const s = getSession();
  if (!s) return false;
  // Dung chung mot lan refresh khi nhieu request cung nhan 401 (refresh token chi dung duoc mot lan).
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${API_URL}/api/auth/refresh`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken: s.refreshToken }) });
      if (!res.ok) {
        setSession(null);
        return false;
      }
      const data = await res.json();
      setSession({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

async function request(path: string, init: RequestInit & { auth?: boolean }, retry = true): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const s = init.auth === false ? null : getSession();
  if (s) headers.set("Authorization", `Bearer ${s.accessToken}`);
  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (res.status === 401 && s && retry && (await tryRefresh())) return request(path, init, false);
  return res;
}

async function toError(res: Response): Promise<ApiError> {
  const body: any = await res.json().catch(() => null);
  return new ApiError(res.status, body?.error?.code ?? "HTTP_ERROR", body?.error?.message ?? `Loi ${res.status}`, body?.error?.details);
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const init: RequestInit & { auth?: boolean } = { method: opts.method ?? "GET" };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  if (opts.auth !== undefined) init.auth = opts.auth;
  let res: Response;
  try {
    res = await request(path, init);
  } catch {
    throw new ApiError(0, "NETWORK", "Khong ket noi duoc may chu. Kiem tra backend dang chay.");
  }
  if (!res.ok) throw await toError(res);
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

/** Tai file (PDF/CSV) co kem token, roi kich hoat tai xuong tren trinh duyet. */
export async function download(path: string, fallbackName: string) {
  const res = await request(path, {});
  if (!res.ok) throw await toError(res);
  const blob = await res.blob();
  const cd = res.headers.get("Content-Disposition") ?? "";
  const name = /filename="([^"]+)"/.exec(cd)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : e instanceof Error ? e.message : "Da xay ra loi");
