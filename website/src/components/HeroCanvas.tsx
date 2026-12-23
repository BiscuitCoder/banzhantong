'use client';

import { useState } from 'react';
import { CursorIcon } from './Icons';

interface Scene {
  id: string;
  label: string;
  shortLabel: string;
  fileTag: string;
  sizeLabel: string;
  cursorTag: string;
  commentAuthor: string;
  commentText: string;
  badgeText: string;
  title: string;
  subtitle: string;
  rows: { name: string; meta: string; status: string; active?: boolean }[];
}

const SCENES: Scene[] = [
  {
    id: 'classes',
    label: '班级管理',
    shortLabel: '班级',
    fileTag: 'classes-manager.app',
    sizeLabel: '1280 × 840',
    cursorTag: '小一班 · 28 人',
    commentAuthor: '王老师',
    commentText: '粘贴名单自动去重 ✓',
    badgeText: '班级与学生',
    title: '一次导入名单，跨相册复用',
    subtitle: '支持空格、换行、顿号批量粘贴，重名实时提醒。',
    rows: [
      { name: '林小雨', meta: 'linxiaoyu · 小一班', status: '已启用', active: true },
      { name: '陈明轩', meta: 'chenmingxuan · 小一班', status: '已启用' },
      { name: '周安琪', meta: 'zhouanqi · 小二班', status: '已启用' },
      { name: '李子涵', meta: 'lizihan · 小二班', status: '已启用' },
    ],
  },
  {
    id: 'tagging',
    label: '快速标注',
    shortLabel: '标注',
    fileTag: 'sports-day-042.jpg',
    sizeLabel: '4032 × 3024',
    cursorTag: '林小雨 · 已标记',
    commentAuthor: '快捷检索',
    commentText: '输入 lxy 秒选学生',
    badgeText: '拼音秒级检索',
    title: '合照也能多人一键标记',
    subtitle: '支持中文、全拼、首字母混搜，键盘方向键切换照片。',
    rows: [
      { name: '运动会接力合照.jpg', meta: '已标注 3 名学生', status: '已标记', active: true },
      { name: '操场集体热身.jpg', meta: '输入姓名或首字母添加', status: '待标记' },
      { name: '颁奖台合影.jpg', meta: '已标注 5 名学生', status: '已标记' },
      { name: '入场式队列.jpg', meta: '已标注 2 名学生', status: '已标记' },
    ],
  },
  {
    id: 'watermark',
    label: '一键去水印',
    shortLabel: '去水',
    fileTag: 'watermark-preview.png',
    sizeLabel: '2048 × 1536',
    cursorTag: '处理前后对比',
    commentAuthor: '本地修补',
    commentText: '保留原图与标注',
    badgeText: '内置去水印工具',
    title: '预览满意后再勾选替换',
    subtitle: '针对常见豆包角标水印做本地智能修复，可随时恢复原图。',
    rows: [
      { name: '校园手工课_08.jpg', meta: '检测到右下角水印', status: '已修复', active: true },
      { name: '春游合照_19.jpg', meta: '检测到右下角水印', status: '待确认' },
      { name: '美术作品展_03.jpg', meta: '无水印', status: '已跳过' },
      { name: '绘本角阅读_11.jpg', meta: '检测到右下角水印', status: '已修复' },
    ],
  },
  {
    id: 'export',
    label: '分类归档',
    shortLabel: '归档',
    fileTag: 'archive-2026-12/',
    sizeLabel: '共 186 张',
    cursorTag: '按学生分文件夹',
    commentAuthor: '导出完成',
    commentText: '自动打开归档目录',
    badgeText: '一键分发归档',
    title: '每位学生一份专属文件夹',
    subtitle: '合照自动复制到对应学生目录，并生成完整归档清单 JSON。',
    rows: [
      { name: '小一班 / 林小雨', meta: '16 张原图（含 6 张合照）', status: '已完成', active: true },
      { name: '小一班 / 陈明轩', meta: '12 张原图（含 4 张合照）', status: '已完成' },
      { name: '小二班 / 周安琪', meta: '19 张原图（含 7 张合照）', status: '已完成' },
      { name: '归档清单.json', meta: '含班级、学生与文件映射', status: '已生成' },
    ],
  },
];

export function HeroCanvas() {
  const [activeId, setActiveId] = useState<string>('tagging');
  const scene = SCENES.find((s) => s.id === activeId) ?? SCENES[0];

  return (
    <div className="hero-visual">
      <div className="canvas-file-tag"># {scene.fileTag}</div>

      <div className="canvas-frame">
        {/* 8 Figma-style resize handles */}
        <span className="handle handle-tl" aria-hidden="true" />
        <span className="handle handle-tc" aria-hidden="true" />
        <span className="handle handle-tr" aria-hidden="true" />
        <span className="handle handle-ml" aria-hidden="true" />
        <span className="handle handle-mr" aria-hidden="true" />
        <span className="handle handle-bl" aria-hidden="true" />
        <span className="handle handle-bc" aria-hidden="true" />
        <span className="handle handle-br" aria-hidden="true" />

        {/* Floating comment bubble (top-right, matching reference style) */}
        <div className="comment-bubble" aria-hidden="true">
          <div className="comment-meta">{scene.commentAuthor}</div>
          <div className="comment-text">{scene.commentText}</div>
          <span className="comment-author-pill">{scene.commentAuthor}</span>
        </div>

        {/* Simulated desktop workspace card */}
        <div className="mock-app-card">
          <div className="mock-app-top">
            <div className="mock-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <span className="mock-pill">{scene.badgeText}</span>
          </div>

          <div className="mock-hero-row">
            <div>
              <div className="mock-title">{scene.title}</div>
              <p className="mock-subtitle">{scene.subtitle}</p>
            </div>
          </div>

          <div className="mock-photo-strip" aria-hidden="true">
            <div className="mock-thumb thumb-a">
              <span className="thumb-tag">林小雨</span>
            </div>
            <div className="mock-thumb thumb-b">
              <span className="thumb-tag">陈明轩</span>
            </div>
            <div className="mock-thumb thumb-c">
              <span className="thumb-tag">+2</span>
            </div>
          </div>

          <ul className="mock-list">
            {scene.rows.map((row) => (
              <li key={row.name} className={row.active ? 'is-active' : undefined}>
                <div className="mock-row-main">
                  <span className="mock-row-name">{row.name}</span>
                  <span className="mock-row-meta">{row.meta}</span>
                </div>
                <span className="mock-row-status">{row.status}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Floating lime cursor badge */}
        <div className="cursor-tag" aria-hidden="true">
          <CursorIcon size={14} />
          <span>{scene.cursorTag}</span>
        </div>

        {/* Bottom-right lime dimension badge */}
        <div className="dimension-badge" aria-hidden="true">
          {scene.sizeLabel}
        </div>
      </div>

      {/* Floating pill toolbar (matching bottom toolbar in reference) */}
      <div className="canvas-toolbar" role="tablist" aria-label="切换功能预览">
        {SCENES.map((item) => {
          const isActive = item.id === scene.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`toolbar-tab ${isActive ? 'is-active' : ''}`}
              onClick={() => setActiveId(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
