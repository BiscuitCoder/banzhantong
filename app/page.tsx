'use client';

import { invoke } from '@tauri-apps/api/core';
import { FeedbackDialog } from './feedback-dialog';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { ExportJob, Filter, ImportResult, PhotoList } from '@/lib/types';
import { api, desktop, Icon } from './shared';
import { ChildPicker, PhotoCard } from './photo-card';
import { useWorkspace } from './workspace';

export default function Home() {
  const { albumId, loading } = useWorkspace();
  if (loading) return <div className="blank-state">正在加载相册…</div>;
  return <AlbumPage key={albumId}/>;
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
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      const container = grid.current;
      if (!container || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      const focus = document.activeElement;
      if (focus?.closest('input, textarea, select, [contenteditable], .picker-menu') || document.querySelector('.picker-reveal.showing')) return;

      const cards = Array.from(container.querySelectorAll<HTMLElement>('.photo-card:not(.trashed)'));
      if (!cards.length) return;
      event.preventDefault();
      const current = focus?.closest<HTMLElement>('.photo-card');
      let index = current ? cards.indexOf(current) : -1;
      if (index < 0) {
        index = cards.findIndex(card => card.getBoundingClientRect().top >= 0);
        if (index < 0) index = cards.length - 1;
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        index += event.key === 'ArrowLeft' ? -1 : 1;
      } else {
        // Follow the rendered rows, including enlarged photos that span two columns.
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const origin = cards[index];
        let next = index + step;
        while (cards[next]?.offsetTop === origin.offsetTop) next += step;
        const row = cards[next]?.offsetTop;
        for (; cards[next] && cards[next].offsetTop === row; next += step) {
          if (cards[index] === origin || Math.abs(cards[next].offsetLeft - origin.offsetLeft) <
            Math.abs(cards[index].offsetLeft - origin.offsetLeft)) index = next;
        }
      }
      const card = cards[index];
      if (!card) return;
      card.querySelector<HTMLButtonElement>('.picker-trigger')?.focus({ preventScroll: true });
      card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    document.addEventListener('keydown', navigate);
    return () => document.removeEventListener('keydown', navigate);
  }, []);

  const querySequence = useRef(0);
  const refresh = useCallback(async () => {
    if (!albumId) return;
    const sequence = ++querySequence.current;
    try {
      const photos = await api<PhotoList>(`albums/${albumId}/photos?filter=${filter}&child=${childFilter}`);
      if (sequence !== querySequence.current) return;
      setData(photos);
      setError('');
    } catch (error) { if (sequence === querySequence.current) setError((error as Error).message); }
    finally { if (sequence === querySequence.current) setLoading(false); }
  }, [albumId, filter, childFilter, reloadTick]);
  useEffect(() => { if (albumId) { setLoading(true); void refresh(); } }, [refresh, albumId]);
  useEffect(() => {
    if (!albumId) return;
    let cancelled = false;
    setJob(null);
    api<ExportJob | null>(`albums/${albumId}/export`).then(j => { if (!cancelled) setJob(j); }).catch(e => setError(e.message));
    return () => { cancelled = true; };
  }, [albumId]);
  useEffect(() => {
    if (!job || job.status !== 'running') return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      api<ExportJob>(`exports/${job.id}`).then(j => {
        if (cancelled) return;
        setJob(j);
        if (j.status !== 'running') setToast({ title: j.status === 'done' ? '姓名归档已生成' : '归档未全部完成', path: j.path });
      }).catch(e => { if (!cancelled) setError(e.message); });
    }, 600);
    return () => { cancelled = true; clearInterval(timer); };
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
    setExporting(true); setError('');
    try {
      const result = await api<ExportJob | null>(`albums/${albumId}/export`, {});
      if (!result) return;
      setJob(result);
      if (result.status === 'done') setToast({ title: '姓名归档已生成', path: result.path });
    }
    catch (e) { setError((e as Error).message); } finally { setExporting(false); }
  }
  async function doUpload(files: File[]) {
    if (!files.length || !albumId) return;
    const summary = { albumId, added: 0, existing: 0, failures: [] as ImportResult['failures'], completed: 0, total: files.length };
    setUpload({ ...summary }); setFilter('all'); setChildFilter('');
    for (const file of files) {
      try {
        let result: ImportResult;
        if (desktop) {
          result = await invoke<ImportResult>('upload', new Uint8Array(await file.arrayBuffer()), {
            headers: { 'album-id': albumId }
          });
        } else {
          const form = new FormData(); form.append('photos', file);
          const response = await fetch(`/api/albums/${summary.albumId}/uploads`, { method: 'POST', body: form });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.error || '上传失败，请重试。');
          result = payload;
        }
        summary.added += result.added; summary.existing += result.existing; summary.failures.push(...result.failures);
      } catch (error) { summary.failures.push({ file: file.name, error: String(error) }); }
      summary.completed++; setUpload({ ...summary, failures: [...summary.failures] });
    }
    try { await loadCatalog(); setReloadTick(n => n + 1); } catch (error) { setError((error as Error).message); }
  }
  const uploading = !!upload && upload.completed < upload.total;
  const tabs: { key: Filter; label: string; count?: number }[] = [
    { key: 'all', label: '全部照片', count: stats?.totalPhotos }, { key: 'unmarked', label: '未标注', count: stats?.unmarkedPhotos },
    { key: 'bound', label: '已绑定', count: stats?.boundPhotos }, { key: 'empty', label: '已检查无人', count: stats?.emptyPhotos },
    { key: 'trash', label: '垃圾箱', count: stats?.trashPhotos },
  ];

  return <>
      {error && <FeedbackDialog title="相册操作失败" message={error} action="重新加载" onClose={retry => {
        setError('');
        if (retry) void refresh();
      }}/>}
    <section className="page-heading"><div><p className="eyebrow">我们的班级 · PHOTO COLLECTION</p><h1>{album?.name || '班级里的小小瞬间'}</h1><p>认出每一张笑脸，把回忆送到每个孩子手中。</p></div>
      <button className="primary-button" disabled={!albumId || exporting || job?.status === 'running'} onClick={() => void doExport()}><Icon name="folder" size={17}/>{exporting || job?.status === 'running' ? '正在生成归档…' : '生成姓名归档'}</button></section>
    {albumId && <section className="statistics" aria-label="当前相册统计">
      <div className="stats-heading"><div className="stat-main"><span>班级孩子</span><strong>{stats?.totalChildren ?? '—'}<small>人</small></strong></div>
        <div className="stat-main coverage"><span>已统计孩子</span><strong>{stats?.coveredChildren ?? '—'}<small>/ {stats?.totalChildren ?? '—'} 人</small></strong></div>
        <div className="stats-description"><span>当前相册 · 不含垃圾箱</span><p>点击姓名查看照片，数字随标注更新。</p></div>
        <Link className="text-button" href={'/roster?album=' + albumId}>管理名单</Link></div>
      <div className="child-stats">{stats?.children.map(child => <button key={child.id} className={`child-stat ${child.count ? 'has-photos' : 'no-photos'} ${childFilter === child.id ? 'filter-selected' : ''}`}
        aria-pressed={childFilter === child.id} onClick={() => setChildFilter(childFilter === child.id ? '' : child.id)}><span>{child.name}</span><strong>{child.count}</strong></button>)}</div>
      {stats && stats.totalChildren === 0 && <p className="muted">还没有启用的孩子，请先添加名单。</p>}
    </section>}
    {job && job.status !== 'done' && <section className={`export-result ${job.status}`} aria-live="polite"><div><strong>{job.status === 'running' ? '正在复制归档照片' : '归档未全部完成'}</strong><span>{job.photos} 张照片 · {job.copies} 份副本 · 已处理 {job.completed} 份</span></div>
      {job.status === 'running' && <progress value={job.completed} max={job.copies || 1}/>}
      <p className="export-path">{job.path}</p>{job.failures.length > 0 && <details><summary>{job.failures.length} 项失败，查看详情</summary>{job.failures.map((f, i) => <p key={i}>{f.file}：{f.error}</p>)}</details>}</section>}
    {albumId && <>
      <section className="workspace-controls"><div className="filter-tabs" aria-label="照片状态">{tabs.map(tab => <div className="filter-tab-item" key={tab.key}>
          <button className={filter === tab.key ? 'active' : ''} onClick={() => setFilter(tab.key)}>{tab.label}<span>{tab.count ?? '—'}</span></button>
        </div>)}
        <button className="upload-button" onClick={() => uploadInput.current?.click()} disabled={uploading}><Icon name="plus" size={14}/>{uploading ? `上传中 ${upload.completed}/${upload.total}` : '上传照片'}</button>
        <input ref={uploadInput} type="file" hidden multiple accept="image/jpeg,image/png,image/webp" aria-label="选择上传照片"
          onChange={event => { const files = Array.from(event.currentTarget.files || []); event.currentTarget.value = ''; void doUpload(files); }}/></div>
        {upload && <div className="upload-status" role="status">{uploading ? `正在上传 ${upload.completed} / ${upload.total} 张` : `上传完成：新增 ${upload.added} 张 · 重复 ${upload.existing} 张 · 失败 ${upload.failures.length} 张`}<span>自动命名：日期 + 照片 ID</span>
          {upload.failures.length > 0 && <details><summary>查看失败照片</summary>{upload.failures.map((item, i) => <p key={i}>{item.file}：{item.error}</p>)}</details>}</div>}
        <div className="annotation-toolbar"><div className="segmented"><button className={mode === 'individual' ? 'active' : ''} onClick={() => setMode('individual')}>逐张标注</button><button className={mode === 'child' ? 'active' : ''} onClick={() => setMode('child')}>按孩子连续标注</button></div>
          {mode === 'child' ? <><ChildPicker children={children} selected={selectedChild ? [selectedChild] : []} single label="选择一个孩子" onToggle={id => setSelectedChild(id)}/><span className="toolbar-tip">{selectedChild ? '点照片添加，再点取消' : '选好孩子，再连续点照片'}</span></> : <span className="toolbar-tip">方向键选照片 · Enter 打开名单 · Esc 返回</span>}
          <div className="toolbar-right">{childFilter && <button className="filter-chip" onClick={() => setChildFilter('')}>{children.find(c => c.id === childFilter)?.name}<Icon name="close" size={13}/></button>}<span>{data.total} 张照片</span></div>
        </div>
      </section>
      {loading && !data.photos.length ? <div className="blank-state">正在加载照片…</div> : data.photos.length ? <>
        <div className="photo-grid" ref={grid}>{data.photos.map(photo => <PhotoCard key={`${albumId}-${photo.id}`} photo={photo} children={children} albumId={albumId}
          selectedChild={mode === 'child' && children.some(c => c.id === selectedChild && c.active) ? selectedChild : ''} onSaved={onSaved} onDeleted={onDeleted}/>)}</div>
      </> : <div className="blank-state"><Icon name={filter === 'trash' ? 'trash' : 'grid'} size={32}/><h2>{filter === 'trash' ? '垃圾箱是空的' : '这里暂时没有照片'}</h2><p>可以换一个姓名或状态筛选。</p></div>}
    </>}
    {!albumId && <div className="blank-state"><Icon name="folder" size={40}/><h2>从一个班级相册开始</h2><p>导入本机照片，然后为每个瞬间标记孩子。</p><Link className="primary-button" href="/import">导入相册</Link></div>}
    {toast && <div className="toast" role="status"><Icon name="check"/><div><strong>{toast.title}</strong>{toast.path && <p>{toast.path}</p>}</div><button className="icon-button" aria-label="关闭提示" onClick={() => setToast(null)}><Icon name="close" size={16}/></button></div>}
  </>;
}
