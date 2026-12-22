import { gateway } from './session';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Query = Record<string, string | number | undefined | null>;

function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const qs = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await gateway.request(method, path, body === undefined ? null : JSON.stringify(body));
  if (res.status < 200 || res.status >= 300) {
    throw new ApiError(res.status, res.errorMessage ?? `Error HTTP ${res.status}`);
  }
  return (res.body ? JSON.parse(res.body) : undefined) as T;
}

export const api = {
  get: <T,>(path: string, query?: Query) => request<T>('GET', withQuery(path, query)),
  post: <T,>(path: string, body?: unknown, query?: Query) => request<T>('POST', withQuery(path, query), body ?? {}),
  patch: <T,>(path: string, body: unknown) => request<T>('PATCH', path, body),
  put: <T,>(path: string, body: unknown) => request<T>('PUT', path, body),
  /** Baja un archivo con la sesión del usuario y lo guarda con ese nombre. */
  download: async (path: string, filename: string, type: string) => {
    const res = await gateway.download(path);
    if (res.status < 200 || res.status >= 300) throw new ApiError(res.status, res.errorMessage ?? `Error HTTP ${res.status}`);
    const bytes = Uint8Array.from(atob(res.body), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  del: <T,>(path: string) => request<T>('DELETE', path),
};

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Error inesperado');
