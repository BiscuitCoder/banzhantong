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
    version: '2.0.1',
    date: '2026-12-23',
    summary: '优化班级管理、照片标注和导出记录。',
    items: [
      { type: 'perf', text: '统一使用“学生”称呼，支持在名单中直接编辑和删除学生。' },
      { type: 'fix', text: '修复窄窗口下班级名称和人数不显示的问题。' },
      { type: 'perf', text: '新建相册后直接进入空相册，展开照片时再显示文件名和 ID。' },
      { type: 'perf', text: '添加学生的弹窗固定在按钮下方，按班级分组并按姓名拼音降序排列。' },
    ],
  },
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
