import { convertFileSrc } from '@tauri-apps/api/core';
import { FeedbackDialog, useConfirmation } from './feedback-dialog';
import { memo, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { searchChildren } from '@/lib/search';
import type { Child, Photo } from '@/lib/types';
import { api, desktop, Icon } from './shared';

export function ChildPicker({ children, selected, onToggle, single = false, label = '添加孩子', disabled = false }: {
  children: Child[]; selected: string[]; onToggle: (id: string) => void; single?: boolean; label?: string; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const listId = useId();
  const options = searchChildren(children.filter(c => c.active), query);
  useLayoutEffect(() => {
    if (!open || !root.current || !panel.current) return;
    const trigger = root.current;
    const menu = panel.current;
    const card = trigger.closest('.photo-card');
    // Keep the search field still when filtering shortens the list.
    const height = menu.offsetHeight;
    let frame: number;
    function align() {
      const anchor = trigger.getBoundingClientRect();
      const right = document.documentElement.clientWidth - 8;
      const bottom = window.innerHeight - 8;
      if (anchor.bottom <= 0 || anchor.top >= window.innerHeight) {
        setOpen(false);
        return;
      }
      const width = menu.offsetWidth;
      let left = Math.min(anchor.left, right - width);
      let top = anchor.bottom + 6;
      if (top + height > bottom) {
        const bounds = card?.getBoundingClientRect() ?? anchor;
        if (bounds.right + 8 + width <= right) left = bounds.right + 8;
        else if (bounds.left - width - 8 >= 8) left = bounds.left - width - 8;
        else top = anchor.top - height - 6;
        top = Math.min(top, bottom - height);
      }
      const x = Math.max(8, left) + 'px';
      const y = Math.max(8, top) + 'px';
      if (menu.style.left !== x) menu.style.left = x;
      if (menu.style.top !== y) menu.style.top = y;
      frame = requestAnimationFrame(align);
    }
    align();
    input.current?.focus({ preventScroll: true });
    return () => cancelAnimationFrame(frame);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const switchPicker = (event: Event) => { if ((event as CustomEvent<string>).detail !== listId) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('class-album:picker-open', switchPicker);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('class-album:picker-open', switchPicker);
    };
  }, [open, listId]);
  function showPicker() {
    if (disabled || open) return;
    window.dispatchEvent(new CustomEvent('class-album:picker-open', { detail: listId }));
    setQuery(''); setCursor(0); setMounted(true); setOpen(true);
  }
  function choose(id: string) {
    onToggle(id);
    if (query) {
      setQuery(''); setCursor(0);
      panel.current?.querySelector('.picker-options')?.scrollTo(0, 0);
    }
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }
  const display = single && selected[0] ? children.find(c => c.id === selected[0])?.name : label;
  return <div className="child-picker" ref={root}
    onPointerMove={event => { if (event.pointerType !== 'touch') showPicker(); }}>
    <button className={`picker-trigger ${single && selected.length ? 'chosen' : ''}`} aria-expanded={open} disabled={disabled}
      onClick={() => { showPicker(); requestAnimationFrame(() => input.current?.focus({ preventScroll: true })); }}>
      <Icon name={single ? 'people' : 'plus'} size={16}/>{display}<span className="chevron">⌄</span>
    </button>
    {mounted && <div ref={panel} className={`picker-reveal ${open ? 'showing' : 'hiding'}`} inert={!open} aria-hidden={!open}
      onAnimationEnd={event => { if (event.target === event.currentTarget && !open) setMounted(false); }}>
      <div className="picker-menu">
      <div className="picker-search"><Icon name="search" size={16}/><input ref={input} role="combobox" aria-label="搜索孩子姓名"
        aria-autocomplete="list" aria-expanded={open} aria-controls={listId} aria-activedescendant={options[cursor] ? `${listId}-${cursor}` : undefined}
        placeholder="姓名 / 全拼 / 首字母" value={query} onChange={event => { setQuery(event.target.value); setCursor(0); }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
            event.preventDefault();
            const step = { ArrowDown: 3, ArrowUp: -3, ArrowLeft: -1, ArrowRight: 1 }[event.key]!;
            const next = Math.max(0, Math.min(cursor + step, options.length - 1));
            setCursor(next);
            document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
          }
          if (event.key === 'Enter' && !event.repeat && options[cursor]) { event.preventDefault(); choose(options[cursor].id); }
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            root.current?.querySelector('button')?.focus({ preventScroll: true });
          }
        }}/></div>
      <div className="picker-options" id={listId} role="listbox" aria-multiselectable={!single} aria-label="孩子名单">
        {options.map((child, i) => <button id={`${listId}-${i}`} key={child.id} role="option" aria-selected={selected.includes(child.id)}
          className={`picker-option ${i === cursor ? 'cursor' : ''}`} onPointerMove={() => setCursor(i)}
          title={child.name} onClick={() => choose(child.id)}><span className="option-name">{child.name}</span><span className={`check-box ${selected.includes(child.id) ? 'checked' : ''}`}>{selected.includes(child.id) && <Icon name="check" size={12}/>}</span></button>)}
        {!options.length && <p className="picker-empty">没有匹配姓名，试试拼音或首字母。</p>}
      </div>
      <div className="picker-hint">方向键选择 · Enter 确认 · Esc 收起</div>
    </div></div>}
  </div>;
}

