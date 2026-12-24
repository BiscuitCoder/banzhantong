'use client';

import { EmptyState } from '../components/EmptyState';
import { FeedbackDialog, useConfirmation } from '../feedback-dialog';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Photo, PhotoList } from '@/lib/types';
import { convertFileSrc } from '@tauri-apps/api/core';
import { api, desktop, FileName, Select } from '../shared';
import { useWorkspace } from '../workspace';

type Review = { photo: Photo; hash?: string; before?: string; after?: string; status?: string };

export default function Tools() {
  const { albumId, loading } = useWorkspace();
  return <>
    <section className="page-heading"><div><p className="eyebrow">图片工具</p><h1>豆包水印去除</h1>
      <p>优先匹配「豆包 AI 生成」字形。请选择水印位置一致的照片，让框选范围完整覆盖文字。</p></div></section>
    {albumId ? <Batch key={albumId} album={albumId}/> : !loading && <EmptyState icon="folder" title="还没有相册" description="请先创建相册并导入照片。" />}
  </>;
}

function Batch({ album }: { album: string }) {
  const router = useRouter();
  const { albums, refreshStats } = useWorkspace();
  const { ask, confirmation } = useConfirmation();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [corner, setCorner] = useState('br');
  const [width, setWidth] = useState(20);
  const [height, setHeight] = useState(8);
  const [compare, setCompare] = useState<Review | null>(null);
  const [rows, setRows] = useState<Review[]>([]);
  const [failureNotice, setFailureNotice] = useState('');
  const [progress, setProgress] = useState('');
  const [message, setMessage] = useState('正在加载照片…');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    api<PhotoList>(`albums/${album}/photos`).then(({ photos }) => {
      setPhotos(photos.filter(p=>!p.version));
      setMessage('');
    }).catch(e => setMessage(e.message));
  }, [album, revision]);

  const review = rows.length > 0;
  const failures = rows.filter(r => r.status && r.status !== '已替换').length;
  const choices = review ? rows.filter(r => !r.status).map(r => r.photo) : photos;
  function toggle(id: string) {
    setSelected(ids => ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]);
  }

  async function run() {
    if (review && !(await ask({
      title: '替换选中的照片？', action: '确认替换',
      message: `将替换本相册选中的 ${selected.length} 张照片。原图将移入本相册垃圾箱，已有标记会保留。`,
    }))) return;
    const batch: Review[] = review ? [...rows] : photos.filter(p => selected.includes(p.id)).map(photo => ({ photo }));
    let count = 0;
    for (const [i, row] of batch.entries()) {
      if (!selected.includes(row.photo.id)) continue;
      setProgress(`${review ? '替换' : '处理'}中 ${++count} / ${selected.length}`);
      try {
        const result = await api<Pick<Review, 'hash'|'before'|'after'>>(`albums/${album}/watermark/${row.photo.id}`,
          { corner, width, height, confirmed: row.hash });
        batch[i] = review ? { ...row, status: '已替换' } : { ...row, ...result };
      } catch (e) { batch[i] = { ...row, status: (e as Error).message }; }
    }
    const failed = batch.filter(r => selected.includes(r.photo.id) && r.status && r.status !== '已替换').length;
    if (failed) setFailureNotice(`${failed} 张照片${review ? '替换' : '处理'}失败，原图未变。请查看列表中的原因，重新选图后重试。`);
    setRows(batch);
    setSelected([]);
    setProgress('');
    if (review) refreshStats();
    window.scrollTo(0, 0);
  }

  return <>
    {confirmation}
    <fieldset className="tool-bar" disabled={!!progress}>
      <Select label="选择相册" value={album} disabled={review || !!progress}
        options={albums.map(a => ({value:a.id, label:a.name}))}
        onChange={id => router.replace((desktop ? '/watermark?album=' : '/tools?album=') + id)}/>
      {review ? <button className="quiet-button" onClick={() => {
        setSelected(rows.filter(r => r.status !== '已替换').map(r => r.photo.id));
        setRows([]);
        if (rows.some(r => r.status === '已替换')) {
          setMessage('正在加载照片…');
          setPhotos([]);
          setRevision(n => n+1);
        }
      }}>重新选图</button> : <>
        <Select label="水印位置" value={corner} disabled={!!progress} onChange={setCorner}
          options={[{value:'br',label:'右下角'},{value:'bl',label:'左下角'},
            {value:'tr',label:'右上角'},{value:'tl',label:'左上角'}]}/>
        <label>宽 {width}% <input type="range" min="1" max="45" value={width} onChange={e => setWidth(+e.target.value)}/></label>
        <label>高 {height}% <input type="range" min="1" max="30" value={height} onChange={e => setHeight(+e.target.value)}/></label>
      </>}
      <button className="quiet-button" disabled={!choices.length} onClick={() => setSelected(selected.length === choices.length ? [] : choices.map(p => p.id))}>
        {selected.length && selected.length === choices.length ? '取消全选' : '全选'}</button>
      <button className="primary-button" disabled={!selected.length} onClick={run}>{progress || `${review ? '确认替换' : '批量处理'}（${selected.length}）`}</button>
    </fieldset>
    {message && <p role="status">{message}</p>}
    {!message && !review && !photos.length && (
      <EmptyState title="暂无可处理的照片" description="请切换相册，或回到相册添加未处理的照片。" />
    )}
    {failureNotice && <FeedbackDialog title="部分操作未完成" message={failureNotice} onClose={() => setFailureNotice('')}/>}
    {failures > 0 && <p className="error-banner">{failures} 张处理或替换失败，原图未变。请查看下方原因，重新选图后重试。</p>}
    {review && <p>共 {rows.length} 张 · 已替换 {rows.filter(r => r.status === '已替换').length} 张。勾选满意的结果后确认替换，未勾选的原图保持不变。</p>}
    {compare && <Comparison row={compare} album={album} corner={corner} width={width} height={height}
      close={() => setCompare(null)}/>}
    <div className={review ? 'repair-results' : 'repair-grid'}>
      {(review ? rows : photos.map((photo): Review => ({ photo }))).map(({ photo, before, after, status }, index) =>
        <label key={photo.id}>
          <input type="checkbox" disabled={!!progress || !!status} checked={selected.includes(photo.id)} onChange={() => toggle(photo.id)}/>
          <span><img loading="lazy" src={desktop ? convertFileSrc(photo.id + '_source_thumb','photo') : `/api/images/${photo.id}`} alt=""/>
            {!review && <i style={{ width: width+'%', height: height+'%', [corner[0]==='b'?'bottom':'top']:0, [corner[1]==='r'?'right':'left']:0 }}/>}
          </span>
          <strong>{photo.name}
            {after && <button type="button" className="quiet-button" onClick={() => setCompare(rows[index])}>放大对比</button>}{status && <small>{status}</small>}</strong>
          {before && <figure><img src={before} alt="原图局部"/>原图局部</figure>}
          {after && <figure><img src={after} alt="处理后局部"/>处理后</figure>}
        </label>)}
    </div>
  </>;
}

