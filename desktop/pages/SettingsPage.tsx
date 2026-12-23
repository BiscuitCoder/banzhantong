import { useEffect, useRef, useState } from 'react';
import { Modal } from '../modal';
import { CHANGELOG, CHANGELOG_LABELS } from '../changelog';
import {
  checkAppUpdate,
  formatBytes,
  getAppVersion,
  RELEASES_URL,
  restartApp,
  type Update,
} from '../updater';
import { api } from '../../app/shared';
import { useWorkspace } from '../../app/workspace';

const options = {
  classes: '班级及孩子名单（保留相册名单）',
  albums: '全部相册、标注及处理版',
  tags: '照片标注及无人状态',
  exports: '导出记录',
};
type Item = keyof typeof options;
const all = Object.keys(options) as Item[];

type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'error';

function formatReleaseDate(date?: string): string {
  if (!date) return '';
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function SettingsPage({
  onUpdateFound,
}: {
  onUpdateFound?: (found: boolean) => void;
}) {
  const { setError, loadCatalog } = useWorkspace();
  const [message, notify] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [token, setToken] = useState('');
  const [remaining, tick] = useState(5);
  const [busy, setBusy] = useState(false);

  const [version, setVersion] = useState('');
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>('idle');
  const [updateInfo, setUpdateInfo] = useState<Update | null>(null);
  const [updateError, setUpdateError] = useState('');
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const downloadedRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    getAppVersion().then((v) => {
      if (!cancelled) setVersion(v);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    const end = performance.now() + 5000;
    const timer = setInterval(() => tick(Math.max(0, Math.ceil((end - performance.now()) / 1000))), 100);
    return () => clearInterval(timer);
  }, [token]);

  async function handleCheckUpdate() {
    setUpdateStatus('checking');
    setUpdateError('');
    setDownloadedBytes(0);
    setTotalBytes(0);
    downloadedRef.current = 0;
    try {
      const update = await checkAppUpdate();
      if (update) {
        setUpdateInfo(update);
        setUpdateStatus('available');
        onUpdateFound?.(true);
      } else {
        setUpdateInfo(null);
        setUpdateStatus('up-to-date');
        onUpdateFound?.(false);
      }
    } catch (e) {
      setUpdateError((e as Error).message || '检查更新失败，请稍后重试。');
      setUpdateStatus('error');
    }
  }

  async function handleDownloadAndInstall() {
    if (!updateInfo) return;
    setUpdateStatus('downloading');
    setUpdateError('');
    setDownloadedBytes(0);
    setTotalBytes(0);
    downloadedRef.current = 0;
    try {
      await updateInfo.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          setTotalBytes(event.data.contentLength ?? 0);
        } else if (event.event === 'Progress') {
          downloadedRef.current += event.data.chunkLength;
          setDownloadedBytes(downloadedRef.current);
        } else if (event.event === 'Finished') {
          setUpdateStatus('ready');
        }
      });
      setUpdateStatus('ready');
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      setUpdateError(raw ? `下载更新失败：${raw}` : '下载更新失败，请稍后重试。');
      setUpdateStatus('error');
    }
  }

  async function handleRestart() {
    try {
      await restartApp();
    } catch (e) {
      setError((e as Error).message || '重启应用失败，请手动重启。');
    }
  }

  async function reset(action: 'prepare' | 'cancel' | 'confirm') {
    setBusy(true);
    notify('');
    try {
      const value = await api<string>('reset/' + action, { items, token });
      if (action === 'prepare') {
        tick(5);
        setToken(value);
      } else {
        setToken('');
        if (action === 'confirm') {
          setItems([]);
          await loadCatalog();
          notify('已重置所选数据');
        }
      }
    } catch (e) {
      setToken('');
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const progressPercent =
    totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : 0;
  const releaseDate = formatReleaseDate(updateInfo?.date);

  return (
    <>
      <section className="page-heading">
        <h1>系统设置</h1>
      </section>

      <section className="panel stack settings-panel about-panel">
        <div className="about-header">
          <div className="about-title">
            <h2>关于与更新</h2>
            <p className="muted-copy">班照通桌面版通过 GitHub Releases 提供签名验证的在线更新。</p>
          </div>
          <span className="version-badge" aria-label="当前版本">
            v{version || '…'}
          </span>
        </div>

        <div className="update-actions">
          {(updateStatus === 'idle' || updateStatus === 'up-to-date' || updateStatus === 'error') && (
            <button className="primary-button" onClick={handleCheckUpdate}>
              {updateStatus === 'error' ? '重试检查' : '检查更新'}
            </button>
          )}
          {updateStatus === 'checking' && (
            <button className="primary-button" disabled>
              正在检查更新…
            </button>
          )}
          {updateStatus === 'available' && (
            <button className="primary-button" onClick={handleDownloadAndInstall}>
              立即下载更新
            </button>
          )}
          {updateStatus === 'downloading' && (
            <button className="primary-button" disabled>
              正在下载…{totalBytes > 0 ? ` ${progressPercent}%` : ''}
            </button>
          )}
          {updateStatus === 'ready' && (
            <button className="primary-button" onClick={handleRestart}>
              立即重启并应用
            </button>
          )}
          <button className="quiet-button" onClick={() => setChangelogOpen(true)}>
            更新日志
          </button>
          {updateStatus === 'available' && (
            <button
              className="text-button"
              onClick={handleCheckUpdate}
            >
              重新检查
            </button>
          )}
        </div>

        {updateStatus === 'up-to-date' && (
          <div className="update-card is-latest" role="status">
            <strong>当前已是最新版本</strong>
            <p className="muted-copy">版本 v{version || '…'} 已是最新正式版。</p>
          </div>
        )}

        {updateStatus === 'available' && updateInfo && (
          <div className="update-card is-available" role="status">
            <div className="update-card-head">
              <strong>发现新版本 v{updateInfo.version}</strong>
              {releaseDate && <span className="muted-copy">{releaseDate}</span>}
            </div>
            {updateInfo.body ? (
              <pre className="update-notes">{updateInfo.body}</pre>
            ) : (
              <p className="muted-copy">包含功能改进与稳定性优化，建议更新到最新版本。</p>
            )}
          </div>
        )}

        {updateStatus === 'downloading' && (
          <div className="update-card is-downloading" role="status">
            <div className="update-card-head">
              <strong>正在下载更新 v{updateInfo?.version}</strong>
              <span className="muted-copy">
                {totalBytes > 0
                  ? `${formatBytes(downloadedBytes)} / ${formatBytes(totalBytes)} (${progressPercent}%)`
                  : formatBytes(downloadedBytes)}
              </span>
            </div>
            <div
              className="update-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={totalBytes > 0 ? progressPercent : undefined}
            >
              <div
                className={`update-progress-bar ${totalBytes > 0 ? '' : 'indeterminate'}`}
                style={totalBytes > 0 ? { width: `${progressPercent}%` } : undefined}
              />
            </div>
          </div>
        )}

        {updateStatus === 'ready' && (
          <div className="update-card is-ready" role="status">
            <strong>更新已下载完成</strong>
            <p className="muted-copy">点击「立即重启并应用」即可完成升级，重启后本地相册数据会完整保留。</p>
          </div>
        )}

        {updateStatus === 'error' && (
          <div className="update-card is-error" role="alert">
            <strong>{updateError}</strong>
            <p className="muted-copy">
              如网络受限，也可前往{' '}
              <a href={RELEASES_URL} target="_blank" rel="noreferrer">
                GitHub Releases
              </a>{' '}
              手动下载安装包。
            </p>
          </div>
        )}
      </section>

      <section className="panel stack settings-panel">
        <div className="settings-intro">
          <h2>重置数据</h2>
          <p className="muted-copy">选择需要清理的数据范围。外部原图和已导出的独立归档不会被删除。</p>
        </div>
        <div className="settings-options">
          <label className={`settings-option settings-option-all ${items.length === all.length ? 'selected' : ''}`}>
            <input
              type="checkbox"
              checked={items.length === all.length}
              onChange={(e) => setItems(e.target.checked ? all : [])}
            />
            <span>全部重置</span>
          </label>
          {all.map((k) => (
            <label key={k} className={`settings-option ${items.includes(k) ? 'selected' : ''}`}>
              <input
                type="checkbox"
                checked={items.includes(k)}
                onChange={(e) => setItems(e.target.checked ? [...items, k] : items.filter((i) => i !== k))}
              />
              <span>{options[k]}</span>
            </label>
          ))}
        </div>
        <div className="settings-actions">
          <button
            className="quiet-button danger"
            disabled={!items.length || busy}
            onClick={() => reset('prepare')}
          >
            重置所选数据
          </button>
        </div>
      </section>

      {message && (
        <button className="toast" role="status" onClick={() => notify('')}>
          <span>{message}</span>
          <span aria-hidden="true">×</span>
        </button>
      )}

      {changelogOpen && (
        <Modal title="更新日志" wide onDismiss={() => setChangelogOpen(false)}>
          <div className="changelog-list">
            {CHANGELOG.map((entry) => (
              <article key={entry.version} className="changelog-entry">
                <header className="changelog-head">
                  <strong>v{entry.version}</strong>
                  <span className="muted-copy">{entry.date}</span>
                </header>
                <p className="changelog-summary">{entry.summary}</p>
                <ul className="changelog-items">
                  {entry.items.map((item, idx) => (
                    <li key={idx}>
                      <span className={`changelog-tag tag-${item.type}`}>
                        {CHANGELOG_LABELS[item.type]}
                      </span>
                      <span>{item.text}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
          <div className="feedback-actions">
            <button className="primary-button" onClick={() => setChangelogOpen(false)}>
              知道了
            </button>
          </div>
        </Modal>
      )}

      {token && (
        <Modal title="确认永久清除？" busy={busy} onDismiss={() => reset('cancel')}>
          <ul className="confirm-reset-list">
            {items.map((k) => (
              <li key={k}>{options[k]}</li>
            ))}
          </ul>
          <p className="muted-copy">无法撤销。外部原图、已导出的文件和旧版图库会保留。</p>
          <div className="feedback-actions">
            <button className="quiet-button" disabled={busy} onClick={() => reset('cancel')}>
              取消
            </button>
            <button
              className="primary-button destructive"
              disabled={busy || remaining > 0}
              onClick={() => reset('confirm')}
            >
              确认重置{remaining > 0 ? '（' + remaining + ' 秒）' : ''}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
