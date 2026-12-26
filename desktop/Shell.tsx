import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AlbumView as Home } from '../app/page';
import { FeedbackDialog } from '../app/feedback-dialog';
import { LoadingState } from '../app/components/LoadingState';
import { api } from '../app/shared';
import { useWorkspace } from '../app/workspace';
import { Sidebar } from './components/Sidebar';
import { AnnouncementBar } from './components/AnnouncementBar';
import { UpdatePromptModal } from './components/UpdatePromptModal';
import { HealthRepairModal } from './components/HealthRepairModal';
import {
  dismissAnnouncement,
  fetchActiveAnnouncement,
  type AnnouncementItem,
} from './announcement';
import { checkAppUpdate, type AppUpdate } from './updater';

const ClassesPage = lazy(() => import('./pages/ClassesPage'));
const Exports = lazy(() => import('../app/exports/page'));
const ToolsHubPage = lazy(() => import('./pages/ToolsHubPage'));
const BatchRenamePage = lazy(() => import('./pages/BatchRenamePage'));
const BatchConvertPage = lazy(() => import('./pages/BatchConvertPage'));
const Tools = lazy(() => import('../app/tools/page'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const AlbumEditorModal = lazy(() => import('./components/AlbumEditorModal'));

export type PerformanceMode = 'auto' | 'standard' | 'light';
const modeKey = 'zpf:performanceMode';

export function Shell() {
  const [mode, setMode] = useState<PerformanceMode>(() => {
    const saved = localStorage.getItem(modeKey);
    return saved === 'light' || saved === 'standard' ? saved : 'auto';
  });
  const [hardware, setHardware] = useState<{ intelMac: boolean; threads: number | null }>();
  useEffect(() => {
    api<NonNullable<typeof hardware>>('hardware').then(setHardware).catch(() => {
      setHardware({ intelMac: false, threads: navigator.hardwareConcurrency || null });
    });
  }, []);
  const reason = hardware?.intelMac ? 'Intel Mac'
    : hardware?.threads && hardware.threads <= 4 ? `可用逻辑处理器 ${hardware.threads} 个` : '';
  const light = mode === 'light' || (mode === 'auto' && Boolean(reason));
  const { albums, albumId, stats, loading, error, setError, loadCatalog } = useWorkspace();
  const [collapsed, setCollapsed] = useState(window.innerWidth < 900);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdate | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<AppUpdate | null>(null);
  const hasUpdate = Boolean(availableUpdate);
  const [announcement, setAnnouncement] = useState<AnnouncementItem | null>(null);
  const [healthOpen, setHealthOpen] = useState(false);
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
  const readsPhotos =
    page.pathname === '/' ||
    page.pathname === '/watermark' ||
    page.pathname === '/rename' ||
    page.pathname === '/convert';

  // Unedited files only exist in the temporary listing populated by the scan.
  const [scannedAlbum, setScannedAlbum] = useState('');
  const scanning = readsPhotos && albumId !== '' && scannedAlbum !== albumId;
  const initialScan = scanning && scannedAlbum === '';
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
      })
      .finally(() => {
        if (!cancelled) setScannedAlbum(albumId);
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

  const activeLocation = editor ? (background ?? '/') : location;
  const viewKey = typeof activeLocation === 'string'
    ? activeLocation.split('?')[0]
    : activeLocation.pathname;
  const fallback = <LoadingState variant="page" />;

  return (
    <div data-light={light || undefined} className={'app-shell bzt ' + (collapsed ? 'sidebar-collapsed' : '')}>
      {!collapsed && <button className="shade" aria-label="关闭导航" onClick={() => setCollapsed(true)} />}
      <Sidebar
        albums={albums}
        albumId={albumId}
        collapsed={collapsed}
        hasUpdate={hasUpdate}
        canGoBack={canGoBack}
        onBack={back}
        onCollapseChange={setCollapsed}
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
        {error && (
          <FeedbackDialog
            title="操作失败"
            message={error}
            action="自检与修复"
            onClose={(accepted) => {
              setError('');
              if (accepted) setHealthOpen(true);
            }}
          />
        )}
        {initialScan && <LoadingState variant="grid" label="正在扫描相册文件…" />}
        {!loading && !initialScan && (
          <div key={viewKey} className={'view-stage' + (scanning ? ' is-scanning' : '')}>
            <Suspense fallback={fallback}>
              <Routes location={activeLocation}>
                <Route path="/" element={<Home ready={!scanning} />} />
                <Route path="/classes" element={<ClassesPage />} />
                <Route path="/exports" element={<Exports />} />
                <Route path="/tools" element={<ToolsHubPage />} />
                <Route path="/rename" element={<BatchRenamePage />} />
                <Route path="/convert" element={<BatchConvertPage />} />
                <Route path="/watermark" element={<Tools />} />
                <Route
                  path="/settings"
                  element={
                    <SettingsPage
                      mode={mode}
                      autoReason={hardware ? reason : undefined}
                      onModeChange={(next) => {
                        setMode(next);
                        localStorage.setItem(modeKey, next);
                      }}
                      availableUpdate={availableUpdate}
                      onUpdateChange={setAvailableUpdate}
                    />
                  }
                />
              </Routes>
            </Suspense>
          </div>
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
      {healthOpen && (
        <HealthRepairModal
          validAlbumIds={albums.map((a) => a.id)}
          onRepaired={loadCatalog}
          onDismiss={() => setHealthOpen(false)}
        />
      )}
    </div>
  );
}
