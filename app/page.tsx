'use client';

import { memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { searchChildren, sortChildren } from '@/lib/search';
import type { Album, Child, ExportJob, Filter, ImportResult, Photo, PhotoList, Stats } from '@/lib/types';

async function api<T>(url: string, body?: unknown, method = 'POST'): Promise<T> {
  const response = await fetch(`/api/${url}`, body === undefined ? { cache: 'no-store' } : {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '操作失败，请重试。');
  return result;
}

function Icon({ name, size = 18 }: { name: 'grid' | 'people' | 'plus' | 'check' | 'search' | 'trash' | 'expand' | 'folder' | 'close' | 'rotate'; size?: number }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    people: <><circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5"/></>,
    plus: <path d="M12 5v14M5 12h14"/>, check: <path d="m5 12 4 4L19 6"/>,
    search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></>,
    expand: <><path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/></>,
    folder: <path d="M3 7V4h6l3 3h9v13H3Z"/>, close: <path d="m6 6 12 12M18 6 6 18"/>,
    rotate: <><path d="M20 7V2m0 5h-5M20 7a9 9 0 1 0 1 8"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function ChildPicker({ children, selected, onToggle, single = false, label = '添加孩子', disabled = false }: {
  children: Child[]; selected: string[]; onToggle: (id: string) => void; single?: boolean; label?: string; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const listId = useId();
  const options = searchChildren(children.filter(c => c.active), query);
  useLayoutEffect(() => {
    if (!open || !root.current || !panel.current) return;
    const anchor = root.current.getBoundingClientRect();
    const card = root.current.closest('.photo-card')?.getBoundingClientRect() || anchor;
    const width = panel.current.offsetWidth;
    const height = panel.current.offsetHeight;
    let left = Math.min(anchor.left, window.innerWidth - width - 8);
    let top = anchor.bottom + 6;
    if (top + height > window.innerHeight - 8) {
      top = Math.max(8, window.innerHeight - height - 8);
      left = card.right + width + 16 <= window.innerWidth ? card.right + 8 : Math.max(8, card.left - width - 8);
    }
    setPosition({ top, left: Math.max(8, left) });
    input.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const switchPicker = (event: Event) => { if ((event as CustomEvent<string>).detail !== listId) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('class-album:picker-open', switchPicker);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('class-album:picker-open', switchPicker);
    };
  }, [open, listId]);
  function showPicker() {
    if (disabled || open) return;
    window.dispatchEvent(new CustomEvent('class-album:picker-open', { detail: listId }));
    setQuery(''); setCursor(0); setMounted(true); setOpen(true);
  }
  function choose(id: string) {
    onToggle(id);
    setQuery(''); setCursor(0);
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }
  const display = single && selected[0] ? children.find(c => c.id === selected[0])?.name : label;
  return <div className="child-picker" ref={root}
    onPointerEnter={event => { if (event.pointerType !== 'touch') showPicker(); }}>
    <button className={`picker-trigger ${single && selected.length ? 'chosen' : ''}`} aria-expanded={open} disabled={disabled}
      onClick={() => { showPicker(); requestAnimationFrame(() => input.current?.focus({ preventScroll: true })); }}>
      <Icon name={single ? 'people' : 'plus'} size={16}/>{display}<span className="chevron">⌄</span>
    </button>
    {mounted && <div ref={panel} style={position} className={`picker-reveal ${open ? 'showing' : 'hiding'}`} inert={!open} aria-hidden={!open}
      onAnimationEnd={event => { if (event.target === event.currentTarget && !open) setMounted(false); }}>
      <div className="picker-menu">
      <div className="picker-search"><Icon name="search" size={16}/><input ref={input} role="combobox" aria-label="搜索孩子姓名"
        aria-autocomplete="list" aria-expanded={open} aria-controls={listId} aria-activedescendant={options[cursor] ? `${listId}-${cursor}` : undefined}
        placeholder="姓名 / 全拼 / 首字母" value={query} onChange={event => { setQuery(event.target.value); setCursor(0); }}
        onKeyDown={event => {
          if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
            event.preventDefault();
            const step = { ArrowDown: 3, ArrowUp: -3, ArrowLeft: -1, ArrowRight: 1 }[event.key]!;
            const next = Math.max(0, Math.min(cursor + step, options.length - 1));
            setCursor(next);
            document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
          }
          if (event.key === 'Enter' && options[cursor]) { event.preventDefault(); choose(options[cursor].id); }
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); }
        }}/></div>
      <div className="picker-options" id={listId} role="listbox" aria-multiselectable={!single} aria-label="孩子名单">
        {options.map((child, i) => <button id={`${listId}-${i}`} key={child.id} role="option" aria-selected={selected.includes(child.id)}
          className={`picker-option ${i === cursor ? 'cursor' : ''}`} onMouseEnter={() => setCursor(i)}
          title={child.name} onClick={() => choose(child.id)}><span className="option-name">{child.name}</span><span className={`check-box ${selected.includes(child.id) ? 'checked' : ''}`}>{selected.includes(child.id) && <Icon name="check" size={12}/>}</span></button>)}
        {!options.length && <p className="picker-empty">没有匹配姓名，试试拼音或首字母。</p>}
      </div>
      <div className="picker-hint">方向键选择 · Enter 确认 · Esc 收起</div>
    </div></div>}
  </div>;
}

type Patch = { childId?: string; bound?: boolean; checkedEmpty?: boolean; trashed?: boolean };
function applyPatch(photo: Photo, patch: Patch): Photo {
  let children = photo.children;
  if (patch.childId) children = patch.bound ? [...new Set([...children, patch.childId])] : children.filter(id => id !== patch.childId);
  return { ...photo, children, checkedEmpty: patch.bound ? false : patch.checkedEmpty ?? photo.checkedEmpty, trashed: patch.trashed ?? photo.trashed };
}

const PhotoCard = memo(function PhotoCard({ photo: serverPhoto, children, albumId, selectedChild, onSaved, onDeleted }: {
  photo: Photo; children: Child[]; albumId: string; selectedChild: string; onSaved: () => void; onDeleted: () => void;
}) {
  const [photo, setPhoto] = useState(serverPhoto);
  const photoRef = useRef(photo);
  const [expanded, setExpanded] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState('');
  const queue = useRef<Patch[]>([]);
  const running = useRef(false);
  const [imageError, setImageError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  useEffect(() => {
    if (!expanded) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false); };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [expanded]);
  useEffect(() => {
    if (!queue.current.length) { photoRef.current = serverPhoto; setPhoto(serverPhoto); }
  }, [serverPhoto]);
  async function flush() {
    if (running.current) return;
    running.current = true; setStatus('saving'); setError('');
    try {
      while (queue.current.length) {
        await api(`albums/${albumId}/photos/${photo.id}`, queue.current[0], 'PATCH');
        queue.current.shift();
      }
      setStatus('saved'); onSaved();
    } catch (error) { setError((error as Error).message); setStatus('error'); }
    finally { running.current = false; }
  }
  function mutate(patch: Patch) {
    photoRef.current = applyPatch(photoRef.current, patch);
    setPhoto(photoRef.current); queue.current.push(patch); void flush();
  }
  function toggleChild(id: string) { mutate({ childId: id, bound: !photoRef.current.children.includes(id) }); }
  async function permanentlyDelete() {
    if (!window.confirm(`彻底删除「${photo.name}」？\n\n此操作无法从垃圾箱恢复。没有其他相册引用时，会一并删除图库原图、缩略图和姓名绑定；导入来源文件及已有归档保留。`)) return;
    setDeleting(true); setDeleteError('');
    try { await api(`albums/${albumId}/photos/${photo.id}`, { confirmed: true }, 'DELETE'); onDeleted(); }
    catch (error) { setDeleteError((error as Error).message); }
    finally { setDeleting(false); }
  }
  const isSelected = selectedChild && photo.children.includes(selectedChild);
  const marked = photo.children.length > 0 || photo.checkedEmpty;
  return <article className={`photo-card ${expanded ? 'expanded' : ''} ${marked ? 'marked' : ''} ${rotation % 180 ? 'rotated' : ''} ${isSelected ? 'selected' : ''} ${photo.trashed ? 'trashed' : ''}`}
    data-photo-id={photo.id}>
    <div className="photo-frame">
      <button className="photo-surface" aria-label={selectedChild ? `${isSelected ? '取消' : '添加'}当前孩子：${photo.name}` : `展开照片：${photo.name}`}
        onClick={() => selectedChild && !photo.trashed ? toggleChild(selectedChild) : setExpanded(!expanded)}>
        {/* Local image endpoints keep originals outside public/ and lazy-load only visible thumbnails. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/images/${photo.id}?size=${expanded ? 'display' : 'thumbnail'}`} alt={photo.name}
          style={{ transform: `rotate(${rotation}deg) scale(${rotation % 180 ? Math.min(photo.width / photo.height, photo.height / photo.width) : 1})` }}
          width={photo.width} height={photo.height} loading="lazy" decoding="async" onError={() => setImageError(true)}/>
        {imageError && <span className="image-error">图片暂时无法加载</span>}
      </button>
      {selectedChild && !photo.trashed && <span className={`selection-mark ${isSelected ? 'checked' : ''}`}><Icon name="check" size={16}/></span>}
      <div className="photo-tools"><button title="顺时针旋转 90°" aria-label="旋转照片" onClick={() => setRotation(value => (value + 90) % 360)}><Icon name="rotate" size={16}/></button>
        <button title={expanded ? '收起大图（Esc）' : '展开大图'} aria-label={expanded ? '收起大图' : '展开大图'} onClick={() => setExpanded(!expanded)}><Icon name={expanded ? 'close' : 'expand'} size={16}/></button></div>
    </div>
    <div className="photo-info">
      <div className="photo-meta"><span title={photo.name}>{photo.name}</span><span className={`save-state ${status}`} aria-live="polite">{status === 'saving' ? '保存中…' : status === 'saved' ? '已保存' : status === 'error' ? '保存失败' : `ID ${photo.id.slice(0, 7)}`}</span></div>
      <div className="photo-tags">{photo.children.map(id => {
        const child = children.find(c => c.id === id);
        return <button key={id} className={`name-tag ${child?.active ? '' : 'inactive'}`} title="点击取消绑定" disabled={photo.trashed}
          onClick={() => toggleChild(id)}>{child?.name || '未知姓名'}{!child?.active && '（停用）'}<span>×</span></button>;
      })}{!photo.children.length && <span className="no-tags">{photo.checkedEmpty ? '已完成检查' : '还没有标注孩子'}</span>}</div>
      <div className="card-actions">{photo.trashed ? <>
        <button className="restore-button" disabled={deleting || status === 'saving'} onClick={() => mutate({ trashed: false })}>恢复到相册</button>
        <button className="permanent-delete" disabled={deleting || status === 'saving'} onClick={() => void permanentlyDelete()}>{deleting ? '删除中…' : '彻底删除'}</button>
      </> : <>
        <ChildPicker children={children} selected={photo.children} onToggle={toggleChild}/>
        <button className={`quiet-button empty-action ${photo.checkedEmpty ? 'active' : ''}`} disabled={photo.children.length > 0}
          title={photo.children.length ? '取消姓名绑定后可标记无人' : '已检查，没有名单中的孩子'} onClick={() => mutate({ checkedEmpty: !photoRef.current.checkedEmpty })}>无人</button>
        <button className="icon-button trash-action" title="丢弃到垃圾箱" aria-label={`丢弃 ${photo.name}`} onClick={() => mutate({ trashed: true })}><Icon name="trash" size={16}/></button>
      </>}</div>
      {status === 'error' && <div className="save-error" role="alert"><span>{error}</span><button onClick={() => void flush()}>重试保存</button></div>}
      {deleteError && <p className="delete-error" role="alert">{deleteError}</p>}
    </div>
  </article>;
});

function RosterRow({ child, onSaved }: { child: Child; onSaved: () => void }) {
  const [name, setName] = useState(child.name);
  const [aliases, setAliases] = useState(child.aliases);
  const [state, setState] = useState('');
  const queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => { setName(child.name); setAliases(child.aliases); }, [child]);
  function save(patch: Partial<Child> = {}) {
    const value = { name, aliases, active: child.active, ...patch };
    if (value.name === child.name && value.aliases === child.aliases && value.active === child.active) return;
    setState('保存中…');
    queue.current = queue.current.catch(() => {}).then(async () => {
      try { await api(`children/${child.id}`, value, 'PATCH'); setState('已保存'); onSaved(); }
      catch (error) { setState((error as Error).message); }
    });
  }
  return <div className={`roster-row ${child.active ? '' : 'disabled-row'}`}>
    <input aria-label={`姓名 ${child.name}`} value={name} onChange={e => setName(e.target.value)} onBlur={() => save()}/>
    <input aria-label={`搜索别名 ${child.name}`} placeholder="搜索别名，多个用逗号分隔" value={aliases} onChange={e => setAliases(e.target.value)} onBlur={() => save()}/>
    <button className="quiet-button" onClick={() => save({ active: !child.active })}>{child.active ? '停用' : '启用'}</button>
    <span className="roster-state" aria-live="polite">{state}</span>
  </div>;
}

export default function Home() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [children, setChildren] = useState<Child[]>([]);
  const [albumId, setAlbumId] = useState('');
  const [view, setView] = useState<'album' | 'roster' | 'import'>('album');
  const [stats, setStats] = useState<Stats | null>(null);
  const [data, setData] = useState<PhotoList>({ photos: [], total: 0 });
  const [filter, setFilter] = useState<Filter>('all');
  const [childFilter, setChildFilter] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [mode, setMode] = useState<'individual' | 'child'>('individual');
  const [selectedChild, setSelectedChild] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [directory, setDirectory] = useState('');
  const [albumName, setAlbumName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [upload, setUpload] = useState<(ImportResult & { completed: number; total: number }) | null>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const [newName, setNewName] = useState('');
  const [job, setJob] = useState<ExportJob | null>(null);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<{ title: string; path?: string } | null>(null);
  const querySequence = useRef(0);
  const album = albums.find(a => a.id === albumId);

  const loadCatalog = useCallback(async () => {
    const [a, c] = await Promise.all([api<Album[]>('albums'), api<Child[]>('children')]);
    setAlbums(a); setChildren(sortChildren(c)); setAlbumId(current => current || a[0]?.id || '');
    return a;
  }, []);
  useEffect(() => { loadCatalog().catch(e => setError(e.message)).finally(() => setLoading(false)); }, [loadCatalog]);
  const refresh = useCallback(async () => {
    if (!albumId) return;
    const sequence = ++querySequence.current;
    try {
      const [photos, stats] = await Promise.all([
        api<PhotoList>(`albums/${albumId}/photos?filter=${filter}&child=${childFilter}`),
        api<Stats>(`albums/${albumId}/stats`),
      ]);
      if (sequence !== querySequence.current) return;
      setData(photos); setStats({ ...stats, children: sortChildren(stats.children) }); setError('');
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
  async function refreshAll() { try { await loadCatalog(); await refresh(); } catch (e) { setError((e as Error).message); } }
  function changeAlbum(id: string) { setAlbumId(id); setStats(null); setData({ photos: [], total: 0 }); setChildFilter(''); setFilter('all'); setReloadTick(n => n + 1); setView('album'); }
  function chooseFilter(next: Filter) { setFilter(next); }
  async function doImport(e: React.FormEvent) {
    e.preventDefault(); setImporting(true); setError(''); setImportResult(null);
    try {
      const result = await api<ImportResult>('albums', { directory, name: albumName });
      setImportResult(result); await loadCatalog(); changeAlbum(result.albumId); setView('import');
    } catch (e) { setError((e as Error).message); } finally { setImporting(false); }
  }
  async function doExport() {
    setExporting(true); setError('');
    try { setJob(await api<ExportJob>(`albums/${albumId}/export`, {})); }
    catch (e) { setError((e as Error).message); } finally { setExporting(false); }
  }
  async function doUpload(files: File[]) {
    if (!files.length || !albumId) return;
    const summary = { albumId, added: 0, existing: 0, failures: [] as ImportResult['failures'], completed: 0, total: files.length };
    setUpload({ ...summary }); setFilter('all'); setChildFilter('');
    for (const file of files) {
      try {
        const form = new FormData(); form.append('photos', file);
        const response = await fetch(`/api/albums/${summary.albumId}/uploads`, { method: 'POST', body: form });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || '上传失败，请重试。');
        summary.added += result.added; summary.existing += result.existing; summary.failures.push(...result.failures);
      } catch (error) { summary.failures.push({ file: file.name, error: (error as Error).message }); }
      summary.completed++; setUpload({ ...summary, failures: [...summary.failures] });
    }
    try { await loadCatalog(); setReloadTick(n => n + 1); } catch (error) { setError((error as Error).message); }
  }
  const uploading = !!upload && upload.completed < upload.total;
  const processedPhotos = stats ? stats.totalPhotos - stats.unmarkedPhotos : 0;
  const processingPercent = stats?.totalPhotos ? Math.round(processedPhotos / stats.totalPhotos * 100) : 0;
  const tabs: { key: Filter; label: string; count?: number }[] = [
    { key: 'all', label: '全部照片', count: stats?.totalPhotos }, { key: 'unmarked', label: '未标注', count: stats?.unmarkedPhotos },
    { key: 'bound', label: '已绑定', count: stats?.boundPhotos }, { key: 'empty', label: '已检查无人', count: stats?.emptyPhotos },
    { key: 'trash', label: '垃圾箱', count: stats?.trashPhotos },
  ];

  return <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
    <aside className="sidebar" inert={sidebarCollapsed} aria-hidden={sidebarCollapsed}>
      <a className="brand" href="/" aria-label="拾光首页"><span className="brand-symbol"><span/><span/><span/><span/></span><span>拾光<small>班级相册</small></span></a>
      <div className="sidebar-section">工作台</div>
      <button className={`nav-button ${view === 'album' ? 'current' : ''}`} onClick={() => setView('album')}><Icon name="grid"/>相册工作台</button>
      <button className={`nav-button ${view === 'roster' ? 'current' : ''}`} onClick={() => setView('roster')}><Icon name="people"/>孩子名单<span>{children.filter(c => c.active).length}</span></button>
      <div className="sidebar-section album-label">我的相册<button className="icon-button" aria-label="导入新相册" onClick={() => setView('import')}><Icon name="plus" size={16}/></button></div>
      <div className="album-nav">{albums.map(a => <button key={a.id} className={`album-link ${a.id === albumId ? 'active' : ''}`} onClick={() => changeAlbum(a.id)}>
        <Icon name="folder" size={17}/><span>{a.name}</span><small>{a.count}</small></button>)}</div>
      {!albums.length && <p className="sidebar-empty">导入第一个相册，<br/>开始整理班级的回忆。</p>}
      <button className="import-nav" onClick={() => setView('import')}><Icon name="plus" size={16}/>导入本机照片</button>
      <section className="sidebar-footer" aria-label="当前相册处理进度">
        <div className="processing-heading"><span>当前相册进度</span><strong>{processingPercent}%</strong></div>
        <div className="processing-counts"><span>总照片 <b>{stats?.totalPhotos ?? '—'}</b> 张</span><span>已处理 <b>{stats ? processedPhotos : '—'}</b> 张</span></div>
        <progress className="processing-bar" aria-label="照片处理进度" value={processedPhotos} max={stats?.totalPhotos || 1}/>
        <small>绑定姓名或标记无人即为已处理</small>
      </section>
    </aside>
    <main>
      <header className="topbar"><div className="topbar-left"><button className="sidebar-toggle" aria-label={sidebarCollapsed ? '展开侧栏' : '收起侧栏'} aria-expanded={!sidebarCollapsed}
        onClick={() => setSidebarCollapsed(value => !value)}><Icon name="grid" size={16}/>{sidebarCollapsed ? '展开侧栏' : '收起侧栏'}</button><span>班级的每一刻，都有迹可循。</span></div><span className="local-label">LOCAL ALBUM <span>·</span> 43187</span></header>
      {error && <div className="error-banner" role="alert"><span>{error}</span><button onClick={() => { setError(''); void refresh(); }}>重试</button></div>}
      {view === 'album' && <>
        <section className="page-heading"><div><p className="eyebrow">我们的班级 · PHOTO COLLECTION</p><h1>{album?.name || '班级里的小小瞬间'}</h1><p>认出每一张笑脸，把回忆送到每个孩子手中。</p></div>
          <button className="primary-button" disabled={!albumId || exporting || job?.status === 'running'} onClick={() => void doExport()}><Icon name="folder" size={17}/>{exporting || job?.status === 'running' ? '正在生成归档…' : '生成姓名归档'}</button></section>
        {albumId && <section className="statistics" aria-label="当前相册统计">
          <div className="stats-heading"><div className="stat-main"><span>班级孩子</span><strong>{stats?.totalChildren ?? '—'}<small>人</small></strong></div>
            <div className="stat-main coverage"><span>已统计孩子</span><strong>{stats?.coveredChildren ?? '—'}<small>/ {stats?.totalChildren ?? '—'} 人</small></strong></div>
            <div className="stats-description"><span>当前相册 · 不含垃圾箱</span><p>点击姓名查看照片，数字随标注更新。</p></div>
            <button className="text-button" onClick={() => setView('roster')}>管理名单</button></div>
          <div className="child-stats">{stats?.children.map(child => <button key={child.id} className={`child-stat ${child.count ? 'has-photos' : 'no-photos'} ${childFilter === child.id ? 'filter-selected' : ''}`}
            aria-pressed={childFilter === child.id} onClick={() => setChildFilter(childFilter === child.id ? '' : child.id)}><span>{child.name}</span><strong>{child.count}</strong></button>)}</div>
          {stats && stats.totalChildren === 0 && <p className="muted">还没有启用的孩子，请先添加名单。</p>}
        </section>}
        {job && job.status !== 'done' && <section className={`export-result ${job.status}`} aria-live="polite"><div><strong>{job.status === 'running' ? '正在复制归档照片' : '归档未全部完成'}</strong><span>{job.photos} 张照片 · {job.copies} 份副本 · 已处理 {job.completed} 份</span></div>
          {job.status === 'running' && <progress value={job.completed} max={job.copies || 1}/>}
          <p className="export-path">{job.path}</p>{job.failures.length > 0 && <details><summary>{job.failures.length} 项失败，查看详情</summary>{job.failures.map((f, i) => <p key={i}>{f.file}：{f.error}</p>)}</details>}</section>}
        {albumId && <>
          <section className="workspace-controls"><div className="filter-tabs" aria-label="照片状态">{tabs.map(tab => <div className="filter-tab-item" key={tab.key}>
              <button className={filter === tab.key ? 'active' : ''} onClick={() => chooseFilter(tab.key)}>{tab.label}<span>{tab.count ?? '—'}</span></button>
            </div>)}
            <button className="upload-button" onClick={() => uploadInput.current?.click()} disabled={uploading}><Icon name="plus" size={14}/>{uploading ? `上传中 ${upload.completed}/${upload.total}` : '上传照片'}</button>
            <input ref={uploadInput} type="file" hidden multiple accept="image/jpeg,image/png,image/webp" aria-label="选择上传照片"
              onChange={event => { const files = Array.from(event.currentTarget.files || []); event.currentTarget.value = ''; void doUpload(files); }}/></div>
            {upload && <div className="upload-status" role="status">{uploading ? `正在上传 ${upload.completed} / ${upload.total} 张` : `上传完成：新增 ${upload.added} 张 · 重复 ${upload.existing} 张 · 失败 ${upload.failures.length} 张`}<span>自动命名：日期 + 照片 ID</span>
              {upload.failures.length > 0 && <details><summary>查看失败照片</summary>{upload.failures.map((item, i) => <p key={i}>{item.file}：{item.error}</p>)}</details>}</div>}
            <div className="annotation-toolbar"><div className="segmented"><button className={mode === 'individual' ? 'active' : ''} onClick={() => setMode('individual')}>逐张标注</button><button className={mode === 'child' ? 'active' : ''} onClick={() => setMode('child')}>按孩子连续标注</button></div>
              {mode === 'child' ? <><ChildPicker children={children} selected={selectedChild ? [selectedChild] : []} single label="选择一个孩子" onToggle={id => setSelectedChild(id)}/><span className="toolbar-tip">{selectedChild ? '点照片添加，再点取消' : '选好孩子，再连续点照片'}</span></> : <span className="toolbar-tip">在照片下选择姓名 · 修改自动保存</span>}
              <div className="toolbar-right">{childFilter && <button className="filter-chip" onClick={() => setChildFilter('')}>{children.find(c => c.id === childFilter)?.name}<Icon name="close" size={13}/></button>}<span>{data.total} 张照片</span></div>
            </div>
          </section>
          {loading && !data.photos.length ? <div className="blank-state">正在加载照片…</div> : data.photos.length ? <>
            <div className="photo-grid">{data.photos.map(photo => <PhotoCard key={`${albumId}-${photo.id}`} photo={photo} children={children} albumId={albumId}
              selectedChild={mode === 'child' && children.some(c => c.id === selectedChild && c.active) ? selectedChild : ''} onSaved={refresh} onDeleted={refreshAll}/>)}</div>
          </> : <div className="blank-state"><Icon name={filter === 'trash' ? 'trash' : 'grid'} size={32}/><h2>{filter === 'trash' ? '垃圾箱是空的' : '这里暂时没有照片'}</h2><p>可以换一个姓名或状态筛选。</p></div>}
        </>}
        {!albumId && !loading && <div className="blank-state"><Icon name="folder" size={40}/><h2>从一个班级相册开始</h2><p>导入本机照片，然后为每个瞬间标记孩子。</p><button className="primary-button" onClick={() => setView('import')}>导入相册</button></div>}
      </>}
      {view === 'roster' && <>
        <section className="page-heading"><div><p className="eyebrow">CLASS ROSTER</p><h1>每一个名字，都值得记住</h1><p>修改后自动保存。停用保留已有绑定，姓名与别名都可用于搜索。</p></div></section>
        <section className="roster-panel"><div className="roster-note">名单根据截图录入，请核对生僻字。“待确认姓名”对应手写姓名，可直接修改。</div>
          <div className="roster-table-heading"><span>孩子姓名</span><span>搜索别名 / 多音字</span><span>状态</span></div>
          {children.map(child => <RosterRow key={child.id} child={child} onSaved={() => void refreshAll()}/>)}
          <form className="add-child" onSubmit={async e => { e.preventDefault(); if (!newName.trim()) return; try { await api('children', { name: newName, aliases: '', active: true }); setNewName(''); await refreshAll(); } catch (e) { setError((e as Error).message); } }}><input placeholder="输入新孩子姓名" aria-label="新增孩子姓名" value={newName} onChange={e => setNewName(e.target.value)} required/><button className="primary-button" type="submit"><Icon name="plus" size={16}/>添加孩子</button></form>
        </section>
      </>}
      {view === 'import' && <>
        <section className="page-heading"><div><p className="eyebrow">ADD A COLLECTION</p><h1>把新的回忆放进来</h1><p>从本机文件夹导入。支持 JPEG、PNG、WebP，自动识别重复照片。</p></div></section>
        <section className="import-panel"><div className="import-illustration"><Icon name="folder" size={60}/><span>一个文件夹，一段班级时光。</span></div>
          <form onSubmit={doImport}><label>相册名称<input placeholder="例如：秋日亲子运动会" required value={albumName} onChange={e => setAlbumName(e.target.value)} disabled={importing}/></label>
            <label>本机文件夹的完整路径<input placeholder="/Users/你的名字/Pictures/班级相册" required value={directory} onChange={e => setDirectory(e.target.value)} disabled={importing}/></label>
            <p className="form-note">会递归读取子文件夹，并复制原图到本地图库。原文件保留，相同目录重复导入只补充新照片。</p>
            <button className="primary-button" disabled={importing}>{importing ? '正在校验并导入，请稍候…' : '导入照片'}</button>
          </form>
          {importResult && <div className="import-result" role="status"><strong>新增 {importResult.added} 张 · 已存在 {importResult.existing} 张 · 失败 {importResult.failures.length} 张</strong>
            <button className="text-button" onClick={() => setView('album')}>查看相册</button>{importResult.failures.length > 0 && <details><summary>查看导入失败文件</summary>{importResult.failures.map((f, i) => <p key={i}>{f.file}：{f.error}</p>)}</details>}</div>}
        </section>
      </>}
      <footer className="page-footer"><span>拾光 · 班级相册</span><span>人工标注，让每一份回忆都归到对的人。</span></footer>
    </main>
    {toast && <div className="toast" role="status"><Icon name="check"/><div><strong>{toast.title}</strong>{toast.path && <p>{toast.path}</p>}</div><button className="icon-button" aria-label="关闭提示" onClick={() => setToast(null)}><Icon name="close" size={16}/></button></div>}
  </div>;
}
