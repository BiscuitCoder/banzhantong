import { useEffect, useState } from 'react';
import { Modal } from '../modal';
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

export default function SettingsPage() {
  const { setError, loadCatalog } = useWorkspace();
  const [message, notify] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [token, setToken] = useState('');
  const [remaining, tick] = useState(5);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    const end = performance.now() + 5000;
    const timer = setInterval(() => tick(Math.max(0, Math.ceil((end - performance.now()) / 1000))), 100);
    return () => clearInterval(timer);
  }, [token]);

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

  return (
    <>
      <section className="page-heading">
        <h1>系统设置</h1>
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
