import { getVersion } from '@tauri-apps/api/app';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { api } from '../app/shared';
import pkg from '../package.json';

export type { Update };
export type AppUpdate = Pick<Update, 'version' | 'date' | 'body' | 'downloadAndInstall'>;

export const WEBSITE_URL = 'https://f.kkobj.xyz';
export const GITHUB_URL = 'https://github.com/BiscuitCoder/zhaopianfenfen';
export const RELEASES_URL = GITHUB_URL + '/releases';
export const SUPPORT_EMAIL = 'uunemail@qq.com';

export async function openExternalUrl(url: string): Promise<void> {
  try {
    await api('external/open', { url });
  } catch {
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }
}

export async function getAppVersion(): Promise<string> {
  try {
    const version = await getVersion();
    if (typeof version === 'string' && version.trim()) return version.trim();
  } catch {
    // Fallback to bundled package.json version outside Tauri or in mocked IPC environments.
  }
  return pkg.version;
}

export async function checkAppUpdate(): Promise<Update | null> {
  try {
    return await check();
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    if (/network|dns|timeout|connect|reqwest|error sending request/i.test(raw)) {
      throw new Error('无法连接到更新服务器，请检查网络连接后重试。');
    }
    throw new Error(raw ? `检查更新失败：${raw}` : '检查更新失败，请稍后重试。');
  }
}

export async function restartApp(): Promise<void> {
  await relaunch();
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
