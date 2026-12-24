'use client';

import { FeedbackDialog } from './feedback-dialog';
import { createContext, use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { sortChildren } from '@/lib/search';
import type { Album, Child, Stats, SchoolClass } from '@/lib/types';
import { api, desktop, Icon } from './shared';

const LAST_ALBUM_KEY = 'zpf:lastAlbumId';

function useCatalog() {
  const requested = useSearchParams().get('album');
  const [lastAlbumId, setLastAlbumId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(LAST_ALBUM_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [albums, setAlbums] = useState<Album[]>([]);
  const [children, setChildren] = useState<Child[]>([]);
  const [classes,setClasses] = useState<SchoolClass[]>([]);
  const [summary, setSummary] = useState<(Stats & { albumId: string }) | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const album = albums.find(a => a.id === requested) ?? albums.find(a => a.id === lastAlbumId) ?? albums[0];
  const albumId = album?.id ?? '';
  const refreshStats = useCallback(() => setRevision(n => n + 1), []);

  useEffect(() => {
    if (!albumId) return;
    setLastAlbumId(albumId);
    try {
      window.localStorage.setItem(LAST_ALBUM_KEY, albumId);
    } catch {
      // Ignore storage errors (e.g. private browsing or restricted contexts).
    }
  }, [albumId]);

  const loadCatalog = useCallback(async () => {
    try {
      const [albums, children, groups] = await Promise.all([
        api<Album[]>('albums'), desktop ? [] : api<Child[]>('children'), desktop ? api<SchoolClass[]>('classes') : [],
      ]);
      setClasses(groups);
      setAlbums(albums);
      setChildren(sortChildren(children));
      setError('');
      refreshStats();
    } catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, [refreshStats]);

  useEffect(() => { void loadCatalog(); }, [loadCatalog]);
  useEffect(() => {
    if (!albumId) return;
    let cancelled = false;
    api<Stats>(`albums/${albumId}/stats`).then(result => {
      if (!cancelled) setSummary({ albumId, ...result, children: sortChildren(result.children) });
    }).catch(e => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [albumId, revision]);

  const stats = summary?.albumId === albumId ? summary : null;
  const visibleChildren = useMemo(
    () => (desktop ? (stats?.children ?? []) : children),
    [stats?.children, children],
  );
  return useMemo(
    () => ({
      albums,
      album,
      albumId,
      classes,
      children: visibleChildren,
      stats,
      loading,
      error,
      setError,
      loadCatalog,
      refreshStats,
    }),
    [albums, album, albumId, classes, visibleChildren, stats, loading, error, loadCatalog, refreshStats],
  );
}

const Workspace = createContext<ReturnType<typeof useCatalog> | null>(null);

export function useWorkspace() {
  const workspace = use(Workspace);
  if (!workspace) throw new Error('缺少工作台布局');
  return workspace;
}

export default function WorkspaceLayout({ children: content }: { children: React.ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const pathname = usePathname();
  const catalog = useCatalog();
  const { albums, albumId, children, stats, error, setError, loadCatalog } = catalog;
  if (desktop) return <Workspace value={catalog}>{content}</Workspace>;
  const query = albumId ? '?album=' + albumId : '';
  const processedPhotos = stats ? stats.totalPhotos - stats.unmarkedPhotos : 0;
  const processingPercent = stats?.totalPhotos ? Math.round(processedPhotos / stats.totalPhotos * 100) : 0;
  return <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
    <aside className="sidebar" inert={sidebarCollapsed} aria-hidden={sidebarCollapsed}>
      <Link className="brand" href="/" aria-label="照片分分首页"><span className="brand-symbol"><span/><span/><span/><span/></span><span>照片分分<small>本地相册</small></span></Link>
      <div className="sidebar-section">工作台</div>
      <Link className={`nav-button ${pathname === '/' ? 'current' : ''}`} href={'/' + query}><Icon name="grid"/>相册工作台</Link>
      <Link className={`nav-button ${pathname === '/roster' ? 'current' : ''}`} href={'/roster' + query}><Icon name="people"/>成员名单<span>{children.filter(c => c.active).length}</span></Link>
      <Link className={`nav-button ${pathname === '/exports' ? 'current' : ''}`} href={'/exports' + query}><Icon name="folder"/>导出记录</Link>
      {!desktop && <Link className={`nav-button ${pathname === '/tools' ? 'current' : ''}`} href={'/tools' + query}><Icon name="expand"/>图片工具</Link>}
      <div className="sidebar-section album-label">我的相册<Link className="icon-button" aria-label="导入新相册" href={'/import' + query}><Icon name="plus" size={16}/></Link></div>
      <div className="album-nav">{albums.map(a => <Link key={a.id} className={`album-link ${a.id === albumId ? 'active' : ''}`} href={'/?album=' + a.id}>
        <Icon name="folder" size={17}/><span>{a.name}</span><small>{a.count}</small></Link>)}</div>
      {!albums.length && <p className="sidebar-empty">导入第一个相册，<br/>开始整理活动照片。</p>}
      <Link className={`import-nav ${pathname === '/import' ? 'current' : ''}`} href={'/import' + query}><Icon name="plus" size={16}/>导入本机照片</Link>
      <section className="sidebar-footer" aria-label="当前相册处理进度">
        <div className="processing-heading"><span>当前相册进度</span><strong>{processingPercent}%</strong></div>
        <div className="processing-counts"><span>总照片 <b>{stats?.totalPhotos ?? '—'}</b> 张</span><span>已处理 <b>{stats ? processedPhotos : '—'}</b> 张</span></div>
        <progress className="processing-bar" aria-label="照片处理进度" value={processedPhotos} max={stats?.totalPhotos || 1}/>
        <small>标注成员姓名后即为已处理</small>
      </section>
    </aside>
    <main>
      <header className="topbar"><div className="topbar-left"><button className="sidebar-toggle" aria-label={sidebarCollapsed ? '展开侧栏' : '收起侧栏'} aria-expanded={!sidebarCollapsed}
        onClick={() => setSidebarCollapsed(value => !value)}><Icon name="grid" size={16}/>{sidebarCollapsed ? '展开侧栏' : '收起侧栏'}</button><span>照片分分，人人有份。</span></div><span className="local-label">LOCAL ALBUM <span>·</span> {desktop ? '本机图库' : '43187'}</span></header>
      {error && <FeedbackDialog title="工作台加载失败" message={error} action="重试" onClose={retry => {
        setError('');
        if (retry) void loadCatalog();
      }}/>}
      <Workspace value={catalog}>{content}</Workspace>
      <footer className="page-footer"><span>照片分分</span><span>人工标注，让每一份回忆都归到对的人。</span></footer>
    </main>
  </div>;
}
