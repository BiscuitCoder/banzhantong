import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { exit } from '@tauri-apps/plugin-process';
import { useConfirmation } from '../../app/feedback-dialog';
import { fetchAnnouncementHistory, type AnnouncementItem } from '../announcement';
import type { PerformanceMode } from '../Shell';
import { Modal } from '../modal';
import { HealthRepairModal } from '../components/HealthRepairModal';
import { CHANGELOG, CHANGELOG_LABELS } from '../changelog';
import wechatQr from '../assets/wechat-qr.jpg';

const wechatQrSrc = typeof wechatQr === 'string' ? wechatQr : wechatQr.src;
import {
  checkAppUpdate,
  formatBytes,
  getAppVersion,
  GITHUB_URL,
  openExternalUrl,
  RELEASES_URL,
  restartApp,
  SUPPORT_EMAIL,
  WEBSITE_URL,
  type AppUpdate,
} from '../updater';

function MailIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

function GithubIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18" />
      <path d="M12 3a14 14 0 0 0 0 18" />
    </svg>
  );
}
import { api } from '../../app/shared';
import { useWorkspace } from '../../app/workspace';

const options = {
  classes: '标签组及标签列表（保留相册标签）',
  albums: '全部相册、标注及处理版',
  tags: '照片标注及无标签状态',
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
  mode,
  autoReason,
  onModeChange,
  availableUpdate = null,
  onUpdateChange,
}: {
  mode: PerformanceMode;
  autoReason?: string;
  onModeChange: (mode: PerformanceMode) => void;
  availableUpdate?: AppUpdate | null;
  onUpdateChange?: (update: AppUpdate | null) => void;
}) {
  const { albums, setError, loadCatalog } = useWorkspace();
  const { ask, confirmation } = useConfirmation();
  const navigate = useNavigate();
  const [message, notify] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [token, setToken] = useState('');
  const [remaining, tick] = useState(5);
  const [busy, setBusy] = useState(false);

  const [healthOpen, setHealthOpen] = useState(false);

  const [version, setVersion] = useState('');
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [announcementsOpen, setAnnouncementsOpen] = useState(false);
  const [announcementsLoading, setAnnouncementsLoading] = useState(false);
  const [announcementHistory, setAnnouncementHistory] = useState<AnnouncementItem[]>([]);
  const [qrZoomOpen, setQrZoomOpen] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>(
    availableUpdate ? 'available' : 'idle',
  );
  const [updateInfo, setUpdateInfo] = useState<AppUpdate | null>(availableUpdate);
  const [updateError, setUpdateError] = useState('');
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const downloadedRef = useRef(0);

  useEffect(() => {
    if (!availableUpdate) return;
    if (updateStatus === 'idle' || updateStatus === 'up-to-date') {
      setUpdateInfo(availableUpdate);
      setUpdateStatus('available');
    }
  }, [availableUpdate, updateStatus]);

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

  async function handleOpenAnnouncements() {
    setAnnouncementsOpen(true);
    setAnnouncementsLoading(true);
    try {
      const history = await fetchAnnouncementHistory();
      setAnnouncementHistory(history);
    } finally {
      setAnnouncementsLoading(false);
    }
  }

  function handleAnnouncementJump(link: string) {
    const target = link.trim();
    if (!target) return;
    if (target.startsWith('/')) {
      setAnnouncementsOpen(false);
      navigate(target);
    } else {
      void openExternalUrl(target);
    }
  }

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
        onUpdateChange?.(update);
      } else {
        setUpdateInfo(null);
        setUpdateStatus('up-to-date');
        onUpdateChange?.(null);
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
      {confirmation}
      <section className="page-heading">
        <h1>系统设置</h1>
      </section>

      <section className="panel stack settings-panel about-panel">
        <div className="about-header">
          <div className="about-title">
            <h2>关于与更新</h2>
            <p className="muted-copy">照片分分桌面版通过官方更新源（f.kkobj.xyz）与 GitHub Releases 备用源提供签名验证的在线更新。</p>
          </div>
          <div className="version-badges">
            <span className="version-badge" aria-label="当前版本">
              v{version || '…'}
            </span>
            {updateStatus === 'available' && updateInfo && (
              <span className="version-update-pill">
                <i className="version-update-dot" aria-hidden="true" />
                有新版本 v{updateInfo.version}
              </span>
            )}
          </div>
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
          <button className="quiet-button" onClick={handleOpenAnnouncements}>
            历史公告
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
          <div className="update-card is-available" role="alert">
            <div className="update-card-head">
              <strong className="update-alert-title">
                <i className="version-update-dot" aria-hidden="true" />
                已有新版本 v{updateInfo.version} 可更新
              </strong>
              {releaseDate && <span className="update-alert-date">{releaseDate}</span>}
            </div>
            <p className="update-alert-desc">
              建议更新至最新版本，支持应用内一键热更新，或前往官网手动下载安装包。
            </p>
            <div className="update-notes-box">
              <span className="update-notes-label">本次更新内容</span>
              {updateInfo.body ? (
                <pre className="update-notes">{updateInfo.body}</pre>
              ) : (
                <p className="muted-copy">包含功能改进与稳定性优化，建议更新到最新版本。</p>
              )}
            </div>
            <div className="update-card-actions">
              <button
                type="button"
                className="primary-button destructive"
                onClick={handleDownloadAndInstall}
              >
                立即热更新
              </button>
              <button
                type="button"
                className="quiet-button"
                onClick={() => openExternalUrl(`${WEBSITE_URL}/#download`)}
              >
                前往官网下载
              </button>
            </div>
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
              <button
                type="button"
                className="inline-link-button"
                onClick={() => openExternalUrl(`${WEBSITE_URL}/#download`)}
              >
                官网下载
              </button>
              {' '}或{' '}
              <button
                type="button"
                className="inline-link-button"
                onClick={() => openExternalUrl(RELEASES_URL)}
              >
                GitHub Releases
              </button>
              {' '}手动下载安装包。
            </p>
          </div>
        )}

        <div className="about-links" aria-label="官方链接">
          <button
            type="button"
            className="about-link-chip"
            onClick={() => openExternalUrl(WEBSITE_URL)}
          >
            <GlobeIcon />
            <span>访问官网 (f.kkobj.xyz)</span>
          </button>
          <button
            type="button"
            className="about-link-chip"
            onClick={() => openExternalUrl(GITHUB_URL)}
          >
            <GithubIcon />
            <span>GitHub 开源仓库</span>
          </button>
        </div>
      </section>

      <section className="panel stack settings-panel">
        <div className="perf-setting-row">
          <div className="settings-intro">
            <div className="perf-title-row">
              <h2>性能模式</h2>
              {mode === 'auto' && (
                <span
                  className={`perf-status-badge${autoReason ? ' is-light' : ''}`}
                  role="status"
                >
                  {autoReason === undefined
                    ? '正在检测电脑配置…'
                    : autoReason
                      ? `已自动开启轻量模式（${autoReason}）`
                      : '当前使用标准模式'}
                </span>
              )}
            </div>
            <p className="muted-copy">轻量模式减少动画和背景模糊，不影响原图和导出质量。</p>
          </div>
          <div className="segmented" role="group" aria-label="性能模式">
            {([['auto', '自动'], ['standard', '标准'], ['light', '轻量']] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={mode === value}
                className={mode === value ? 'active' : ''} onClick={() => onModeChange(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="panel stack settings-panel feedback-panel">
        <div className="settings-intro">
          <h2>反馈与交流</h2>
          <p className="muted-copy">
            欢迎使用照片分分！项目后续将持续开源维护，如果你在使用中有任何意见、功能建议或遇到问题，欢迎扫码添加作者微信、发送邮件，或在 GitHub 提交 Issue。
          </p>
        </div>
        <div className="feedback-body">
          <button
            type="button"
            className="wechat-qr-trigger"
            onClick={() => setQrZoomOpen(true)}
            aria-label="放大查看作者微信二维码"
          >
            <img className="wechat-qr-img" src={wechatQrSrc} alt="作者微信二维码（Keylen）" />
            <span className="wechat-qr-caption">微信扫码添加作者（点击放大）</span>
          </button>
          <div className="feedback-side">
            <div className="feedback-email-row">
              <MailIcon />
              <span className="feedback-email-text">{SUPPORT_EMAIL}</span>
              <button
                type="button"
                className="text-button feedback-copy-btn"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(SUPPORT_EMAIL);
                    notify(`已复制邮箱 ${SUPPORT_EMAIL}`);
                  } catch {
                    notify(`联系邮箱：${SUPPORT_EMAIL}`);
                  }
                }}
              >
                复制
              </button>
            </div>
            <div className="feedback-actions-group">
              <button
                type="button"
                className="quiet-button feedback-link-btn"
                onClick={() => openExternalUrl(GITHUB_URL)}
              >
                <GithubIcon />
                <span>GitHub 提建议</span>
              </button>
              <button
                type="button"
                className="quiet-button feedback-link-btn"
                onClick={() => openExternalUrl(WEBSITE_URL)}
              >
                <GlobeIcon />
                <span>访问官网</span>
              </button>
            </div>
            <p className="muted-copy feedback-note">
              反馈问题时附上版本号（v{version || '…'}）和系统类型，能帮助我更快定位与修复。
            </p>
          </div>
        </div>
      </section>

      <section className="panel stack settings-panel health-panel">
        <div className="perf-setting-row">
          <div className="settings-intro">
            <h2>应用自检与修复</h2>
            <p className="muted-copy">
              排查损坏图像、失效路径、异常缓存、孤立关联记录与失效导出记录。修复前自动备份数据库，不删除外部原图。
            </p>
          </div>
          <button
            type="button"
            className="quiet-button"
            disabled={busy}
            onClick={() => setHealthOpen(true)}
          >
            开始自检
          </button>
        </div>
      </section>

      {healthOpen && (
        <HealthRepairModal
          validAlbumIds={albums.map((a) => a.id)}
          onRepaired={loadCatalog}
          onDismiss={() => setHealthOpen(false)}
        />
      )}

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

      <section className="panel settings-panel exit-panel">
        <div className="exit-row">
          <div className="exit-copy">
            <h2>退出应用</h2>
            <p className="muted-copy">关闭并完全退出照片分分。如需保留当前进度，点击窗口关闭按钮可最小化到后台。</p>
          </div>
          <button
            type="button"
            className="primary-button destructive exit-button"
            disabled={busy || updateStatus === 'downloading'}
            onClick={async () => {
              if (await ask({
                title: '退出照片分分？',
                message: '退出会中断正在进行的任务。想保留当前进度，可以点击窗口关闭按钮最小化。',
                action: '退出应用',
              })) {
                await exit(0).catch((error) => setError(String(error)));
              }
            }}
          >
            退出应用
          </button>
        </div>
      </section>

      {message && (
        <button className="toast" role="status" onClick={() => notify('')}>
          <span>{message}</span>
          <span aria-hidden="true">×</span>
        </button>
      )}

      {qrZoomOpen && (
        <Modal title="添加作者微信" onDismiss={() => setQrZoomOpen(false)}>
          <div className="wechat-qr-modal">
            <img src={wechatQrSrc} alt="作者微信二维码（Keylen）" />
            <p className="muted-copy">使用微信扫一扫添加好友，欢迎交流使用体验或反馈问题。</p>
          </div>
          <div className="feedback-actions">
            <button className="primary-button" onClick={() => setQrZoomOpen(false)}>
              关闭
            </button>
          </div>
        </Modal>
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

      {announcementsOpen && (
        <Modal title="历史公告" wide onDismiss={() => setAnnouncementsOpen(false)}>
          {announcementsLoading ? (
            <p className="muted-copy announcement-history-empty">正在加载历史公告…</p>
          ) : announcementHistory.length === 0 ? (
            <p className="muted-copy announcement-history-empty">暂无历史公告。</p>
          ) : (
            <div className="announcement-history-list">
              {announcementHistory.map((item) => {
                const tone = item.tone ?? 'update';
                const hasLink = Boolean(item.link && item.link.trim());
                return (
                  <article key={item.id} className="announcement-history-item">
                    <header className="announcement-history-head">
                      <div className="announcement-history-meta">
                        <span className={`announcement-history-badge is-${tone}`}>
                          {item.badge || '公告'}
                        </span>
                        {item.title && <strong>{item.title}</strong>}
                      </div>
                      {item.date && <span className="muted-copy">{item.date}</span>}
                    </header>
                    <p className="announcement-history-content">{item.content}</p>
                    {hasLink && (
                      <button
                        type="button"
                        className="text-button announcement-history-link"
                        onClick={() => handleAnnouncementJump(item.link!)}
                      >
                        {item.linkText || '查看详情'} ↗
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
          <div className="feedback-actions">
            <button className="primary-button" onClick={() => setAnnouncementsOpen(false)}>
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
