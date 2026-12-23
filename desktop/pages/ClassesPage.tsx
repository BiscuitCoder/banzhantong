import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Modal } from '../modal';
import { api, Icon } from '../../app/shared';
import { useWorkspace } from '../../app/workspace';
import { useConfirmation } from '../../app/feedback-dialog';
import type { Child, SchoolClass } from '../../lib/types';
import { searchChildren } from '../../lib/search';

export default function ClassesPage() {
  const { classes, loadCatalog, setError } = useWorkspace();
  const [current, select] = useState('');
  const group = classes.find((g) => g.id === current) ?? classes[0];
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, create] = useState(false);

  async function save() {
    try {
      setBusy(true);
      const id = await api<string>('classes', { name });
      await loadCatalog();
      select(id);
      setName('');
      create(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="page-heading">
        <h1>班级管理</h1>
        <button
          className="primary-button"
          onClick={() => {
            setName('');
            create(true);
          }}
        >
          <Icon name="plus" />
          新建班级
        </button>
      </section>
      {!group && (
        <div className="blank-state">
          <Icon name="people" size={36} />
          <h2>还没有班级</h2>
          <p>先创建一个班级并录入孩子名单。</p>
        </div>
      )}
      {creating && (
        <Modal title="新建班级" busy={busy} onDismiss={() => create(false)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label>
              班级名称
              <input
                autoFocus
                placeholder="例如 小一班"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className="feedback-actions">
              <button type="button" className="quiet-button" disabled={busy} onClick={() => create(false)}>
                取消
              </button>
              <button className="primary-button" disabled={busy || !name.trim()}>
                创建班级
              </button>
            </div>
          </form>
        </Modal>
      )}
      {group && (
        <div className="class-layout">
          <nav aria-label="班级列表">
            {classes.map((g) => (
              <button
                className={'nav-button ' + (group.id === g.id ? 'current' : '')}
                key={g.id}
                onClick={() => select(g.id)}
              >
                <span className="class-nav-name">{g.name}</span>
                <span className="class-nav-count">{g.kids.length}</span>
              </button>
            ))}
          </nav>
          <ClassDirectory key={group.id} group={group} />
        </div>
      )}
    </>
  );
}

function ClassDirectory({ group }: { group: SchoolClass }) {
  const { albums, loadCatalog, setError } = useWorkspace();
  const { ask, confirmation } = useConfirmation();
  const [view, setView] = useState<'kids' | 'albums' | 'edit' | 'add'>('kids');
  const [query, search] = useState('');
  const [name, rename] = useState(group.name);
  const location = useLocation();
  const [editing, setEditing] = useState<Child>();
  const [busy, setBusy] = useState(false);

  const related = useMemo(
    () => albums.filter((a) => a.groups?.some((g) => g.id === group.id)),
    [albums, group.id],
  );

  const filteredKids = useMemo(() => searchChildren(group.kids, query), [group.kids, query]);

  async function change(path: string, body: unknown, method: string) {
    setBusy(true);
    try {
      await api(path, body, method);
      await loadCatalog();
      setView('kids');
      setEditing(undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(kid?: Child) {
    if (
      await ask({
        title: kid ? '删除孩子？' : '删除班级？',
        message: '将从班级管理中移除「' + (kid?.name ?? group.name) + '」，历史相册和标注保留。',
        action: '确认删除',
        danger: true,
      })
    ) {
      await change(kid ? 'kids/' + kid.id : 'classes/' + group.id, {}, 'DELETE');
    }
  }

  return (
    <section className="panel">
      {confirmation}
      <div className="actions split directory-header">
        <h2>{group.name}</h2>
        <button
          className="text-button"
          onClick={() => {
            rename(group.name);
            setView('edit');
          }}
        >
          编辑班级
        </button>
      </div>
      {view === 'edit' && (
        <Modal title="编辑班级" busy={busy} onDismiss={() => setView('kids')}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void change('classes/' + group.id, { name }, 'PATCH');
            }}
          >
            <label>
              班级名称
              <input required value={name} onChange={(e) => rename(e.target.value)} />
            </label>
            <div className="actions end">
              <button type="button" className="danger" disabled={busy} onClick={() => remove()}>
                删除班级
              </button>
              <button type="button" className="quiet-button" disabled={busy} onClick={() => setView('kids')}>
                取消
              </button>
              <button className="primary-button" disabled={busy || !name.trim()}>
                保存
              </button>
            </div>
          </form>
        </Modal>
      )}
      <div className="segmented">
        <button className={view !== 'albums' ? 'active' : ''} onClick={() => setView('kids')}>
          孩子名单 {group.kids.length}
        </button>
        <button className={view === 'albums' ? 'active' : ''} onClick={() => setView('albums')}>
          关联相册 {related.length}
        </button>
      </div>
      {view === 'albums' ? (
        <div className="related-albums">
          {related.map((a) => (
            <Link className="album-link related-album-row" key={a.id} to={'/?album=' + a.id}>
              <Icon name="folder" size={16} />
              <span>{a.name}</span>
              <small>{a.count} 张</small>
            </Link>
          ))}
          <Link className="text-button related-new-link" state={{ background: location }} to={'/import?class=' + group.id}>
            ＋ 新建相册
          </Link>
        </div>
      ) : (
        <>
          <div className="actions split directory-actions">
            <label className="search-field">
              <Icon name="search" size={16} />
              <input
                type="search"
                aria-label="搜索姓名或拼音"
                placeholder="搜索姓名或拼音"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <button className="primary-button" onClick={() => setView('add')}>
              <Icon name="plus" size={16} />
              添加孩子
            </button>
          </div>
          {view === 'add' && (
            <BatchAddKidsModal
              group={group}
              busy={busy}
              onCancel={() => setView('kids')}
              onSubmit={(draft) => void change('classes/' + group.id + '/kids', { kids: draft }, 'POST')}
            />
          )}
          {editing && (
            <Modal title="编辑孩子" busy={busy} onDismiss={() => setEditing(undefined)}>
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void change('kids/' + editing.id, editing, 'PATCH');
                }}
              >
                <label>
                  显示名
                  <input
                    required
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                </label>
                <label>
                  搜索别名
                  <input
                    value={editing.aliases}
                    onChange={(e) => setEditing({ ...editing, aliases: e.target.value })}
                  />
                </label>
                <div className="feedback-actions">
                  <button
                    type="button"
                    className="quiet-button"
                    disabled={busy}
                    onClick={() => setEditing(undefined)}
                  >
                    取消
                  </button>
                  <button disabled={busy} className="primary-button">
                    保存
                  </button>
                </div>
              </form>
            </Modal>
          )}
          {!group.kids.length && <p className="empty-list">这个班级还没有孩子</p>}
          {!!group.kids.length && !filteredKids.length && <p className="empty-list">没有匹配到相关姓名</p>}
          <div className="kid-list">
            {filteredKids.map((k) => (
              <div className="kid-row" key={k.id}>
                <strong>{k.name}</strong>
                <span className="kid-aliases">{k.aliases}</span>
                <button className="text-button" onClick={() => setEditing(k)}>
                  编辑
                </button>
                <button className="danger" onClick={() => remove(k)}>
                  删除
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function BatchAddKidsModal({
  group,
  busy,
  onCancel,
  onSubmit,
}: {
  group: SchoolClass;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (draft: { name: string; original: string }[]) => void;
}) {
  const [raw, setRaw] = useState('');
  const [draft, setDraft] = useState<{ name: string; original: string }[]>([]);

  const conflicts = useMemo(() => {
    const taken = new Set(group.kids.map((k) => k.name));
    return draft.map((d) => {
      const name = d.name.trim();
      if (!name || taken.has(name)) return true;
      taken.add(name);
      return false;
    });
  }, [group.kids, draft]);

  return (
    <Modal title="添加孩子" wide busy={busy} onDismiss={onCancel}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(draft);
        }}
      >
        <small>可一次输入多个姓名，用空格、换行、逗号、分号或顿号分隔。</small>
        <textarea
          autoFocus
          rows={4}
          aria-label="孩子姓名"
          placeholder="例如　陈晨，林小雨；王可可"
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            setDraft(
              e.target.value
                .split(/[\s,，;；、|｜]+/u)
                .filter(Boolean)
                .map((name) => ({ name, original: name })),
            );
          }}
        />
        {draft.length > 0 && (
          <>
            <small>
              识别 {draft.length} 人{conflicts.includes(true) && ' · 请修改标红的显示名或移除重复项'}
            </small>
            <div className="names">
              {draft.map((d, i) => (
                <div key={i}>
                  <input
                    aria-label={d.original + ' 的显示名'}
                    aria-invalid={conflicts[i]}
                    value={d.name}
                    onChange={(e) =>
                      setDraft(draft.map((v, j) => (i === j ? { ...v, name: e.target.value } : v)))
                    }
                  />
                  <button
                    type="button"
                    aria-label="移除"
                    onClick={() => setDraft(draft.filter((_, j) => i !== j))}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="feedback-actions">
          <button type="button" className="quiet-button" disabled={busy} onClick={onCancel}>
            取消
          </button>
          <button className="primary-button" disabled={busy || !draft.length || conflicts.includes(true)}>
            确认添加
          </button>
        </div>
      </form>
    </Modal>
  );
}
