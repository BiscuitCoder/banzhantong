import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '../modal';
import { api } from '../../app/shared';

export type HealthCheckItem = {
  id: string;
  title: string;
  status: 'ok' | 'warn';
  count: number;
  detail: string;
  sizeLabel?: string | null;
  samples: string[];
  repairable: boolean;
};

type HealthReport = {
  healthy: boolean;
  items: HealthCheckItem[];
};

const LOCAL_PREF_KEYS = {
  lastAlbum: 'zpf:lastAlbumId',
  perfMode: 'zpf:performanceMode',
  dismissed: 'zpf:announcementDismissed',
} as const;

function checkLocalPrefs(validAlbumIds?: Set<string>): HealthCheckItem {
  const samples: string[] = [];
  const lastAlbum = localStorage.getItem(LOCAL_PREF_KEYS.lastAlbum);
  if (lastAlbum && validAlbumIds && validAlbumIds.size > 0 && !validAlbumIds.has(lastAlbum)) {
    samples.push('上次打开的相册已删除');
  }
  const perfMode = localStorage.getItem(LOCAL_PREF_KEYS.perfMode);
  if (perfMode && !['auto', 'standard', 'light'].includes(perfMode)) {
    samples.push('性能模式配置值异常');
  }
  const dismissed = localStorage.getItem(LOCAL_PREF_KEYS.dismissed);
  if (dismissed) {
    try {
      const parsed = JSON.parse(dismissed);
      if (!Array.isArray(parsed)) samples.push('已读公告缓存格式异常');
    } catch {
      samples.push('已读公告缓存损坏');
    }
  }
  const count = samples.length;
  return {
    id: 'localPrefs',
    title: '本地偏好与界面缓存',
    status: count === 0 ? 'ok' : 'warn',
    count,
    detail:
      count === 0
        ? '界面偏好与状态缓存均正常。'
        : '检测到失效的相册记忆或损坏的本地状态缓存，可安全重置。',
    samples,
    repairable: count > 0,
  };
}

function repairLocalPrefs(validAlbumIds?: Set<string>): number {
  let fixed = 0;
  const lastAlbum = localStorage.getItem(LOCAL_PREF_KEYS.lastAlbum);
  if (lastAlbum && validAlbumIds && validAlbumIds.size > 0 && !validAlbumIds.has(lastAlbum)) {
    localStorage.removeItem(LOCAL_PREF_KEYS.lastAlbum);
    fixed += 1;
  }
  const perfMode = localStorage.getItem(LOCAL_PREF_KEYS.perfMode);
  if (perfMode && !['auto', 'standard', 'light'].includes(perfMode)) {
    localStorage.removeItem(LOCAL_PREF_KEYS.perfMode);
    fixed += 1;
  }
  const dismissed = localStorage.getItem(LOCAL_PREF_KEYS.dismissed);
  if (dismissed) {
    try {
      const parsed = JSON.parse(dismissed);
      if (!Array.isArray(parsed)) {
        localStorage.removeItem(LOCAL_PREF_KEYS.dismissed);
        fixed += 1;
      }
    } catch {
      localStorage.removeItem(LOCAL_PREF_KEYS.dismissed);
      fixed += 1;
    }
  }
  return fixed;
}

