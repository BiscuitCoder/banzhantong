import { getAppVersion, WEBSITE_URL } from './updater';

export type AnnouncementTone = 'update' | 'info' | 'warning';

export interface AnnouncementItem {
  id: string;
  enabled?: boolean;
  badge?: string;
  tone?: AnnouncementTone;
  title?: string;
  date?: string;
  content: string;
  /** Hide this item from the Settings "历史公告" modal when true */
  hiddenInHistory?: boolean;
  /** Inclusive lower bound: currentVersion >= minVersion */
  minVersion?: string;
  /** Inclusive upper bound: currentVersion <= maxVersion */
  maxVersion?: string;
  /** Exclusive lower bound: currentVersion > gtVersion */
  gtVersion?: string;
  /** Exclusive upper bound: currentVersion < ltVersion */
  ltVersion?: string;
  /** External URL (https://...) or internal route (/settings, /exports, etc.) */
  link?: string;
  linkText?: string;
  dismissible?: boolean;
}

export interface AnnouncementConfig {
  enabled: boolean;
  items: AnnouncementItem[];
}

export const ANNOUNCEMENT_URL = `${WEBSITE_URL}/notice.json`;

const DISMISSED_STORAGE_KEY = 'zpf.dismissedAnnouncements';

function parseSemver(version: string): number[] {
  const cleaned = version.trim().replace(/^[vV]/, '').split('-')[0].split('+')[0];
  if (!cleaned) return [];
  return cleaned.split('.').map((part) => {
    const n = Number.parseInt(part, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va !== vb) return va > vb ? 1 : -1;
  }
  return 0;
}

export function matchesVersionRule(currentVersion: string, item: AnnouncementItem): boolean {
  if (item.minVersion && compareSemver(currentVersion, item.minVersion) < 0) return false;
  if (item.maxVersion && compareSemver(currentVersion, item.maxVersion) > 0) return false;
  if (item.gtVersion && compareSemver(currentVersion, item.gtVersion) <= 0) return false;
  if (item.ltVersion && compareSemver(currentVersion, item.ltVersion) >= 0) return false;
  return true;
}

export function selectActiveAnnouncement(
  config: AnnouncementConfig,
  currentVersion: string,
  dismissedIds?: Set<string>,
): AnnouncementItem | null {
  if (!config || !config.enabled || !Array.isArray(config.items)) return null;
  for (const item of config.items) {
    if (!item || item.enabled === false) continue;
    if (typeof item.content !== 'string' || item.content.trim().length === 0) continue;
    if (dismissedIds?.has(item.id)) continue;
    if (!matchesVersionRule(currentVersion, item)) continue;
    return item;
  }
  return null;
}

export function getDismissedAnnouncementIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

export function dismissAnnouncement(id: string): void {
  if (!id) return;
  try {
    const next = getDismissedAnnouncementIds();
    next.add(id);
    window.localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify([...next]));
  } catch {
    // Ignore storage quota or sandbox restrictions.
  }
}

export async function fetchActiveAnnouncement(): Promise<AnnouncementItem | null> {
  const currentVersion = await getAppVersion();
  try {
    const response = await fetch(ANNOUNCEMENT_URL, { cache: 'no-store' });
    if (!response.ok) return null;
    const config = (await response.json()) as AnnouncementConfig;
    return selectActiveAnnouncement(config, currentVersion, getDismissedAnnouncementIds());
  } catch {
    return null;
  }
}

export async function fetchAnnouncementHistory(): Promise<AnnouncementItem[]> {
  try {
    const response = await fetch(ANNOUNCEMENT_URL, { cache: 'no-store' });
    if (!response.ok) return [];
    const config = (await response.json()) as AnnouncementConfig;
    if (!config || !Array.isArray(config.items)) return [];
    return config.items.filter(
      (item) =>
        item &&
        !item.hiddenInHistory &&
        typeof item.content === 'string' &&
        item.content.trim().length > 0,
    );
  } catch {
    return [];
  }
}
