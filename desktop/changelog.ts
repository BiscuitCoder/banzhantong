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

export const CHANGELOG_LABELS: Record<ChangelogItemType, string> = {
  feat: '新增',
  fix: '修复',
  perf: '优化',
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.0.0',
    date: '2026-12-23',
    summary: '班照通桌面版正式发布，支持本地高速图库管理与在线自动更新。',
    items: [
      { type: 'feat', text: '新增 Tauri v2 桌面端与本地 SQLite 图库，支持 Windows 与 macOS 跨平台安装包。' },
      { type: 'feat', text: '新增在线检查更新、下载进度展示、一键重启升级及更新日志弹窗。' },
      { type: 'feat', text: '新增图片去水印工具与照片网格键盘快捷导航。' },
      { type: 'perf', text: '优化照片网格渲染性能与懒加载体验，重绘界面交互状态。' },
    ],
  },
];