export function HealthRepairModal({
  validAlbumIds,
  emergency = false,
  onRepaired,
  onDismiss,
}: {
  validAlbumIds?: string[];
  emergency?: boolean;
  onRepaired?: () => void | Promise<void>;
  onDismiss: () => void;
}) {
  const validIdsKey = validAlbumIds ? validAlbumIds.join('\0') : null;
  const validSet = useMemo(
    () => (validIdsKey === null ? undefined : new Set(validIdsKey ? validIdsKey.split('\0') : [])),
    [validIdsKey],
  );
  const startedRef = useRef(false);
  const [report, setReport] = useState<HealthReport | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState<'idle' | 'checking' | 'repairing'>('checking');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [didRepair, setDidRepair] = useState(false);

  const runCheck = useCallback(async (keepMessage = false) => {
    setBusy('checking');
    setError('');
    if (!keepMessage) setMessage('');
    try {
      const backend = await api<HealthReport>('health/check', {});
      const localItem = checkLocalPrefs(validSet);
      const mergedItems = [...backend.items, localItem];
      const healthy = mergedItems.every((item) => item.status === 'ok');
      setReport({ healthy, items: mergedItems });
      setSelected(
        mergedItems
          .filter((item) => item.status === 'warn' && item.repairable)
          .map((item) => item.id),
      );
      if (!keepMessage) {
        setMessage(
          healthy
            ? '自检完成，当前应用状态健康，未发现异常。'
            : '自检完成，请勾选需要修复的项目。',
        );
      }
    } catch (e) {
      setError((e as Error).message || '无法完成自检，请重试。');
    } finally {
      setBusy('idle');
    }
  }, [validSet]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void runCheck(false);
  }, [runCheck]);

  async function runRepair() {
    if (!selected.length) return;
    setBusy('repairing');
    setError('');
    setMessage('');
    try {
      let totalFixed = 0;
      const backendItems = selected.filter((id) => id !== 'localPrefs');
      if (backendItems.length > 0) {
        const result = await api<{ totalFixed: number }>('health/repair', {
          items: backendItems,
        });
        totalFixed += result?.totalFixed ?? 0;
      }
      if (selected.includes('localPrefs')) {
        totalFixed += repairLocalPrefs(validSet);
      }
      setDidRepair(true);
      await onRepaired?.();
      setMessage(
        totalFixed > 0
          ? `已安全修复 ${totalFixed} 项问题（外部原图未删除，数据库已自动备份）。`
          : '所选项无需额外清理，应用状态正常。',
      );
      await runCheck(true);
    } catch (e) {
      setError((e as Error).message || '修复失败，请重试。');
      setBusy('idle');
    }
  }

  const hasRepairable = Boolean(
    report?.items.some((i) => i.status === 'warn' && i.repairable),
  );

  return (
    <Modal title="应用自检与修复" wide busy={busy !== 'idle'} onDismiss={onDismiss}>
      <div className="stack health-modal-body">
        <div className="health-modal-summary">
          <p className="muted-copy">
            排查损坏图像、失效路径、异常缓存、孤立关联记录与失效导出记录。修复前自动备份数据库，不删除外部原图。
          </p>
          {report && (
            <span
              className={`perf-status-badge${report.healthy ? '' : ' is-warn'}`}
              role="status"
            >
              {report.healthy
                ? '状态健康'
                : `发现 ${report.items.filter((i) => i.status === 'warn').length} 类待处理项`}
            </span>
          )}
        </div>

        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}

        {message && (
          <p className="muted-copy health-message" role="status">
            {message}
          </p>
        )}

        {busy === 'checking' && !report && (
          <p className="muted-copy" role="status">
            正在全面检测数据库、文件索引与本地缓存…
          </p>
        )}

        {report && (
          <div className="health-list" role="list" aria-label="自检结果">
            {report.items.map((item) => {
              const isWarn = item.status === 'warn';
              const checked = selected.includes(item.id);
              return (
                <div
                  key={item.id}
                  className={`health-row${isWarn ? ' is-warn' : ''}`}
                  role="listitem"
                >
                  <div className="health-row-main">
                    {isWarn && item.repairable ? (
                      <input
                        type="checkbox"
                        aria-label={`修复 ${item.title}`}
                        checked={checked}
                        disabled={busy !== 'idle'}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? [...selected, item.id]
                              : selected.filter((id) => id !== item.id),
                          )
                        }
                      />
                    ) : (
                      <span
                        className={`health-dot${isWarn ? ' is-warn' : ''}`}
                        aria-hidden="true"
                      />
                    )}
                    <div className="health-row-copy">
                      <div className="health-row-title">
                        <strong>{item.title}</strong>
                        <span className={`health-badge${isWarn ? ' is-warn' : ''}`}>
                          {isWarn
                            ? item.sizeLabel
                              ? `${item.count} 项 · ${item.sizeLabel}`
                              : `${item.count} 项`
                            : '正常'}
                        </span>
                      </div>
                      <p className="muted-copy">{item.detail}</p>
                      {item.samples.length > 0 && (
                        <div className="health-samples">
                          {item.samples.map((s) => (
                            <span key={s} className="health-sample-chip" title={s}>
                              {s}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="actions split health-modal-actions">
          <button
            type="button"
            className="quiet-button"
            disabled={busy !== 'idle'}
            onClick={() => void runCheck(false)}
          >
            {busy === 'checking' ? '正在自检…' : '重新自检'}
          </button>
          <div className="actions">
            {emergency && didRepair ? (
              <button
                type="button"
                className="primary-button"
                onClick={() => window.location.reload()}
              >
                重新加载应用
              </button>
            ) : (
              <button
                data-dismiss
                type="button"
                className="quiet-button"
                disabled={busy !== 'idle'}
                onClick={onDismiss}
              >
                关闭
              </button>
            )}
            {hasRepairable && (
              <button
                type="button"
                className="primary-button"
                disabled={!selected.length || busy !== 'idle'}
                onClick={() => void runRepair()}
              >
                {busy === 'repairing'
                  ? '正在修复…'
                  : `一键修复所选项（${selected.length}）`}
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
