import { useRef, useState } from 'react';
import { Modal } from '../modal';
import {
  formatBytes,
  openExternalUrl,
  restartApp,
  WEBSITE_URL,
  type AppUpdate,
} from '../updater';

type PromptPhase = 'prompt' | 'downloading' | 'ready' | 'error';

export function UpdatePromptModal({
  update,
  onDismiss,
}: {
  update: AppUpdate;
  onDismiss: () => void;
}) {
  const [phase, setPhase] = useState<PromptPhase>('prompt');
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const downloadedRef = useRef(0);

  async function handleDownloadAndInstall() {
    setPhase('downloading');
    setErrorMessage('');
    setDownloadedBytes(0);
    setTotalBytes(0);
    downloadedRef.current = 0;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          setTotalBytes(event.data.contentLength ?? 0);
        } else if (event.event === 'Progress') {
          downloadedRef.current += event.data.chunkLength;
          setDownloadedBytes(downloadedRef.current);
        } else if (event.event === 'Finished') {
          setPhase('ready');
        }
      });
      setPhase('ready');
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      setErrorMessage(raw ? `下载更新失败：${raw}` : '下载更新失败，请稍后重试。');
      setPhase('error');
    }
  }

  async function handleRestart() {
    try {
      await restartApp();
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      setErrorMessage(raw ? `重启应用失败：${raw}` : '重启应用失败，请手动重启。');
      setPhase('error');
    }
  }

  const progressPercent =
    totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : 0;

  return (
    <Modal
      title={`发现新版本 v${update.version}`}
      busy={phase === 'downloading'}
      onDismiss={onDismiss}
    >
      {phase === 'prompt' && (
        <>
          {update.body ? (
            <pre className="update-notes">{update.body}</pre>
          ) : (
            <p className="muted-copy">
              新版本已准备就绪，下载并重启后即可体验最新功能，本地相册和标注数据会完整保留。
            </p>
          )}
          <div className="feedback-actions">
            <button type="button" className="quiet-button" onClick={onDismiss}>
              稍后再说
            </button>
            <button type="button" className="primary-button" onClick={handleDownloadAndInstall}>
              立即更新
            </button>
          </div>
        </>
      )}

      {phase === 'downloading' && (
        <>
          <div className="update-card is-downloading" role="status">
            <div className="update-card-head">
              <strong>正在下载更新 v{update.version}</strong>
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
          <div className="feedback-actions">
            <button type="button" className="primary-button" disabled>
              正在下载…
            </button>
          </div>
        </>
      )}

      {phase === 'ready' && (
        <>
          <div className="update-card is-ready" role="status">
            <strong>更新已下载完成</strong>
            <p className="muted-copy">
              点击「立即重启并应用」即可升级，本地相册数据会完整保留。
            </p>
          </div>
          <div className="feedback-actions">
            <button type="button" className="quiet-button" onClick={onDismiss}>
              稍后重启
            </button>
            <button type="button" className="primary-button" onClick={handleRestart}>
              立即重启并应用
            </button>
          </div>
        </>
      )}

      {phase === 'error' && (
        <>
          <div className="update-card is-error" role="alert">
            <strong>{errorMessage}</strong>
            <p className="muted-copy">
              如网络受限，也可前往{' '}
              <button
                type="button"
                className="inline-link-button"
                onClick={() => openExternalUrl(`${WEBSITE_URL}/#download`)}
              >
                官网下载
              </button>
              。
            </p>
          </div>
          <div className="feedback-actions">
            <button type="button" className="quiet-button" onClick={onDismiss}>
              关闭
            </button>
            <button type="button" className="primary-button" onClick={handleDownloadAndInstall}>
              重试下载
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
