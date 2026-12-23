import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Modal } from '../modal';
import { api, Icon } from '../../app/shared';
import { useWorkspace } from '../../app/workspace';
import { useConfirmation } from '../../app/feedback-dialog';
import type { Child, ImportResult, SchoolClass } from '../../lib/types';
import { sortChildren } from '../../lib/search';

export default function AlbumEditorModal({
  editing,
  onDismiss,
}: {
  editing: boolean;
  onDismiss: () => void;
}) {
  const { classes, album, children, loadCatalog, setError } = useWorkspace();
  const navigate = useNavigate();
  const { ask, confirmation } = useConfirmation();
  const [name, setName] = useState(editing ? album.name : '');
  const [folder, setFolder] = useState(false);
  const [busy, setBusy] = useState(false);

  const groups = useMemo<SchoolClass[]>(() => {
    const merged: SchoolClass[] = classes.map((g) => ({ ...g, kids: [...g.kids] }));
    if (editing) {
      for (const kid of children) {
        let group = merged.find((g) => g.id === kid.classId);
        if (!group) {
          group = { id: kid.classId!, name: kid.group!, kids: [] };
          merged.push(group);
        }
        group.name = kid.group!;
        group.kids = [...group.kids.filter((c) => c.id !== kid.id), kid];
      }
    }
    return merged.map((g) => ({ ...g, kids: sortChildren(g.kids) }));
  }, [classes, editing, children]);

  const [ids, select] = useState<string[]>(() =>
    editing
      ? children.map((c) => c.id)
      : (classes
          .find((g) => g.id === new URLSearchParams(window.location.hash.split('?')[1]).get('class'))
          ?.kids.map((k) => k.id) ?? []),
  );

  function toggle(kids: Child[], checked: boolean) {
    const keys = kids.map((c) => c.id);
    select(checked ? [...new Set([...ids, ...keys])] : ids.filter((id) => !keys.includes(id)));
  }

  async function save() {
    setBusy(true);
    try {
      const path = editing ? 'albums/' + album.id : 'albums';
      const submit = (confirmed?: number) =>
        api<{ albumId: string; affected?: number }>(
          path,
          { name, ids, confirmed },
          editing ? 'PATCH' : 'POST',
        );
      let result = await submit();
      if (result.affected) {
        if (
          !(await ask({
            title: '移出已标注的孩子？',
            message: `将取消 ${result.affected} 张照片中被移出孩子的标注，其他标注保留。`,
            action: '确认移出',
            danger: true,
          }))
        ) {
          return;
        }
        result = await submit(result.affected);
        if (result.affected) throw new Error('标注数量已变化，请重试');
      }
      const id = result.albumId;
      await loadCatalog();
      navigate('/?album=' + id, { replace: true });
      if (folder) {
        const info = await api<ImportResult | null>('albums/' + id + '/folder', {});
        if (info?.failures.length) {
          setError(info.failures.map((f) => f.file + ' ' + f.error).join('\n'));
        }
        await loadCatalog();
        navigate('/?album=' + id + '&opened=1', { replace: true });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (
      !(await ask({
        title: '删除相册？',
        message: '删除本相册的标注和处理版，保留外部原图和已导出的文件。',
        danger: true,
        action: '删除相册',
      }))
    ) {
      return;
    }
    try {
      await api('albums/' + album.id, {}, 'DELETE');
      await loadCatalog();
      navigate('/', { replace: true });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      {confirmation}
      <Modal title={editing ? '管理相册' : '新建相册'} wide busy={busy} onDismiss={onDismiss}>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label>
            相册名称
            <input
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如 春季运动会"
            />
          </label>
          <div className="actions split">
            <strong>参与班级 · 已选 {ids.length} 人</strong>
            <Link className="text-button" replace to="/classes">
              班级管理
            </Link>
          </div>
          {!groups.length && <p className="muted-copy">请先新建班级并添加孩子。</p>}
          <div className="class-picker-groups">
            {groups.map((g) => {
              const count = g.kids.filter((k) => ids.includes(k.id)).length;
              return (
                <details key={g.id} className="tonal-group">
                  <summary>
                    <input
                      type="checkbox"
                      aria-label={'全选' + g.name}
                      disabled={!g.kids.length}
                      ref={(el) => {
                        if (el) el.indeterminate = count > 0 && count < g.kids.length;
                      }}
                      checked={!!count && count === g.kids.length}
                      onChange={(e) => toggle(g.kids, e.target.checked)}
                    />
                    <span className="tonal-group-name">{g.name}</span>
                    <small className="tonal-group-count">
                      {count} / {g.kids.length} 人
                    </small>
                    <span className="tonal-group-chevron" aria-hidden="true">
                      <Icon name="down" size={16} />
                    </span>
                  </summary>
                  <div className="names">
                    {g.kids.map((k) => (
                      <label key={k.id}>
                        <input
                          type="checkbox"
                          checked={ids.includes(k.id)}
                          onChange={(e) => toggle([k], e.target.checked)}
                        />
                        {k.name}
                      </label>
                    ))}
                  </div>
                </details>
              );
            })}
          </div>
          {!editing && (
            <label className="checkbox-row">
              <input type="checkbox" checked={folder} onChange={(e) => setFolder(e.target.checked)} />
              <span>创建后选择照片文件夹（仅读取原图）</span>
            </label>
          )}
          <div className="actions end">
            {editing && (
              <button type="button" className="danger" disabled={busy} onClick={remove}>
                删除相册
              </button>
            )}
            <button type="button" disabled={busy} className="quiet-button" onClick={onDismiss}>
              取消
            </button>
            <button className="primary-button" disabled={!ids.length || busy || !name.trim()}>
              {editing ? '保存' : '创建相册'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
