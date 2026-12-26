'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { Stats } from '@/lib/types';
import { desktop, Icon } from '../shared';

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
          <span>标签总数</span>
          <strong>
            {stats?.totalChildren ?? '—'}
            <small>个</small>
          </strong>
        </div>
        <div className="stat-main coverage">
          <span>已使用标签</span>
          <strong>
            {stats?.coveredChildren ?? '—'}
            <small>/ {stats?.totalChildren ?? '—'} 个</small>
          </strong>
        </div>
        {desktop && stats && (
          <div className="album-progress" title="已处理照片占相册照片的比例，不含垃圾箱">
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
          <p>点击标签查看照片，数字随标注更新。</p>
        </div>
        <div className="stats-actions">
          <Link className="text-button" href={(desktop ? '/members?album=' : '/roster?album=') + albumId}>
            {desktop ? '管理相册' : '管理标签'}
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
      {collapsible && !childFilter && (
        <button
          type="button"
          className={`stats-expand-bar ${showAll ? 'is-expanded' : ''}`}
          aria-expanded={showAll}
          onClick={() => setExpanded((value) => !value)}
        >
          <span>{showAll ? '收起标签' : `显示全部 ${stats!.children.length} 个`}</span>
          <Icon name="down" size={14} />
        </button>
      )}
      {stats && stats.totalChildren === 0 && (
        <p className="muted">还没有启用的标签，请先添加标签。</p>
      )}
    </section>
  );
}
