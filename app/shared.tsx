import { invoke } from '@tauri-apps/api/core';

export const desktop = !!process.env.NEXT_PUBLIC_DESKTOP;

export async function api<T>(url: string, body?: unknown, method = 'POST'): Promise<T> {
  if (desktop) {
    try {
      return await invoke<T>('album', { url, method: body === undefined ? 'GET' : method, body: body ?? null });
    } catch (error) { throw new Error(String(error)); }
  }
  const response = await fetch(`/api/${url}`, body === undefined ? { cache: 'no-store' } : {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '操作失败，请重试。');
  return result;
}

export function Icon({ name, size = 18 }: { name: 'grid' | 'people' | 'plus' | 'check' | 'search' | 'trash' | 'expand' | 'folder' | 'close' | 'mail' | 'rotate'; size?: number }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    people: <><circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5"/></>,
    plus: <path d="M12 5v14M5 12h14"/>, check: <path d="m5 12 4 4L19 6"/>,
    search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></>,
    expand: <><path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/></>,
    folder: <path d="M3 7V4h6l3 3h9v13H3Z"/>, close: <path d="m6 6 12 12M18 6 6 18"/>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></>,
    rotate: <><path d="M20 7V2m0 5h-5M20 7a9 9 0 1 0 1 8"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