function Comparison({ row, album, corner, width, height, close }: {
  row: Review; album: string; corner: string; width: number; height: number; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const [original, setOriginal] = useState(false);
  const [whole, setWhole] = useState(false);
  const [full, setFull] = useState('');
  const [error, setError] = useState('');
  const source = whole ? (original ? desktop ? convertFileSrc(row.photo.id,'photo') : `/api/images/${row.photo.id}?size=original` : full)
    : (original ? row.before : row.after);

  async function showWhole() {
    setWhole(true);
    if (full || (whole && !error)) return;
    setError('');
    try {
      const result = await api<{ full: string }>(`albums/${album}/watermark/${row.photo.id}`,
        { corner, width, height, full: row.hash });
      setFull(result.full);
    } catch (e) { setError((e as Error).message); }
  }

  return <dialog className="photo-compare" aria-label="照片对比" ref={dialog} onClose={close}>
    <header><strong><FileName name={row.photo.name} /></strong><button onClick={close}>关闭</button></header>
    <div className="compare-stage">
      {source ? <img src={source} alt={(original ? '原图' : '处理后') + (whole ? '整图' : '局部')}/>
        : <p role="status">{error || '正在加载整图…'}</p>}
    </div>
    <footer>
      <div>
        <button aria-pressed={original} onClick={() => setOriginal(true)}>原图</button>
        <button aria-pressed={!original} onClick={() => setOriginal(false)}>处理后</button>
      </div>
      <div>
        <button aria-pressed={!whole} onClick={() => setWhole(false)}>局部</button>
        <button aria-pressed={whole} onClick={showWhole}>整图</button>
      </div>
    </footer>
  </dialog>;
}
