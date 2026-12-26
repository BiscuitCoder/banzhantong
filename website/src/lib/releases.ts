import { version } from '../../public/latest.json';
import rawReleases from '@/data/releases.json';

export type ChangelogItemType = 'feat' | 'fix' | 'perf';

export interface ChangelogItem {
  type: ChangelogItemType;
  text: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  summary: string;
  items: ChangelogItem[];
}

export interface DownloadEntry {
  id: 'macos-arm64' | 'macos-x64' | 'windows-x64' | string;
  label: string;
  arch: string;
  requirement: string;
  filename: string;
  sitePath: string;
  sizeBytes: number;
  githubUrl: string;
}

export interface ReleaseMeta {
  version: string;
  releasedAt: string;
  siteUrl: string;
  githubUrl: string;
  releasesUrl: string;
  supportEmail: string;
  downloads: DownloadEntry[];
  changelog: ChangelogEntry[];
}

export const CHANGELOG_LABELS: Record<ChangelogItemType, string> = {
  feat: '新增',
  fix: '修复',
  perf: '优化',
};

// A desktop version may be prepared before all installers are published.
const publishedIndex = rawReleases.changelog.findIndex(entry => entry.version === version);
const changelog = rawReleases.changelog.slice(Math.max(0, publishedIndex));
export const RELEASE_META = {
  ...rawReleases,
  version,
  releasedAt: changelog[0]?.date ?? rawReleases.releasedAt,
  changelog,
} as ReleaseMeta;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const FAQ_ITEMS = [
  {
    q: '照片分分会上传我的照片到服务器吗？',
    a: '不会。照片分分是纯本地运行的桌面软件，打开文件夹时只读取本地路径索引，原图不会上传到任何云端服务器，也没有账号体系，充分保护个人隐私。',
  },
  {
    q: '支持哪些电脑系统？如何安装？',
    a: '目前支持 macOS 11.0 及以上（分别提供 Apple Silicon M 系列与 Intel 版本 DMG 安装包）以及 Windows 10 / 11 64 位（NSIS 安装包）。Mac 用户打开 DMG 后拖入「应用程序」，再双击启动。当前版本未经 Apple 公证，首次打开可能需要按下载区的说明手动放行。',
  },
  {
    q: '以后有新版本怎么更新？',
    a: '软件内置签名验证的在线自动更新，优先从官网 f.kkobj.xyz 高速拉取，并保留 GitHub Releases 作为备用源。打开「系统设置 → 检查更新」即可下载并一键重启升级，所有相册和标注数据会完整保留。',
  },
  {
    q: '同一张照片可以同时打多个标签吗？导出会怎样归档？',
    a: '完全可以。每张照片支持添加任意多个标签（如人物、商品品类、拍摄模式、设备编号等，支持关键词、拼音或首字母快速搜索）。点击「导出相册」时，会自动按标签组和标签生成独立文件夹，多标签照片会自动归入每个对应的标签目录中。',
  },
];
