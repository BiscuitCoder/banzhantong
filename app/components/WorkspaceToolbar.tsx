'use client';

import type { RefObject } from 'react';
import type { Child, Filter, ImportResult, Stats } from '@/lib/types';
import { desktop, Icon, Select } from '../shared';
import { ChildPicker } from './ChildPicker';

export function WorkspaceToolbar({
  stats,
  filter,
  onFilterChange,
  opening,
  onAddPhotos,
  uploadInput,
  uploading,
  upload,
  onUploadFiles,
  mode,
  onModeChange,
  children,
  selectedChild,
  onSelectChild,
  childFilter,
  onClearChildFilter,
  formats,
  format,
  onFormatChange,
  total,
}: {
  stats: Stats | null;
  filter: Filter;
  onFilterChange: (filter: Filter) => void;
  opening: boolean;
  onAddPhotos: (action: string) => void;
  uploadInput: RefObject<HTMLInputElement | null>;
  uploading: boolean;
  upload: (ImportResult & { completed: number; total: number }) | null;
  onUploadFiles: (files: File[]) => void;
  mode: 'individual' | 'child';
  onModeChange: (mode: 'individual' | 'child') => void;
  children: Child[];
  selectedChild: string;
  onSelectChild: (id: string) => void;
  childFilter: string;
  onClearChildFilter: () => void;
  formats: string[];
  format: string;
  onFormatChange: (format: string) => void;
  total: number;
}) {
  const formatOptions = formats.map(value => ({ value, label: value.toUpperCase() }));
  // Keep the active filter visible even when another filter leaves no matches.
  if (format && !formats.includes(format)) formatOptions.push({ value: format, label: format.toUpperCase() });
  const tabs: { key: Filter; label: string; count?: number }[] = [
    { key: 'all', label: '全部照片', count: stats?.totalPhotos },
    { key: 'unmarked', label: '未标注', count: stats?.unmarkedPhotos },
    { key: 'bound', label: '已标注', count: stats?.boundPhotos },
    { key: 'empty', label: '已检查无标签', count: stats?.emptyPhotos },
    { key: 'trash', label: '垃圾箱', count: stats?.trashPhotos },
  ];

  return (
    <section className="workspace-controls">
      <div className="filter-tabs" aria-label="照片状态">
        <div className="segmented filter-tab-group">
          {tabs.filter((tab) => tab.key !== 'empty' || tab.count || filter === 'empty').map((tab) => (
            <div className="filter-tab-item" key={tab.key}>
              <button
                className={filter === tab.key ? 'active' : ''}
                onClick={() => onFilterChange(tab.key)}
              >
                {tab.label}
                <span>{tab.count ?? '—'}</span>
              </button>
            </div>
          ))}
        </div>
        {desktop ? (
          <div className="actions">
            <button className="upload-button" disabled={opening} onClick={() => onAddPhotos('folder')}>
              {opening ? '正在扫描文件' : '打开文件夹'}
            </button>
            <button className="quiet-button" disabled={opening} onClick={() => onAddPhotos('files')}>
              选择照片
            </button>
            <button className="text-button" disabled={opening} onClick={() => onAddPhotos('refresh')}>
              <Icon name="rotate" size={15} />
              刷新
            </button>
          </div>
        ) : (
          <>
            <button
              className="upload-button"
              onClick={() => uploadInput.current?.click()}
              disabled={uploading}
            >
              <Icon name="plus" size={14} />
              {uploading ? `上传中 ${upload?.completed}/${upload?.total}` : '上传照片'}
            </button>
            <input
              ref={uploadInput}
              type="file"
              hidden
              multiple
              accept="image/jpeg,image/png,image/webp"
              aria-label="选择上传照片"
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files || []);
                event.currentTarget.value = '';
                onUploadFiles(files);
              }}
            />
          </>
        )}
      </div>
      {upload && (
        <div className="upload-status" role="status">
          {uploading
            ? `正在上传 ${upload.completed} / ${upload.total} 张`
            : `上传完成：新增 ${upload.added} 张 · 重复 ${upload.existing} 张 · 失败 ${upload.failures.length} 张`}
          <span>自动命名：日期 + 照片 ID</span>
          {upload.failures.length > 0 && (
            <details>
              <summary>查看失败照片</summary>
              {upload.failures.map((item, i) => (
                <p key={i}>
                  {item.file}：{item.error}
                </p>
              ))}
            </details>
          )}
        </div>
      )}
      <div className="annotation-toolbar">
        <Select
          size="sm"
          label="文件格式"
          value={format}
          options={[{ value: '', label: '全部格式' }, ...formatOptions]}
          disabled={!formatOptions.length}
          onChange={onFormatChange}
        />
        {!desktop && (
          <div className="segmented">
            <button
              className={mode === 'individual' ? 'active' : ''}
              onClick={() => onModeChange('individual')}
            >
              逐张标注
            </button>
            <button
              className={mode === 'child' ? 'active' : ''}
              onClick={() => onModeChange('child')}
            >
              按标签连续标注
            </button>
          </div>
        )}
        {!desktop && mode === 'child' && (
          <>
            <ChildPicker
              children={children}
              selected={selectedChild ? [selectedChild] : []}
              single
              label="选择一个标签"
              onToggle={onSelectChild}
            />
            <span className="toolbar-tip">
              {selectedChild ? '点照片添加，再点取消' : '选好标签，再连续点照片'}
            </span>
          </>
        )}
        <div className="toolbar-right">
          {childFilter && (
            <button className="filter-chip" onClick={onClearChildFilter}>
              {children.find((c) => c.id === childFilter)?.name}
              <Icon name="close" size={13} />
            </button>
          )}
          <span>
            {total} {desktop ? '个文件' : '张照片'}
            {mode === 'individual' && filter !== 'trash' && (
              <span className="toolbar-tip">（方向键选择照片 · Enter 打开标签列表）</span>
            )}
          </span>
        </div>
      </div>
    </section>
  );
}
