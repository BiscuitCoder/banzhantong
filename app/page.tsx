'use client';

import { FeedbackDialog } from './feedback-dialog';
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import type { Child, ExportJob, Filter, ImportResult, PhotoList } from '@/lib/types';
import { api, desktop, Icon } from './shared';
import { PhotoCard } from './photo-card';
import { AlbumStats } from './components/AlbumStats';
import { WorkspaceToolbar } from './components/WorkspaceToolbar';
import { EmptyState } from './components/EmptyState';
import { LoadingState } from './components/LoadingState';
import { useGridNavigation } from './hooks/useGridNavigation';
import { useWorkspace } from './workspace';

export default function Home() {
  const { albumId, loading } = useWorkspace();
  if (loading) return <LoadingState variant="grid" label="正在加载相册…" />;
  return <AlbumPage key={albumId} />;
}

function AlbumPage() {
  const { album, albumId, children, stats, loadCatalog, refreshStats } = useWorkspace();
  const [data, setData] = useState<PhotoList>({ photos: [], total: 0 });
  const [filter, setFilter] = useState<Filter>('all');
  const [childFilter, setChildFilter] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [mode, setMode] = useState<'individual' | 'child'>('individual');
  const [selectedChild, setSelectedChild] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [upload, setUpload] = useState<(ImportResult & { completed: number; total: number }) | null>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const [job, setJob] = useState<ExportJob | null>(null);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<{ title: string; path?: string } | null>(null);
  const [opening, setOpening] = useState(false);
  const [visibleCount, setVisibleCount] = useState(48);
  const [, startTransition] = useTransition();
  const grid = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useGridNavigation(grid);

  useEffect(() => {
    setVisibleCount(48);
  }, [albumId, filter, childFilter, reloadTick]);

  const totalLoaded = data.photos.length;
  useEffect(() => {
    if (!desktop || visibleCount >= totalLoaded) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((n) => Math.min(totalLoaded, n + 48));
        }
      },
      { rootMargin: '600px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visibleCount, totalLoaded]);

  // Stabilize roster reference so tagging one photo (which updates child.count)
  // doesn't re-render every other PhotoCard in the grid.
  const rosterKey = useMemo(
    () =>
      children
        .map((c) => `${c.id}:${c.name}:${c.active ? 1 : 0}:${c.group ?? ''}`)
        .join('|'),
    [children],
  );
  const rosterChildrenRef = useRef<Child[]>(children);
  const rosterKeyRef = useRef('');
  if (rosterKeyRef.current !== rosterKey) {
    rosterKeyRef.current = rosterKey;
    rosterChildrenRef.current = children;
  }
  const rosterChildren = rosterChildrenRef.current;

  const childMap = useMemo(() => new Map(rosterChildren.map((c) => [c.id, c])), [rosterChildren]);
  const duplicateNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of rosterChildren) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
    const dups = new Set<string>();
    for (const [name, count] of counts) if (count > 1) dups.add(name);
    return dups;
  }, [rosterChildren]);

  const handleFilterChange = useCallback(
    (next: Filter) => startTransition(() => setFilter(next)),
    [startTransition],
  );
  const handleChildFilterChange = useCallback(
    (next: string) => startTransition(() => setChildFilter(next)),
    [startTransition],
  );

  const querySequence = useRef(0);
  const refresh = useCallback(async () => {
    if (!albumId) return;
    const sequence = ++querySequence.current;
    try {
      const photos = await api<PhotoList>(`albums/${albumId}/photos?filter=${filter}&child=${childFilter}`);
      if (sequence !== querySequence.current) return;
      setData(photos);
      setError('');
    } catch (error) {
      if (sequence === querySequence.current) setError((error as Error).message);
    } finally {
      if (sequence === querySequence.current) setLoading(false);
    }
  }, [albumId, filter, childFilter, reloadTick]);

  useEffect(() => {
    if (albumId) {
      setLoading(true);
      void refresh();
    }
  }, [refresh, albumId]);

  useEffect(() => {
    if (!albumId) return;
    let cancelled = false;
    setJob(null);
    api<ExportJob | null>(`albums/${albumId}/export`)
      .then((j) => {
        if (!cancelled) setJob(j);
      })
      .catch((e) => setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [albumId]);

  useEffect(() => {
    if (!job || job.status !== 'running') return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      api<ExportJob>(`exports/${job.id}`)
        .then((j) => {
          if (cancelled) return;
          setJob(j);
          if (j.status !== 'running') {
            setToast({
              title: j.status === 'done' ? '姓名归档已生成' : '归档未全部完成',
              path: j.path,
            });
          }
        })
        .catch((e) => {
          if (!cancelled) setError(e.message);
        });
    }, 600);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [job?.id, job?.status]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const onSaved = useCallback(() => {
    refreshStats();
    void refresh();
  }, [refreshStats, refresh]);

  const onDeleted = useCallback(() => {
    void loadCatalog();
    void refresh();
  }, [loadCatalog, refresh]);

  async function doExport() {
    setExporting(true);
    setError('');
    try {
      const result = await api<ExportJob | null>(`albums/${albumId}/export`, {});
      if (!result) return;
      setJob(result);
      if (result.status === 'done') {
        setToast({ title: '姓名归档已生成', path: result.path });
        if (desktop) {
          await api(`exports/${result.id}/open`, {}).catch((e) =>
            setError('已导出，但无法打开文件夹。' + e.message),
          );
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  }

  async function doUpload(files: File[]) {
    if (!files.length || !albumId) return;
    const summary = {
      albumId,
      added: 0,
      existing: 0,
      failures: [] as ImportResult['failures'],
      completed: 0,
      total: files.length,
    };
    setUpload({ ...summary });
    setFilter('all');
    setChildFilter('');
    for (const file of files) {
      try {
        const form = new FormData();
        form.append('photos', file);
        const response = await fetch(`/api/albums/${summary.albumId}/uploads`, { method: 'POST', body: form });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || '上传失败，请重试。');
        summary.added += result.added;
        summary.existing += result.existing;
        summary.failures.push(...result.failures);
      } catch (error) {
        summary.failures.push({ file: file.name, error: String(error) });
      }
      summary.completed++;
      setUpload({ ...summary, failures: [...summary.failures] });
    }
    try {
      await loadCatalog();
      setReloadTick((n) => n + 1);
    } catch (error) {
      setError((error as Error).message);
    }
  }

  async function addPhotos(action: string) {
    setOpening(true);
    try {
      const result = await api<ImportResult | null>(`albums/${albumId}/${action}`, {});
      if (!result) return;
      setFilter('all');
      setChildFilter('');
      if (result.failures.length) setError(result.failures.map((f) => f.file + ' ' + f.error).join('\n'));
      await loadCatalog();
      setReloadTick((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOpening(false);
    }
  }

  const uploading = !!upload && upload.completed < upload.total;
  const activeSelectedChild =
    !desktop && mode === 'child' && childMap.get(selectedChild)?.active ? selectedChild : '';

  if (desktop && !albumId) {
    return (
      <EmptyState
        icon="folder"
        title="还没有相册"
        description="先创建班级名单或新建一个相册来开始整理照片。"
        action={
          <>
            <Link className="quiet-button" href="/classes">
              班级管理
            </Link>
            <Link className="primary-button" href="/import">
              新建相册
            </Link>
          </>
        }
      />
    );
  }

  return (
    <>
      {error && (
        <FeedbackDialog
          title="相册操作失败"
          message={error}
          action="重新加载"
          onClose={(retry) => {
            setError('');
            if (retry) void refresh();
          }}
        />
      )}
      <section className="page-heading">
        <div>
          <p className="eyebrow">我们的班级 · PHOTO COLLECTION</p>
          <h1>{album?.name || '班级里的小小瞬间'}</h1>
          <p>认出每一张笑脸，把回忆送到每位学生手中。</p>
        </div>
        <button
          className="primary-button"
          disabled={!albumId || exporting || job?.status === 'running'}
          onClick={() => void doExport()}
        >
          <Icon name="folder" size={17} />
          {exporting || job?.status === 'running' ? '正在生成归档…' : desktop ? '导出相册' : '生成姓名归档'}
        </button>
      </section>
      {albumId && (
        <AlbumStats
          albumId={albumId}
          stats={stats}
          duplicateNames={duplicateNames}
          childFilter={childFilter}
          onSelectChild={handleChildFilterChange}
        />
      )}
      {job && job.status !== 'done' && (
        <section className={`export-result ${job.status}`} aria-live="polite">
          <div>
            <strong>{job.status === 'running' ? '正在复制归档照片' : '归档未全部完成'}</strong>
            <span>
              {job.photos} 张照片 · {job.copies} 份副本 · 已处理 {job.completed} 份
            </span>
          </div>
          {job.status === 'running' && <progress value={job.completed} max={job.copies || 1} />}
          <p className="export-path">{job.path}</p>
          {job.failures.length > 0 && (
            <details>
              <summary>{job.failures.length} 项失败，查看详情</summary>
              {job.failures.map((f, i) => (
                <p key={i}>
                  {f.file}：{f.error}
                </p>
              ))}
            </details>
          )}
        </section>
      )}
      {albumId && (
        <>
          <WorkspaceToolbar
            stats={stats}
            filter={filter}
            onFilterChange={handleFilterChange}
            opening={opening}
            onAddPhotos={(action) => void addPhotos(action)}
            uploadInput={uploadInput}
            uploading={uploading}
            upload={upload}
            onUploadFiles={(files) => void doUpload(files)}
            mode={mode}
            onModeChange={setMode}
            children={rosterChildren}
            selectedChild={selectedChild}
            onSelectChild={setSelectedChild}
            childFilter={childFilter}
            onClearChildFilter={() => handleChildFilterChange('')}
            total={data.total}
          />
          {loading && !data.photos.length ? (
            <LoadingState variant="grid" label="正在加载照片…" />
          ) : data.photos.length ? (
            <>
              <div className="photo-grid" ref={grid}>
                {(desktop ? data.photos.slice(0, visibleCount) : data.photos).map((photo) => (
                  <PhotoCard
                    key={`${albumId}-${photo.id}-${reloadTick}`}
                    photo={photo}
                    children={rosterChildren}
                    childMap={childMap}
                    duplicateNames={duplicateNames}
                    albumId={albumId}
                    selectedChild={activeSelectedChild}
                    onSaved={onSaved}
                    onDeleted={onDeleted}
                  />
                ))}
              </div>
              {desktop && visibleCount < data.photos.length && (
                <div ref={sentinelRef} className="grid-sentinel" aria-hidden="true" />
              )}
            </>
          ) : (
            <EmptyState
              icon={filter === 'trash' ? 'trash' : 'grid'}
              title={filter === 'trash' ? '垃圾箱是空的' : '这里暂时没有照片'}
              description={
                desktop && !album?.count && filter !== 'trash'
                  ? '选择照片或打开文件夹，原图保留在原位置。'
                  : '可以换一个姓名或状态筛选。'
              }
              action={
                desktop && filter !== 'trash' && !album?.count ? (
                  <>
                    <button
                      type="button"
                      className="primary-button"
                      disabled={opening}
                      onClick={() => void addPhotos('folder')}
                    >
                      <Icon name="folder" size={16} />
                      {opening ? '正在读取…' : '打开文件夹'}
                    </button>
                    <button
                      type="button"
                      className="quiet-button"
                      disabled={opening}
                      onClick={() => void addPhotos('files')}
                    >
                      <Icon name="plus" size={16} />
                      选择照片
                    </button>
                  </>
                ) : undefined
              }
            />
          )}
        </>
      )}
      {!albumId && (
        <EmptyState
          icon="folder"
          title="从一个班级相册开始"
          description="导入本机照片，然后为每个瞬间标记学生。"
          action={
            <Link className="primary-button" href="/import">
              导入相册
            </Link>
          }
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Icon name="check" />
          <div>
            <strong>{toast.title}</strong>
            {toast.path && <p>{toast.path}</p>}
          </div>
          <button className="icon-button" aria-label="关闭提示" onClick={() => setToast(null)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
    </>
  );
}
