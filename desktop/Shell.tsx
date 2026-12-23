import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Home from '../app/page';
import { FeedbackDialog } from '../app/feedback-dialog';
import { api, Icon } from '../app/shared';
import { useWorkspace } from '../app/workspace';
import { Sidebar } from './components/Sidebar';

const ClassesPage = lazy(() => import('./pages/ClassesPage'));
const Exports = lazy(() => import('../app/exports/page'));
const ToolsHubPage = lazy(() => import('./pages/ToolsHubPage'));
const Tools = lazy(() => import('../app/tools/page'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const AlbumEditorModal = lazy(() => import('./components/AlbumEditorModal'));

const ROUTE_TITLES: Record<string, string> = {
  '/': '相册工作台',
  '/classes': '班级管理',
  '/exports': '导出记录',
  '/tools': '常用工具',
  '/watermark': '豆包水印去除',
  '/settings': '系统设置',
};

export function Shell() {
  const { albums, albumId, album, stats, loading, error, setError, loadCatalog } = useWorkspace();
  const [collapsed, setCollapsed] = useState(window.innerWidth < 900);
  const [ready, setReady] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  const back = useCallback(() => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/', { replace: true });
  }, [navigate]);

  const editor = ['/import', '/members'].includes(location.pathname);
  const background = location.state?.background;
  const page = background ?? location;
  const sourceKey = albumId + page.key;
  const readsPhotos = page.pathname === '/' || page.pathname === '/watermark';

  useEffect(() => {
    if (!albumId || !readsPhotos) return;
    let cancelled = false;
    api<{ failures: { error: string }[] } | null>('albums/' + albumId + '/refresh', {})
      .then(async (result) => {
        if (cancelled) return;
        await loadCatalog();
        if (!cancelled && result?.failures.length) setError(result.failures.map((f) => f.error).join('\n'));
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setReady(sourceKey);
      });
    return () => {
      cancelled = true;
    };
  }, [albumId, readsPhotos, sourceKey, loadCatalog, setError]);

  useEffect(() => {
    const media = window.matchMedia('(max-width:899px)');
    const adapt = () => setCollapsed(media.matches);
    media.addEventListener('change', adapt);
    return () => media.removeEventListener('change', adapt);
  }, []);

  useEffect(() => {
    if (window.innerWidth < 900) setCollapsed(true);
    window.scrollTo(0, 0);
  }, [location]);

  // macOS desktop keyboard shortcuts: ⌘[ (back) and ⌘\ / ⌘B (toggle sidebar).
  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      const target = event.target as HTMLElement | null;
      const typing = !!target?.closest('input, textarea, select, [contenteditable]');

      if ((event.metaKey || event.ctrlKey) && (event.key === '\\' || event.key.toLowerCase() === 'b')) {
        if (typing) return;
        event.preventDefault();
        setCollapsed((v) => !v);
        return;
      }
      if (
        ((event.metaKey && event.key === '[') || (event.altKey && event.key === 'ArrowLeft')) &&
        !typing
      ) {
        if (!window.history.state?.idx && location.pathname === '/') return;
        event.preventDefault();
        back();
      }
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [back, location.pathname]);

  const contextLabel =
    page.pathname === '/' && album ? album.name : ROUTE_TITLES[page.pathname] ?? '班照通';

  const fallback = <div className="blank-state">正在加载…</div>;

  return (
    <div className={'app-shell bzt ' + (collapsed ? 'sidebar-collapsed' : '')}>
      {!collapsed && <button className="shade" aria-label="关闭导航" onClick={() => setCollapsed(true)} />}
      <Sidebar
        albums={albums}
        albumId={albumId}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((v) => !v)}
      />
      <main>
        <header className="topbar">
          <button
            className="text-button back"
            title="返回（⌘[）"
            disabled={!window.history.state?.idx && location.pathname === '/'}
            onClick={back}
          >
            <Icon name="back" size={16} />
            <span>返回</span>
          </button>
          <span className="topbar-context">{contextLabel}</span>
        </header>
        {error && <FeedbackDialog title="操作失败" message={error} onClose={() => setError('')} />}
        {!loading && (
          <Suspense fallback={fallback}>
            <Routes location={editor ? (background ?? '/') : location}>
              <Route path="/" element={(!albumId || ready === sourceKey) && <Home key={page.search} />} />
              <Route path="/classes" element={<ClassesPage />} />
              <Route path="/exports" element={<Exports />} />
              <Route path="/tools" element={<ToolsHubPage />} />
              <Route path="/watermark" element={(!albumId || ready === sourceKey) && <Tools />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Routes>
          </Suspense>
        )}
        {!loading && editor && (location.pathname === '/import' || stats) && (
          <Suspense fallback={null}>
            <AlbumEditorModal editing={location.pathname === '/members'} onDismiss={back} />
          </Suspense>
        )}
      </main>
    </div>
  );
}
