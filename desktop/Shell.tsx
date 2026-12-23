import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Home from '../app/page';
import { FeedbackDialog } from '../app/feedback-dialog';
import { LoadingState } from '../app/components/LoadingState';
import { api, Icon } from '../app/shared';
import { useWorkspace } from '../app/workspace';
import { Sidebar } from './components/Sidebar';
import { AnnouncementBar } from './components/AnnouncementBar';
import { UpdatePromptModal } from './components/UpdatePromptModal';
import {
  dismissAnnouncement,
  fetchActiveAnnouncement,
  type AnnouncementItem,
} from './announcement';
import { checkAppUpdate, type AppUpdate } from './updater';

const ClassesPage = lazy(() => import('./pages/ClassesPage'));
const Exports = lazy(() => import('../app/exports/page'));
const ToolsHubPage = lazy(() => import('./pages/ToolsHubPage'));
const Tools = lazy(() => import('../app/tools/page'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const AlbumEditorModal = lazy(() => import('./components/AlbumEditorModal'));

export function Shell() {
  const { albums, albumId, stats, loading, error, setError, loadCatalog } = useWorkspace();
  const [collapsed, setCollapsed] = useState(window.innerWidth < 900);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdate | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<AppUpdate | null>(null);
  const hasUpdate = Boolean(availableUpdate);
  const [announcement, setAnnouncement] = useState<AnnouncementItem | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const canGoBack = (window.history.state?.idx ?? 0) > 0;

  const back = useCallback(() => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate('/', { replace: true });
  }, [navigate]);

  const editor = ['/import', '/members'].includes(location.pathname);
  const background = location.state?.background;
  const page = background ?? location;
  const readsPhotos = page.pathname === '/' || page.pathname === '/watermark';

  // Refresh source folders silently in the background without blocking initial render.
  useEffect(() => {
    if (!albumId || !readsPhotos) return;
    let cancelled = false;
    api<{ failures: { error: string }[]; changed?: boolean } | null>(
      'albums/' + albumId + '/refresh',
      {},
    )
      .then(async (result) => {
        if (cancelled) return;
        if (result?.changed || result?.failures.length) {
          await loadCatalog();
        }
        if (!cancelled && result?.failures.length) {
          setError(result.failures.map((f) => f.error).join('\n'));
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [albumId, readsPhotos, loadCatalog, setError]);

  useEffect(() => {
    const media = window.matchMedia('(max-width:899px)');
    const adapt = () => setCollapsed(media.matches);
    media.addEventListener('change', adapt);
    return () => media.removeEventListener('change', adapt);
  }, []);

  useEffect(() => {
    let cancelled = false;
    checkAppUpdate()
      .then((update) => {
        if (!cancelled && update) {
          setAvailableUpdate(update);
          setPendingUpdate(update);
        }
      })
      .catch(() => {
        // Silent background check; ignore offline or mocked IPC errors.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchActiveAnnouncement()
      .then((item) => {
        if (!cancelled) setAnnouncement(item);
      })
      .catch(() => {
        // Silent failure; announcement bar is non-blocking.
      });
    return () => {
      cancelled = true;
    };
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
        if (!canGoBack) return;
        event.preventDefault();
        back();
      }
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [back, canGoBack]);

  const fallback = <LoadingState variant="page" />;

  return (
    <div className={'app-shell bzt ' + (collapsed ? 'sidebar-collapsed' : '')}>
      {!collapsed && <button className="shade" aria-label="关闭导航" onClick={() => setCollapsed(true)} />}
      <Sidebar
        albums={albums}
        albumId={albumId}
        collapsed={collapsed}
        hasUpdate={hasUpdate}
        onToggleCollapse={() => setCollapsed((v) => !v)}
      />
      <main>
        {announcement && (
          <AnnouncementBar
            item={announcement}
            onDismiss={() => {
              dismissAnnouncement(announcement.id);
              setAnnouncement(null);
            }}
          />
        )}
        {canGoBack && (
          <header className="topbar">
            <button
              className="text-button back"
              title="返回（⌘[）"
              onClick={back}
            >
              <Icon name="back" size={16} />
              <span>返回</span>
            </button>
          </header>
        )}
        {error && <FeedbackDialog title="操作失败" message={error} onClose={() => setError('')} />}
        {!loading && (
          <Suspense fallback={fallback}>
            <Routes location={editor ? (background ?? '/') : location}>
              <Route path="/" element={<Home key={page.search} />} />
              <Route path="/classes" element={<ClassesPage />} />
              <Route path="/exports" element={<Exports />} />
              <Route path="/tools" element={<ToolsHubPage />} />
              <Route path="/watermark" element={<Tools />} />
              <Route
                path="/settings"
                element={
                  <SettingsPage
                    availableUpdate={availableUpdate}
                    onUpdateChange={setAvailableUpdate}
                  />
                }
              />
            </Routes>
          </Suspense>
        )}
        {!loading && editor && (location.pathname === '/import' || stats) && (
          <Suspense fallback={null}>
            <AlbumEditorModal editing={location.pathname === '/members'} onDismiss={back} />
          </Suspense>
        )}
      </main>
      {pendingUpdate && (
        <UpdatePromptModal update={pendingUpdate} onDismiss={() => setPendingUpdate(null)} />
      )}
    </div>
  );
}
