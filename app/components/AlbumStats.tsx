'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { Stats } from '@/lib/types';
import { desktop } from '../shared';

export function AlbumStats({
  albumId,
  stats,
  duplicateNames,
  childFilter,
  onSelectChild,
}: {
  albumId: string;
  stats: Stats | null;
  duplicateNames: Set<string>;
  childFilter: string;
  onSelectChild: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const processed = stats ? stats.totalPhotos - stats.unmarkedPhotos : 0;
  const percent = stats?.totalPhotos ? Math.floor((processed * 100) / stats.totalPhotos) : 0;
  const collapsible = desktop && (stats?.children.length ?? 0) > 16;
  const showAll = !collapsible || expanded || !!childFilter;

  return (
    <section className="statistics" aria-label="当前相册统计">
      <div className="stats-heading">
        <div className="stat-main">
          <span>班级孩子</span>
          <strong>
            {stats?.totalChildren ?? '—'}
            <small>人</small>
          </strong>
        </div>
        <div className="stat-main coverage">
          <span>已统计孩子</span>
          <strong>
            {stats?.coveredChildren ?? '—'}
            <small>/ {stats?.totalChildren ?? '—'} 人</small>
          </strong>
        </div>
        {desktop && stats && (
          <div className="album-progress" title="已标注姓名或标记无人的照片计入进度，不含垃圾箱">
            <span>
              已处理 {processed} / {stats.totalPhotos} 张
            </span>
            <strong>{percent}%</strong>
            <progress
              className="processing-bar"
              aria-label="相册处理进度"
              max={stats.totalPhotos || 1}
              value={processed}
            />
          </div>
        )}
        <div className="stats-description">
          <span>当前相册 · 不含垃圾箱</span>
          <p>点击姓名查看照片，数字随标注更新。</p>
        </div>
        <div className="stats-actions">
          {collapsible && !childFilter && (
            <button
              type="button"
              className="quiet-button stats-toggle"
              aria-expanded={showAll}
              onClick={() => setExpanded((value) => !value)}
            >
              {showAll ? '收起名单' : `展开全部 ${stats!.children.length} 人`}
            </button>
          )}
          <Link className="text-button" href={(desktop ? '/members?album=' : '/roster?album=') + albumId}>
            {desktop ? '管理相册' : '管理名单'}
          </Link>
        </div>
      </div>
      <div className={`child-stats ${collapsible && !showAll ? 'compact' : ''}`}>
        {stats?.children.map((child) => (
          <button
            key={child.id}
            className={`child-stat ${child.count ? 'has-photos' : 'no-photos'} ${
              childFilter === child.id ? 'filter-selected' : ''
            }`}
            aria-pressed={childFilter === child.id}
            onClick={() => onSelectChild(childFilter === child.id ? '' : child.id)}
          >
            <span>
              {duplicateNames.has(child.name) && child.group ? `${child.group} · ` : ''}
              {child.name}
            </span>
            <strong>{child.count}</strong>
          </button>
        ))}
      </div>
      {stats && stats.totalChildren === 0 && (
        <p className="muted">还没有启用的孩子，请先添加名单。</p>
      )}
    </section>
  );
}