type Patch = { childId?: string; bound?: boolean; checkedEmpty?: boolean; trashed?: boolean };
function applyPatch(photo: Photo, patch: Patch): Photo {
  let children = photo.children;
  if (patch.childId) children = patch.bound ? [...new Set([...children, patch.childId])] : children.filter(id => id !== patch.childId);
  return { ...photo, children, checkedEmpty: patch.bound ? false : patch.checkedEmpty ?? photo.checkedEmpty, trashed: patch.trashed ?? photo.trashed };
}

export const PhotoCard = memo(function PhotoCard({ photo: serverPhoto, children, albumId, selectedChild, onSaved, onDeleted }: {
  photo: Photo; children: Child[]; albumId: string; selectedChild: string; onSaved: () => void; onDeleted: () => void;
}) {
  const { ask, confirmation } = useConfirmation();
  const [photo, setPhoto] = useState(serverPhoto);
  const photoRef = useRef(photo);
  const [expanded, setExpanded] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState('');
  const queue = useRef<Patch[]>([]);
  const running = useRef(false);
  const [imageError, setImageError] = useState(false);
  const [pending, setPending] = useState<'restore' | 'delete' | null>(null);
  const [deleteError, setDeleteError] = useState('');
  useEffect(() => {
    if (!expanded) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false); };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [expanded]);
  useEffect(() => {
    if (!queue.current.length) { photoRef.current = serverPhoto; setPhoto(serverPhoto); }
  }, [serverPhoto]);
  async function flush() {
    if (running.current) return;
    running.current = true; setStatus('saving'); setError('');
    try {
      while (queue.current.length) {
        await api(`albums/${albumId}/photos/${photo.id}`, queue.current[0], 'PATCH');
        queue.current.shift();
      }
      setStatus('saved'); onSaved();
    } catch (error) { setError((error as Error).message); setStatus('error'); }
    finally { running.current = false; }
  }
  function mutate(patch: Patch) {
    photoRef.current = applyPatch(photoRef.current, patch);
    setPhoto(photoRef.current); queue.current.push(patch); void flush();
  }
  function toggleChild(id: string) { mutate({ childId: id, bound: !photoRef.current.children.includes(id) }); }
  async function restore() {
    if (photo.replacementId && !(await ask({
      title: '恢复原图？', action: '恢复原图', danger: true,
      message: `「${photo.name}」已通过图片工具处理。\n\n恢复原图后，处理后的图片将从本期相册中彻底抹除，无法撤销。`,
    }))) return;
    setPending('restore'); setDeleteError('');
    try {
      await api(`albums/${albumId}/photos/${photo.id}`, { trashed: false, confirmedReplacement: photo.replacementId }, 'PATCH');
      onDeleted();
    } catch (error) { setDeleteError((error as Error).message); }
    finally { setPending(null); }
  }
  async function permanentlyDelete() {
    if (!(await ask({
      title: '彻底删除照片？', action: '彻底删除', danger: true,
      message: `「${photo.name}」\n此操作无法从垃圾箱恢复。没有其他相册引用时，会一并删除图库原图、缩略图和姓名绑定；导入来源文件及已有归档保留。`,
    }))) return;
    setPending('delete'); setDeleteError('');
    try { await api(`albums/${albumId}/photos/${photo.id}`, { confirmed: true }, 'DELETE'); onDeleted(); }
    catch (error) { setDeleteError((error as Error).message); }
    finally { setPending(null); }
  }
  const isSelected = selectedChild && photo.children.includes(selectedChild);
  const marked = photo.children.length > 0 || photo.checkedEmpty;
  return <article className={`photo-card ${expanded ? 'expanded' : ''} ${marked ? 'marked' : ''} ${rotation % 180 ? 'rotated' : ''} ${isSelected ? 'selected' : ''} ${photo.trashed ? 'trashed' : ''}`}
    data-photo-id={photo.id}>
    {confirmation}
    <div className="photo-frame">
      <button className="photo-surface" aria-label={selectedChild ? `${isSelected ? '取消' : '添加'}当前孩子：${photo.name}` : `展开照片：${photo.name}`}
        onClick={() => selectedChild && !photo.trashed ? toggleChild(selectedChild) : setExpanded(!expanded)}>
        {/* Local image endpoints keep originals outside public/ and lazy-load only visible thumbnails. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={desktop ? convertFileSrc(photo.id, expanded ? 'photo' : 'thumb') : `/api/images/${photo.id}?size=${expanded ? 'display' : 'thumbnail'}`} alt={photo.name}
          style={{ transform: `rotate(${rotation}deg) scale(${rotation % 180 ? Math.min(photo.width / photo.height, photo.height / photo.width) : 1})` }}
          width={photo.width} height={photo.height} loading="lazy" decoding="async" onError={() => setImageError(true)}/>
        {imageError && <span className="image-error">图片暂时无法加载</span>}
      </button>
      {selectedChild && !photo.trashed && <span className={`selection-mark ${isSelected ? 'checked' : ''}`}><Icon name="check" size={16}/></span>}
      <div className="photo-tools"><button title="顺时针旋转 90°" aria-label="旋转照片" onClick={() => setRotation(value => (value + 90) % 360)}><Icon name="rotate" size={16}/></button>
        <button title={expanded ? '收起大图（Esc）' : '展开大图'} aria-label={expanded ? '收起大图' : '展开大图'} onClick={() => setExpanded(!expanded)}><Icon name={expanded ? 'close' : 'expand'} size={16}/></button></div>
    </div>
    <div className="photo-info">
      <div className="photo-meta"><span title={photo.name}>{photo.name}</span><span className={`save-state ${status}`} aria-live="polite">{status === 'saving' ? '保存中…' : status === 'saved' ? '已保存' : status === 'error' ? '保存失败' : `ID ${photo.id.slice(0, 7)}`}</span></div>
      <div className="photo-tags">{photo.children.map(id => {
        const child = children.find(c => c.id === id);
        return <button key={id} className={`name-tag ${child?.active ? '' : 'inactive'}`} title="点击取消绑定" disabled={photo.trashed}
          onClick={() => toggleChild(id)}>{child?.name || '未知姓名'}{!child?.active && '（停用）'}<span>×</span></button>;
      })}{!photo.children.length && <span className="no-tags">{photo.checkedEmpty ? '已完成检查' : '还没有标注孩子'}</span>}</div>
      <div className="card-actions">{photo.trashed ? <>
        <button className="restore-button" disabled={!!pending || status === 'saving'} onClick={restore}>{pending === 'restore' ? '恢复中…' : '恢复到相册'}</button>
        <button className="permanent-delete" disabled={!!pending || status === 'saving'} onClick={() => void permanentlyDelete()}>{pending === 'delete' ? '删除中…' : '彻底删除'}</button>
      </> : <>
        <ChildPicker children={children} selected={photo.children} onToggle={toggleChild}/>
        <button className={`quiet-button empty-action ${photo.checkedEmpty ? 'active' : ''}`} disabled={photo.children.length > 0}
          title={photo.children.length ? '取消姓名绑定后可标记无人' : '已检查，没有名单中的孩子'} onClick={() => mutate({ checkedEmpty: !photoRef.current.checkedEmpty })}>无人</button>
        <button className="icon-button trash-action" title="丢弃到垃圾箱" aria-label={`丢弃 ${photo.name}`} onClick={() => mutate({ trashed: true })}><Icon name="trash" size={16}/></button>
      </>}</div>
      {error && <FeedbackDialog title="标记保存失败" message={error} action="重试保存" onClose={retry => {
        setError('');
        if (retry) void flush();
      }}/>}
      {status === 'error' && !error && <button className="quiet-button" onClick={() => void flush()}>重试保存</button>}
      {deleteError && <FeedbackDialog title="照片操作失败" message={deleteError} onClose={() => setDeleteError('')}/>}
    </div>
  </article>;
});
