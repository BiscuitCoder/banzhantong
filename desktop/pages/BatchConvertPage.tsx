import { useEffect, useState } from 'react';
import { EmptyState } from '../../app/components/EmptyState';
import { FeedbackDialog } from '../../app/feedback-dialog';
import { api, Icon, Select } from '../../app/shared';
import { useWorkspace } from '../../app/workspace';
import { fileExtension, getFileVisual } from '../../lib/file-type';
import type { PhotoList } from '../../lib/types';
import { Modal } from '../modal';

type SourceKind = 'album' | 'folder';
type TargetFormat = 'jpg' | 'png' | 'webp';

type ConvertFile = {
  key: string;
  photoId?: string;
  sourcePath?: string;
  name: string;
  ext: string;
};

type ConvertResult = {
  succeeded: number;
  failed: number;
  failures: { name: string; error: string }[];
  inputBytes: number;
  outputBytes: number;
  outputDir: string;
};

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function BatchConvertPage() {
  const { albums, albumId: activeAlbumId } = useWorkspace();
  const [sourceKind, setSourceKind] = useState<SourceKind>(activeAlbumId ? 'album' : 'folder');
  const [targetAlbumId, setTargetAlbumId] = useState(activeAlbumId || albums[0]?.id || '');
  const [folderPath, setFolderPath] = useState('');
  const [files, setFiles] = useState<ConvertFile[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const [format, setFormat] = useState<TargetFormat>('jpg');
  const [quality, setQuality] = useState(85);
  const [maxEdge, setMaxEdge] = useState('0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ConvertResult | null>(null);

  useEffect(() => {
    if (!targetAlbumId && albums[0]?.id) setTargetAlbumId(albums[0].id);
  }, [albums, targetAlbumId]);

  useEffect(() => {
    if (sourceKind !== 'album' || !targetAlbumId) return;
    let cancelled = false;
    setLoading(true);
    setResult(null);
    api<PhotoList>(`albums/${targetAlbumId}/photos`)
      .then(({ photos }) => {
        if (cancelled) return;
        const next: ConvertFile[] = photos
          .filter((p) => !p.trashed && getFileVisual(p.name).tone === 'image')
          .map((p) => ({
            key: `album:${p.id}`,
            photoId: p.id,
            name: p.name,
            ext: fileExtension(p.name).toUpperCase() || 'IMG',
          }));
        setFiles(next);
        setSelected(next.map((f) => f.key));
      })
      .catch((e) => {
        if (!cancelled) setError((e as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sourceKind, targetAlbumId]);

  async function pickSourceFolder() {
    try {
      const picked = await api<string | null>('tools/pick-folder', { title: '选择包含图片的文件夹' });
      if (!picked) return;
      setLoading(true);
      setResult(null);
      const scanned = await api<{
        dir: string;
        files: { path: string; name: string; ext: string; isImage: boolean }[];
      }>('tools/scan-folder', { path: picked });
      setFolderPath(scanned.dir);
      const next: ConvertFile[] = scanned.files
        .filter((f) => f.isImage)
        .map((f) => ({
          key: `file:${f.path}`,
          sourcePath: f.path,
          name: f.name,
          ext: f.ext.toUpperCase(),
        }));
      setFiles(next);
      setSelected(next.map((f) => f.key));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function execute() {
    const active = files.filter((f) => selected.includes(f.key));
    if (!active.length) return;
    setError('');
    setResult(null);
    const outputDir = await api<string | null>('tools/pick-folder', { title: '选择转换后的输出文件夹' });
    if (!outputDir) return;

    setBusy(true);
    try {
      const res = await api<ConvertResult>('tools/convert', {
        format,
        quality,
        maxEdge: Number(maxEdge) || 0,
        outputDir,
        entries: active.map((f) => ({
          photoId: f.photoId,
          sourcePath: f.sourcePath,
          name: f.name,
        })),
      });
      setResult(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const allChecked = files.length > 0 && selected.length === files.length;
  const savedPercent =
    result && result.inputBytes > 0
      ? Math.round(((result.inputBytes - result.outputBytes) / result.inputBytes) * 100)
      : 0;

  return (
    <>
      {error && <FeedbackDialog title="批量转换失败" message={error} onClose={() => setError('')} />}
      <section className="page-heading">
        <h1>批量改格式与压缩</h1>
      </section>

      <section className="tool-config-card">
        <div className="tool-config-row">
          <div className="segmented" role="group" aria-label="图片来源">
            <button
              type="button"
              className={sourceKind === 'album' ? 'active' : ''}
              disabled={!albums.length}
              onClick={() => setSourceKind('album')}
            >
              相册照片
            </button>
            <button
              type="button"
              className={sourceKind === 'folder' ? 'active' : ''}
              onClick={() => {
                setSourceKind('folder');
                if (!folderPath) {
                  setFiles([]);
                  setSelected([]);
                }
              }}
            >
              本地文件夹
            </button>
          </div>
          {sourceKind === 'album' ? (
            <Select
              size="sm"
              label="选择相册"
              value={targetAlbumId}
              options={albums.map((a) => ({ value: a.id, label: a.name }))}
              disabled={!albums.length}
              onChange={setTargetAlbumId}
            />
          ) : (
            <div className="actions">
              <button type="button" className="quiet-button" onClick={() => void pickSourceFolder()}>
                <Icon name="folder" size={15} />
                {folderPath ? '切换文件夹' : '选择文件夹'}
              </button>
              {folderPath && <span className="muted-copy tool-path-label" title={folderPath}>{folderPath}</span>}
            </div>
          )}
        </div>

        <div className="tool-config-row">
          <div className="segmented" role="group" aria-label="目标格式">
            {(['jpg', 'png', 'webp'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                className={format === fmt ? 'active' : ''}
                onClick={() => setFormat(fmt)}
              >
                {fmt.toUpperCase()}
              </button>
            ))}
          </div>
          <Select
            size="sm"
            label="尺寸限制"
            value={maxEdge}
            options={[
              { value: '0', label: '保持原尺寸' },
              { value: '2560', label: '长边 ≤ 2560px' },
              { value: '1920', label: '长边 ≤ 1920px' },
              { value: '1280', label: '长边 ≤ 1280px' },
              { value: '800', label: '长边 ≤ 800px' },
            ]}
            onChange={setMaxEdge}
          />
          {format === 'jpg' ? (
            <label className="tool-range">
              <span>画质 {quality}%</span>
              <input
                type="range"
                min={40}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
              />
            </label>
          ) : (
            <span className="muted-copy">
              {format === 'webp' ? '无损 WebP 编码' : '无损 PNG 编码'} · 输出到新文件夹不改动原图
            </span>
          )}
        </div>
      </section>

      {result && (
        <Modal title="转换完成" onDismiss={() => setResult(null)}>
          <div className="tool-result-modal">
            <p className="tool-result-summary">
              已成功转换 <strong>{result.succeeded}</strong> 张图片
              {result.failed > 0 && <span className="tool-result-failed">，失败 {result.failed} 张</span>}
              {result.inputBytes > 0 && (
                <>
                  {' '}· {fmtSize(result.inputBytes)} → {fmtSize(result.outputBytes)}
                  {savedPercent > 0 ? `（节省 ${savedPercent}%）` : ''}
                </>
              )}
            </p>
            <div className="tool-result-path" title={result.outputDir}>
              <span>输出目录</span>
              <code>{result.outputDir}</code>
            </div>
            {result.failures.length > 0 && (
              <ul className="tool-result-failures">
                {result.failures.slice(0, 8).map((item, idx) => (
                  <li key={`${item.name}-${idx}`}>
                    <span>{item.name}</span>
                    <span className="muted-copy">{item.error}</span>
                  </li>
                ))}
                {result.failures.length > 8 && (
                  <li className="muted-copy">其余 {result.failures.length - 8} 项失败未展开</li>
                )}
              </ul>
            )}
            <div className="actions tool-result-actions">
              <button type="button" className="quiet-button" data-dismiss onClick={() => setResult(null)}>
                关闭
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  const dir = result.outputDir;
                  setResult(null);
                  api('tools/open-folder', { path: dir }).catch((e) => setError((e as Error).message));
                }}
              >
                <Icon name="folder" size={15} />
                打开输出目录
              </button>
            </div>
          </div>
        </Modal>
      )}

      {!loading && !files.length ? (
        <EmptyState
          compact
          icon="folder"
          title={sourceKind === 'folder' ? '请选择一个包含图片的文件夹' : '当前相册暂无可转换图片'}
          description="支持 JPG、PNG、WebP、GIF、BMP、TIFF（macOS 额外支持 HEIC）。"
        />
      ) : (
        <section className="tool-table-wrap" aria-label="待转换图片">
          <div className="tool-table-row tool-table-head is-convert">
            <input
              type="checkbox"
              aria-label="全选图片"
              checked={allChecked}
              onChange={(e) => setSelected(e.target.checked ? files.map((f) => f.key) : [])}
            />
            <span>图片名称</span>
            <span>格式转换</span>
          </div>
          {files.map((file) => {
            const checked = selected.includes(file.key);
            return (
              <label key={file.key} className={`tool-table-row is-convert${!checked ? ' is-muted' : ''}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) =>
                    setSelected(e.target.checked ? [...selected, file.key] : selected.filter((k) => k !== file.key))
                  }
                />
                <span className="tool-filename" title={file.name}>{file.name}</span>
                <span className="muted-copy">
                  {file.ext} → <strong className="convert-target">{format.toUpperCase()}</strong>
                </span>
              </label>
            );
          })}
        </section>
      )}

      <div className="tool-footer-bar">
        <span className="muted-copy">
          已选 {selected.length} / {files.length} 张 · 原图保留在原位置
        </span>
        <button
          type="button"
          className="primary-button"
          disabled={!selected.length || busy || loading}
          onClick={() => void execute()}
        >
          {busy ? '正在转换…' : `选择目录并开始转换（${selected.length}）`}
        </button>
      </div>
    </>
  );
}
