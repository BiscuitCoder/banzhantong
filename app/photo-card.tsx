import { convertFileSrc } from '@tauri-apps/api/core';
import { FeedbackDialog, useConfirmation } from './feedback-dialog';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Child, Photo } from '@/lib/types';
import { api, desktop, Icon } from './shared';
import { ChildPicker } from './components/ChildPicker';

export { ChildPicker };

type Patch = { childId?: string; bound?: boolean; checkedEmpty?: boolean; trashed?: boolean };
function applyPatch(photo: Photo, patch: Patch): Photo {
  let children = photo.children;
  if (patch.childId) {
    children = patch.bound
      ? [...new Set([...children, patch.childId])]
      : children.filter((id) => id !== patch.childId);
  }
  return {
    ...photo,
    children,
    checkedEmpty: patch.bound ? false : patch.checkedEmpty ?? photo.checkedEmpty,
    trashed: patch.trashed ?? photo.trashed,
  };
}

type PhotoCardProps = {
  photo: Photo;
  children: Child[];
  childMap?: Map<string, Child>;
  duplicateNames?: Set<string>;
  albumId: string;
  selectedChild: string;
  onSaved: () => void;
  onDeleted: () => void;
};

function sameIds(a: string[], b: string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function arePhotoCardPropsEqual(prev: PhotoCardProps, next: PhotoCardProps): boolean {
  return (
    prev.albumId === next.albumId &&
    prev.selectedChild === next.selectedChild &&
    prev.children === next.children &&
    prev.childMap === next.childMap &&
    prev.duplicateNames === next.duplicateNames &&
    prev.onSaved === next.onSaved &&
    prev.onDeleted === next.onDeleted &&
    prev.photo.id === next.photo.id &&
    prev.photo.version === next.photo.version &&
    prev.photo.name === next.photo.name &&
    prev.photo.width === next.photo.width &&
    prev.photo.height === next.photo.height &&
    prev.photo.checkedEmpty === next.photo.checkedEmpty &&
    prev.photo.trashed === next.photo.trashed &&
    prev.photo.replacementId === next.photo.replacementId &&
    sameIds(prev.photo.children, next.photo.children)
  );
}

export const PhotoCard = memo(function PhotoCard({
  photo: serverPhoto,
  children,
  childMap: providedChildMap,
  duplicateNames: providedDuplicateNames,
  albumId,
  selectedChild,
  onSaved,
  onDeleted,
}: PhotoCardProps) {
  const { ask, confirmation } = useConfirmation();
  const [photo, setPhoto] = useState(serverPhoto);
  const photoRef = useRef(photo);
  const imgRef = useRef<HTMLImageElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [ratio, setRatio] = useState(Math.min(photo.width / photo.height, photo.height / photo.width));
  const [rotation, setRotation] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState('');
  const queue = useRef<Patch[]>([]);
  const running = useRef(false);
  const [imageError, setImageError] = useState(false);
  const [pending, setPending] = useState<'restore' | 'delete' | null>(null);
  const [deleteError, setDeleteError] = useState('');

  const imgSrc = desktop
    ? convertFileSrc(
        photo.id + '_' + (photo.version || 'source') + (expanded ? '' : '_thumb'),
        'photo',
      )
    : `/api/images/${photo.id}?size=${expanded ? 'display' : 'thumbnail'}`;

  useLayoutEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) {
      setLoaded(true);
      setImageError(false);
    } else {
      setLoaded(false);
    }
  }, [imgSrc]);

  const fallbackChildMap = useMemo(() => {
    if (providedChildMap) return providedChildMap;
    return new Map(children.map((c) => [c.id, c]));
  }, [providedChildMap, children]);

  const fallbackDuplicateNames = useMemo(() => {
    if (providedDuplicateNames) return providedDuplicateNames;
    const counts = new Map<string, number>();
    for (const c of children) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
    const dups = new Set<string>();
    for (const [name, count] of counts) if (count > 1) dups.add(name);
    return dups;
  }, [providedDuplicateNames, children]);

  useEffect(() => {
    if (!expanded) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false);
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [expanded]);

  useEffect(() => {
    if (!queue.current.length) {
      photoRef.current = serverPhoto;
      setPhoto(serverPhoto);
    }
  }, [serverPhoto]);

  async function flush() {
    if (running.current) return;
    running.current = true;
    setStatus('saving');
    setError('');
    try {
      while (queue.current.length) {
        await api(`albums/${albumId}/photos/${photo.id}`, queue.current[0], 'PATCH');
        queue.current.shift();
      }
      setStatus('saved');
      onSaved();
    } catch (error) {
      setError((error as Error).message);
      setStatus('error');
    } finally {
      running.current = false;
    }
  }

  function mutate(patch: Patch) {
    photoRef.current = applyPatch(photoRef.current, patch);
    setPhoto(photoRef.current);
    queue.current.push(patch);
    void flush();
  }

  function toggleChild(id: string) {
    mutate({ childId: id, bound: !photoRef.current.children.includes(id) });
  }

  async function restore() {
    if (
      photo.replacementId &&
      !(await ask({
        title: '恢复原图？',
        action: '恢复原图',
        danger: true,
        message: `「${photo.name}」已通过图片工具处理。\n\n恢复原图后，处理后的图片将从本期相册中彻底抹除，无法撤销。`,
      }))
    ) {
      return;
    }
    setPending('restore');
    setDeleteError('');
    try {
      await api(
        `albums/${albumId}/photos/${photo.id}`,
        { trashed: false, confirmedReplacement: photo.replacementId },
        'PATCH',
      );
      onDeleted();
    } catch (error) {
      setDeleteError((error as Error).message);
    } finally {
      setPending(null);
    }
  }

  async function permanentlyDelete() {
    if (
      !(await ask({
        title: '彻底删除照片？',
        action: '彻底删除',
        danger: true,
        message: desktop
          ? `从本相册移除「${photo.name}」及其记录，源文件和已导出归档保留。`
          : `「${photo.name}」\n此操作无法从垃圾箱恢复。没有其他相册引用时，会一并删除图库原图、缩略图和姓名绑定；导入来源文件及已有归档保留。`,
      }))
    ) {
      return;
    }
    setPending('delete');
    setDeleteError('');
    try {
      await api(`albums/${albumId}/photos/${photo.id}`, { confirmed: true }, 'DELETE');
      onDeleted();
    } catch (error) {
      setDeleteError((error as Error).message);
    } finally {
      setPending(null);
    }
  }

  const isSelected = selectedChild && photo.children.includes(selectedChild);
  const marked = photo.children.length > 0 || photo.checkedEmpty;

  return (
    <article
      className={`photo-card ${expanded ? 'expanded' : ''} ${marked ? 'marked' : ''} ${
        rotation % 180 ? 'rotated' : ''
      } ${isSelected ? 'selected' : ''} ${photo.trashed ? 'trashed' : ''}`}
      data-photo-id={photo.id}
    >
      {confirmation}
      <div className="photo-frame">
        <button
          className="photo-surface"
          aria-label={
            selectedChild
              ? `${isSelected ? '取消' : '添加'}当前孩子：${photo.name}`
              : `展开照片：${photo.name}`
          }
          onClick={() => (selectedChild && !photo.trashed ? toggleChild(selectedChild) : setExpanded(!expanded))}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            className={loaded ? 'is-loaded' : 'is-loading'}
            src={imgSrc}
            alt={photo.name}
            style={{ transform: `rotate(${rotation}deg) scale(${rotation % 180 ? ratio : 1})` }}
            width={photo.width}
            height={photo.height}
            loading="lazy"
            decoding="async"
            onLoad={({ currentTarget: img }) => {
              setLoaded(true);
              setImageError(false);
              setRatio(Math.min(img.naturalWidth / img.naturalHeight, img.naturalHeight / img.naturalWidth));
            }}
            onError={() => {
              setLoaded(false);
              setImageError(true);
            }}
          />
          {imageError && <span className="image-error">图片暂时无法加载</span>}
        </button>
        {selectedChild && !photo.trashed && (
          <span className={`selection-mark ${isSelected ? 'checked' : ''}`}>
            <Icon name="check" size={16} />
          </span>
        )}
        <div className="photo-tools">
          <button
            title="顺时针旋转 90°（R）"
            aria-label="旋转照片"
            onClick={() => setRotation((value) => (value + 90) % 360)}
          >
            <Icon name="rotate" size={16} />
          </button>
          <button
            title={expanded ? '收起大图（Esc）' : '展开大图（Space）'}
            aria-label={expanded ? '收起大图' : '展开大图'}
            onClick={() => setExpanded(!expanded)}
          >
            <Icon name={expanded ? 'close' : 'expand'} size={16} />
          </button>
        </div>
      </div>
      <div className="photo-info">
        <div className="photo-meta">
          <span title={photo.name}>{photo.name}</span>
          <span className={`save-state ${status}`} aria-live="polite">
            {status === 'saving'
              ? '保存中…'
              : status === 'saved'
                ? '已保存'
                : status === 'error'
                  ? '保存失败'
                  : `ID ${photo.id.slice(0, 7)}`}
          </span>
        </div>
        <div className="photo-tags">
          {photo.children.map((id) => {
            const child = fallbackChildMap.get(id);
            return (
              <button
                key={id}
                className={`name-tag ${child?.active ? '' : 'inactive'}`}
                title="点击取消绑定"
                disabled={photo.trashed}
                onClick={() => toggleChild(id)}
              >
                {child?.group && fallbackDuplicateNames.has(child.name) && child.group + ' · '}
                {child?.name || '未知姓名'}
                {!child?.active && '（停用）'}
                <span>×</span>
              </button>
            );
          })}
          {!photo.children.length && (
            <span className="no-tags">{photo.checkedEmpty ? '已完成检查' : '还没有标注孩子'}</span>
          )}
        </div>
        <div className="card-actions">
          {photo.trashed ? (
            <>
              <button className="restore-button" disabled={!!pending || status === 'saving'} onClick={restore}>
                {pending === 'restore' ? '恢复中…' : '恢复到相册'}
              </button>
              <button
                className="permanent-delete"
                disabled={!!pending || status === 'saving'}
                onClick={() => void permanentlyDelete()}
              >
                {pending === 'delete' ? '删除中…' : '彻底删除'}
              </button>
            </>
          ) : (
            <>
              <ChildPicker children={children} selected={photo.children} onToggle={toggleChild} />
              <button
                className={`quiet-button empty-action ${photo.checkedEmpty ? 'active' : ''}`}
                disabled={photo.children.length > 0}
                title={photo.children.length ? '取消姓名绑定后可标记无人' : '已检查，没有名单中的孩子'}
                onClick={() => mutate({ checkedEmpty: !photoRef.current.checkedEmpty })}
              >
                无人
              </button>
              <button
                className="icon-button trash-action"
                title="丢弃到垃圾箱"
                aria-label={`丢弃 ${photo.name}`}
                onClick={() => mutate({ trashed: true })}
              >
                <Icon name="trash" size={16} />
              </button>
            </>
          )}
        </div>
        {error && (
          <FeedbackDialog
            title="标记保存失败"
            message={error}
            action="重试保存"
            onClose={(retry) => {
              setError('');
              if (retry) void flush();
            }}
          />
        )}
        {status === 'error' && !error && (
          <button className="quiet-button" onClick={() => void flush()}>
            重试保存
          </button>
        )}
        {deleteError && (
          <FeedbackDialog title="照片操作失败" message={deleteError} onClose={() => setDeleteError('')} />
        )}
      </div>
    </article>
  );
}, arePhotoCardPropsEqual);
