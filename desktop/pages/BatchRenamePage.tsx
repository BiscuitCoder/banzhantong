import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from '../../app/components/EmptyState';
import { FeedbackDialog, useConfirmation } from '../../app/feedback-dialog';
import { api, Icon, Select, textInputProps } from '../../app/shared';
import { useWorkspace } from '../../app/workspace';
import type { PhotoList } from '../../lib/types';
import { Modal } from '../modal';

type SourceKind = 'album' | 'folder';
type RenameMode = 'copy' | 'inplace';
type RuleKind = 'template' | 'replace' | 'affix';
type ExtCase = 'keep' | 'lower' | 'upper';
type DateFormat = 'YYYYMMDD' | 'YYYY-MM-DD' | 'YYYY_MM_DD' | 'YYYY年MM月DD日' | 'YYYYMM';

const DATE_FORMATS: DateFormat[] = ['YYYYMMDD', 'YYYY-MM-DD', 'YYYY_MM_DD', 'YYYY年MM月DD日', 'YYYYMM'];

type ToolFile = {
  key: string;
  photoId?: string;
  sourcePath?: string;
  name: string;
  tags: string[];
};

type RenameResult = {
  succeeded: number;
  failed: number;
  failures: { name: string; error: string }[];
  outputDir?: string | null;
};

const ILLEGAL_RE = /[<>:"/\\|?*\x00-\x1f]/;

function splitName(name: string): { stem: string; ext: string } {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return { stem: name, ext: '' };
  return { stem: name.slice(0, dot), ext: name.slice(dot + 1) };
}

function sanitizePart(value: string): string {
  return value.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim();
}

function formatDate(fmt: DateFormat): string {
  const d = new Date();
  const yyyy = String(d.getFullYear());
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  switch (fmt) {
    case 'YYYY-MM-DD':
      return `${yyyy}-${mm}-${dd}`;
    case 'YYYY_MM_DD':
      return `${yyyy}_${mm}_${dd}`;
    case 'YYYY年MM月DD日':
      return `${yyyy}年${mm}月${dd}日`;
    case 'YYYYMM':
      return `${yyyy}${mm}`;
    default:
      return `${yyyy}${mm}${dd}`;
  }
}

export default function BatchRenamePage() {
  const { albums, albumId: activeAlbumId, children, loadCatalog } = useWorkspace();
  const { ask, confirmation } = useConfirmation();
  const [sourceKind, setSourceKind] = useState<SourceKind>(activeAlbumId ? 'album' : 'folder');
  const [targetAlbumId, setTargetAlbumId] = useState(activeAlbumId || albums[0]?.id || '');
  const [folderPath, setFolderPath] = useState('');
  const [files, setFiles] = useState<ToolFile[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<RenameMode>('copy');
  const [rule, setRule] = useState<RuleKind>('template');
  const [template, setTemplate] = useState('{相册}_{序号}');
  const [dateFormat, setDateFormat] = useState<DateFormat>('YYYYMMDD');
  const [startNum, setStartNum] = useState(1);
  const [digits, setDigits] = useState(3);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [extCase, setExtCase] = useState<ExtCase>('keep');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<RenameResult | null>(null);

  const targetAlbum = albums.find((a) => a.id === targetAlbumId);
  const childMap = useMemo(() => new Map(children.map((c) => [c.id, c.name])), [children]);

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
        const next: ToolFile[] = photos
          .filter((p) => !p.trashed)
          .map((p) => ({
            key: `album:${p.id}`,
            photoId: p.id,
            name: p.name,
            tags: p.children.map((id) => childMap.get(id)).filter((v): v is string => Boolean(v)),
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
  }, [sourceKind, targetAlbumId, childMap]);

  async function pickSourceFolder() {
    try {
      const picked = await api<string | null>('tools/pick-folder', { title: '选择要重命名的文件夹' });
      if (!picked) return;
      setLoading(true);
      setResult(null);
      const scanned = await api<{ dir: string; files: { path: string; name: string }[] }>(
        'tools/scan-folder',
        { path: picked },
      );
      setFolderPath(scanned.dir);
      const next: ToolFile[] = scanned.files.map((f) => ({
        key: `file:${f.path}`,
        sourcePath: f.path,
        name: f.name,
        tags: [],
      }));
      setFiles(next);
      setSelected(next.map((f) => f.key));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const previews = useMemo(() => {
    const today = formatDate(dateFormat);
    const albumLabel = sanitizePart(targetAlbum?.name || '照片');
    const selectedSet = new Set(selected);
    let seq = Math.max(0, Math.floor(startNum || 0));
    const rows = files.map((file) => {
      const isSelected = selectedSet.has(file.key);
      const { stem, ext } = splitName(file.name);
      let nextStem = stem;
      if (isSelected) {
        if (rule === 'template') {
          const numStr = String(seq++).padStart(digits, '0');
          const tagLabel = sanitizePart(file.tags.join('-') || '未标记');
          nextStem = (template || '{原名}')
            .replaceAll('{原名}', stem)
            .replaceAll('{相册}', albumLabel)
            .replaceAll('{标签}', tagLabel)
            .replaceAll('{日期}', today)
            .replaceAll('{序号}', numStr);
        } else if (rule === 'replace') {
          nextStem = findText ? stem.replaceAll(findText, replaceText) : stem;
        } else {
          nextStem = `${prefix}${stem}${suffix}`;
        }
      }
      const nextExt =
        extCase === 'lower' ? ext.toLowerCase() : extCase === 'upper' ? ext.toUpperCase() : ext;
      const newName = nextExt ? `${nextStem}.${nextExt}` : nextStem;
      let issue = '';
      if (isSelected) {
        if (!newName.trim() || !nextStem.trim()) issue = '名称为空';
        else if (ILLEGAL_RE.test(newName)) issue = '含非法字符';
        else if (/[. ]$/.test(newName)) issue = '末尾不能是空格或点';
      }
      return { file, isSelected, newName, issue };
    });

    const taken = new Map<string, number>();
    for (const r of rows) {
      if (!r.isSelected || r.issue) continue;
      const key = r.newName.toLowerCase();
      taken.set(key, (taken.get(key) ?? 0) + 1);
    }
    return rows.map((r) => ({
      ...r,
      issue: r.issue || (r.isSelected && (taken.get(r.newName.toLowerCase()) ?? 0) > 1 ? '重名冲突' : ''),
    }));
  }, [files, selected, rule, template, dateFormat, startNum, digits, findText, replaceText, prefix, suffix, extCase, targetAlbum?.name]);

  const hasSeq = template.includes('{序号}');
  const hasDate = template.includes('{日期}');
  const datePreview = formatDate(dateFormat);

  const activeRows = previews.filter((r) => r.isSelected);
  const conflictCount = activeRows.filter((r) => r.issue).length;

  async function execute() {
    if (!activeRows.length || conflictCount > 0) return;
    setError('');
    setResult(null);
    let outputDir: string | undefined;
    if (mode === 'copy') {
      const picked = await api<string | null>('tools/pick-folder', { title: '选择重命名后的输出文件夹' });
      if (!picked) return;
      outputDir = picked;
    } else {
      const ok = await ask({
        title: '确认原地重命名？',
        message: `将直接修改这 ${activeRows.length} 个文件在磁盘上的文件名。${sourceKind === 'album' ? '相册索引与已有标签会自动同步保留。' : ''}`,
        action: '确认重命名',
        danger: true,
      });
      if (!ok) return;
    }

    setBusy(true);
    try {
      const res = await api<RenameResult>('tools/rename', {
        mode,
        albumId: sourceKind === 'album' ? targetAlbumId : undefined,
        outputDir,
        entries: activeRows.map((r) => ({
          photoId: r.file.photoId,
          sourcePath: r.file.sourcePath,
          newName: r.newName,
        })),
      });
      setResult(res);
      if (mode === 'inplace' && sourceKind === 'album') {
        await loadCatalog();
        const { photos } = await api<PhotoList>(`albums/${targetAlbumId}/photos`);
        const next: ToolFile[] = photos
          .filter((p) => !p.trashed)
          .map((p) => ({
            key: `album:${p.id}`,
            photoId: p.id,
            name: p.name,
            tags: p.children.map((id) => childMap.get(id)).filter((v): v is string => Boolean(v)),
          }));
        setFiles(next);
        setSelected(next.map((f) => f.key));
      } else if (mode === 'inplace' && sourceKind === 'folder' && folderPath) {
        const scanned = await api<{ dir: string; files: { path: string; name: string }[] }>(
          'tools/scan-folder',
          { path: folderPath },
        );
        const next: ToolFile[] = scanned.files.map((f) => ({
          key: `file:${f.path}`,
          sourcePath: f.path,
          name: f.name,
          tags: [],
        }));
        setFiles(next);
        setSelected(next.map((f) => f.key));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function insertVar(token: string) {
    setTemplate((prev) => prev + token);
  }

  const allChecked = files.length > 0 && selected.length === files.length;

  return (
    <>
      {confirmation}
      {error && <FeedbackDialog title="批量重命名失败" message={error} onClose={() => setError('')} />}
      <section className="page-heading">
        <h1>批量重命名</h1>
      </section>

      <section className="tool-config-card">
        <div className="tool-config-row">
          <div className="segmented" role="group" aria-label="文件来源">
            <button
              type="button"
              className={sourceKind === 'album' ? 'active' : ''}
              disabled={!albums.length}
              onClick={() => setSourceKind('album')}
            >
              相册文件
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
          <div className="tool-config-spacer" />
          <label className={`tool-inplace-check${mode === 'inplace' ? ' is-active' : ''}`}>
            <input
              type="checkbox"
              checked={mode === 'inplace'}
              onChange={(e) => setMode(e.target.checked ? 'inplace' : 'copy')}
            />
            <span>原地重命名（直接修改原文件）</span>
          </label>
        </div>

        <div className="tool-config-row">
          <div className="segmented" role="group" aria-label="命名规则">
            <button type="button" className={rule === 'template' ? 'active' : ''} onClick={() => setRule('template')}>
              模板命名
            </button>
            <button type="button" className={rule === 'replace' ? 'active' : ''} onClick={() => setRule('replace')}>
              查找替换
            </button>
            <button type="button" className={rule === 'affix' ? 'active' : ''} onClick={() => setRule('affix')}>
              前后缀
            </button>
          </div>
          <Select
            size="sm"
            label="扩展名"
            value={extCase}
            options={[
              { value: 'keep', label: '扩展名不变' },
              { value: 'lower', label: '扩展名小写' },
              { value: 'upper', label: '扩展名大写' },
            ]}
            onChange={(v) => setExtCase(v as ExtCase)}
          />
        </div>

        {rule === 'template' && (
          <div className="tool-rule-fields">
            <label className="tool-field grow">
              <span>命名模板</span>
              <input
                {...textInputProps}
                value={template}
                placeholder="例如 {相册}_{序号}"
                onChange={(e) => setTemplate(e.target.value)}
              />
            </label>
            {hasDate && (
              <div className="tool-field">
                <span>日期格式</span>
                <Select
                  size="sm"
                  label="日期格式"
                  value={dateFormat}
                  options={DATE_FORMATS.map((fmt) => ({
                    value: fmt,
                    label: `${formatDate(fmt)}`,
                  }))}
                  onChange={(v) => setDateFormat(v as DateFormat)}
                />
              </div>
            )}
            {hasSeq && (
              <>
                <label className="tool-field narrow">
                  <span>起始编号</span>
                  <input
                    type="number"
                    min={0}
                    max={99999}
                    value={startNum}
                    onChange={(e) => setStartNum(Number(e.target.value) || 0)}
                  />
                </label>
                <div className="tool-field">
                  <span>补零位数</span>
                  <Select
                    size="sm"
                    label="补零位数"
                    value={String(digits)}
                    options={[
                      { value: '1', label: '不补零 (1)' },
                      { value: '2', label: '2 位 (01)' },
                      { value: '3', label: '3 位 (001)' },
                      { value: '4', label: '4 位 (0001)' },
                    ]}
                    onChange={(v) => setDigits(Number(v) || 1)}
                  />
                </div>
              </>
            )}
            <div className="tool-var-chips" aria-label="插入变量">
              {['{原名}', '{相册}', '{标签}', '{日期}', '{序号}'].map((token) => (
                <button key={token} type="button" onClick={() => insertVar(token)}>
                  {token}
                </button>
              ))}
              {(hasDate || hasSeq) && (
                <div className="tool-var-previews">
                  {hasDate && <span className="tool-seq-preview">日期效果：{datePreview}</span>}
                  {hasSeq && (
                    <span className="tool-seq-preview">
                      序号效果：
                      {[0, 1, 2]
                        .map((offset) => String(Math.max(0, Math.floor(startNum || 0)) + offset).padStart(digits, '0'))
                        .join('、')}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {rule === 'replace' && (
          <div className="tool-rule-fields">
            <label className="tool-field grow">
              <span>查找内容</span>
              <input
                {...textInputProps}
                value={findText}
                placeholder="输入需要替换的文字"
                onChange={(e) => setFindText(e.target.value)}
              />
            </label>
            <label className="tool-field grow">
              <span>替换为</span>
              <input
                {...textInputProps}
                value={replaceText}
                placeholder="留空表示删除"
                onChange={(e) => setReplaceText(e.target.value)}
              />
            </label>
          </div>
        )}

        {rule === 'affix' && (
          <div className="tool-rule-fields">
            <label className="tool-field grow">
              <span>前缀</span>
              <input
                {...textInputProps}
                value={prefix}
                placeholder="加在文件名前"
                onChange={(e) => setPrefix(e.target.value)}
              />
            </label>
            <label className="tool-field grow">
              <span>后缀</span>
              <input
                {...textInputProps}
                value={suffix}
                placeholder="加在文件名后（扩展名前）"
                onChange={(e) => setSuffix(e.target.value)}
              />
            </label>
          </div>
        )}
      </section>

      {result && (
        <Modal title="重命名完成" onDismiss={() => setResult(null)}>
          <div className="tool-result-modal">
            <p className="tool-result-summary">
              已成功处理 <strong>{result.succeeded}</strong> 个文件
              {result.failed > 0 && <span className="tool-result-failed">，失败 {result.failed} 个</span>}
            </p>
            {result.outputDir && (
              <div className="tool-result-path" title={result.outputDir}>
                <span>输出目录</span>
                <code>{result.outputDir}</code>
              </div>
            )}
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
              {result.outputDir && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => {
                    const dir = result.outputDir;
                    setResult(null);
                    if (dir) {
                      api('tools/open-folder', { path: dir }).catch((e) => setError((e as Error).message));
                    }
                  }}
                >
                  <Icon name="folder" size={15} />
                  打开输出目录
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}

      {!loading && !files.length ? (
        <EmptyState
          compact
          icon="folder"
          title={sourceKind === 'folder' ? '请选择一个本地文件夹' : '当前相册暂无文件'}
          description={sourceKind === 'folder' ? '点击上方「选择文件夹」加载需要重命名的文件。' : '切换到其他相册或选择本地文件夹。'}
        />
      ) : (
        <section className="tool-table-wrap" aria-label="重命名预览">
          <div className="tool-table-row tool-table-head">
            <input
              type="checkbox"
              aria-label="全选文件"
              checked={allChecked}
              onChange={(e) => setSelected(e.target.checked ? files.map((f) => f.key) : [])}
            />
            <span>原文件名</span>
            <span>新文件名预览</span>
            <span>状态</span>
          </div>
          {previews.map(({ file, isSelected, newName, issue }) => (
            <label key={file.key} className={`tool-table-row${issue ? ' is-warn' : ''}${!isSelected ? ' is-muted' : ''}`}>
              <input
                type="checkbox"
                checked={isSelected}
                onChange={(e) =>
                  setSelected(e.target.checked ? [...selected, file.key] : selected.filter((k) => k !== file.key))
                }
              />
              <span className="tool-filename" title={file.name}>{file.name}</span>
              <span className="tool-filename is-next" title={newName}>{isSelected ? newName : '—'}</span>
              <span>
                {issue ? (
                  <span className="health-badge is-warn">{issue}</span>
                ) : isSelected ? (
                  <span className="health-badge">就绪</span>
                ) : (
                  <span className="muted-copy">跳过</span>
                )}
              </span>
            </label>
          ))}
        </section>
      )}

      <div className="tool-footer-bar">
        <span className="muted-copy">
          已选 {activeRows.length} / {files.length} 个
          {conflictCount > 0 && ` · 存在 ${conflictCount} 个冲突或非法名称`}
        </span>
        <button
          type="button"
          className="primary-button"
          disabled={!activeRows.length || conflictCount > 0 || busy || loading}
          onClick={() => void execute()}
        >
          {busy
            ? '正在处理…'
            : mode === 'copy'
              ? `选择目录并导出（${activeRows.length}）`
              : `执行原地重命名（${activeRows.length}）`}
        </button>
      </div>
    </>
  );
}
