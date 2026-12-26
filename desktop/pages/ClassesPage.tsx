import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Modal } from '../modal';
import { EmptyState } from '../../app/components/EmptyState';
import { api, Icon, textInputProps } from '../../app/shared';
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
        <div className="actions">
          <h1>标签管理</h1>
          {!!classes.length && (
            <span className="muted-copy">
              {classes.length} 个标签组 · {classes.reduce((sum, g) => sum + g.kids.length, 0)} 个标签
            </span>
          )}
        </div>
      </section>
      {!group && (
        <EmptyState
          icon="tag"
          title="还没有标签组"
          description="先创建一个标签组并录入标签。"
          action={
            <button
              className="primary-button"
              onClick={() => {
                setName('');
                create(true);
              }}
            >
              <Icon name="plus" size={16} />
              新建标签组
            </button>
          }
        />
      )}
      {creating && (
        <Modal title="新建标签组" busy={busy} onDismiss={() => create(false)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label>
              标签组名称
              <input
                {...textInputProps}
                autoFocus
                placeholder="例如 班级名单、设备编号、拍摄场景"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className="feedback-actions">
              <button data-dismiss type="button" className="quiet-button" disabled={busy} onClick={() => create(false)}>
                取消
              </button>
              <button className="primary-button" disabled={busy || !name.trim()}>
                创建标签组
              </button>
            </div>
          </form>
        </Modal>
      )}
      {group && (
        <div className="class-layout">
          <nav aria-label="标签组列表">
            <button
              type="button"
              className="quiet-button class-nav-add"
              onClick={() => {
                setName('');
                create(true);
              }}
            >
              <Icon name="plus" size={15} />
              <span>新建标签组</span>
            </button>
            <div className="class-nav-list">
              {classes.map((g) => (
                <button
                  className={'nav-button ' + (group.id === g.id ? 'current' : '')}
                  key={g.id}
                  aria-current={group.id === g.id}
                  title={g.name}
                  onClick={() => select(g.id)}
                >
                  <span className="class-nav-name">{g.name}</span>
                  <span className="class-nav-count">{g.kids.length} 个</span>
                </button>
              ))}
            </div>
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
        title: kid ? '删除标签？' : '删除标签组？',
        message: '将从标签管理中移除「' + (kid?.name ?? group.name) + '」，历史相册和标注保留。',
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
        <div className="actions">
          <h2>{group.name}</h2>
          <button
            className="text-button"
            aria-label="编辑标签组"
            onClick={() => {
              rename(group.name);
              setView('edit');
            }}
          >
            <Icon name="edit" size={15} />
            编辑
          </button>
        </div>
        {view === 'albums' ? (
          <Link className="primary-button" state={{ background: location }} to={'/import?class=' + group.id}>
            <Icon name="plus" size={16} />
            新建相册
          </Link>
        ) : (
          <button className="quiet-button" onClick={() => setView('add')}>
            <Icon name="tag" size={15} />
            添加标签
          </button>
        )}
      </div>
      {view === 'edit' && (
        <Modal title="编辑标签组" busy={busy} onDismiss={() => setView('kids')}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void change('classes/' + group.id, { name }, 'PATCH');
            }}
          >
            <label>
              标签组名称
              <input {...textInputProps} required value={name} onChange={(e) => rename(e.target.value)} />
            </label>
            <div className="actions end">
              <button type="button" className="danger" disabled={busy} onClick={() => remove()}>
                删除标签组
              </button>
              <button data-dismiss type="button" className="quiet-button" disabled={busy} onClick={() => setView('kids')}>
                取消
              </button>
              <button className="primary-button" disabled={busy || !name.trim()}>
                保存
              </button>
            </div>
          </form>
        </Modal>
      )}
      <div className="directory-actions">
        <div className="segmented" role="group" aria-label="标签组内容">
          <button aria-pressed={view !== 'albums'} className={view !== 'albums' ? 'active' : ''} onClick={() => setView('kids')}>
            标签列表 {group.kids.length}
          </button>
          <button aria-pressed={view === 'albums'} className={view === 'albums' ? 'active' : ''} onClick={() => setView('albums')}>
            关联相册 {related.length}
          </button>
        </div>
        {view !== 'albums' && !!group.kids.length && (
          <div className="actions directory-search">
            {query.trim() && <span role="status">找到 {filteredKids.length} 个</span>}
            <label className="search-field">
              <Icon name="search" size={14} />
              <input
                {...textInputProps}
                type="search"
                aria-label="搜索标签、拼音或首字母"
                placeholder="标签名 / 拼音 / 首字母"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
        )}
      </div>
      {view === 'albums' ? (
        related.length ? (
          <div className="related-albums">
            {related.map((a) => (
              <Link className="related-album-row" key={a.id} to={'/?album=' + a.id}>
                <span className="related-album-icon" aria-hidden="true">
                  <Icon name="folder" size={16} />
                </span>
                <span className="related-album-name" title={a.name}>{a.name}</span>
                <small className="related-album-count">{a.count} 张</small>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState compact icon="folder" title="暂无关联相册" description="新建相册时会自动选中这个标签组。" />
        )
      ) : (
        <>
          {view === 'add' && (
            <BatchAddKidsModal
              group={group}
              busy={busy}
              onCancel={() => setView('kids')}
              onSubmit={(draft) => void change('classes/' + group.id + '/kids', { kids: draft }, 'POST')}
            />
          )}
          {editing && (
            <Modal title="编辑标签" busy={busy} onDismiss={() => setEditing(undefined)}>
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void change('kids/' + editing.id, editing, 'PATCH');
                }}
              >
                <label>
                  标签名
                  <input
                    {...textInputProps}
                    required
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                </label>
                <div className="feedback-actions">
                  <button
                    data-dismiss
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
          {!group.kids.length && (
            <EmptyState compact icon="tag" title="这个标签组还没有标签" description="点击「添加标签」可批量录入。" />
          )}
          {!!group.kids.length && !filteredKids.length && (
            <EmptyState compact icon="search" title="没有匹配到相关标签" description="试试其他关键词或拼音首字母。" />
          )}
          <div className="kid-list">
            {filteredKids.map((k) => (
              <div className="kid-row" key={k.id}>
                <strong className="kid-name" title={k.name}>
                  {k.name}
                </strong>
                <button
                  className="icon-button"
                  title="编辑标签"
                  aria-label={`编辑 ${k.name}`}
                  disabled={busy}
                  onClick={() => setEditing(k)}
                >
                  <Icon name="edit" size={16} />
                </button>
                <button
                  className="icon-button delete-student"
                  title="删除标签"
                  aria-label={`删除 ${k.name}`}
                  disabled={busy}
                  onClick={() => remove(k)}
                >
                  <Icon name="trash" size={16} />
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
    <Modal title="添加标签" wide busy={busy} onDismiss={onCancel}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(draft);
        }}
      >
        <small>可一次输入多个标签，用空格、换行、逗号、分号或顿号分隔。</small>
        <textarea
          {...textInputProps}
          autoFocus
          rows={4}
          aria-label="标签名称"
          placeholder="例如　陈晨，林小雨；A区设备，夜景模式"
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
              识别 {draft.length} 个标签{conflicts.includes(true) && ' · 请修改标红的标签名或移除重复项'}
            </small>
            <div className="names">
              {draft.map((d, i) => (
                <div key={i}>
                  <input
                    {...textInputProps}
                    aria-label={d.original + ' 的标签名'}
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
          <button data-dismiss type="button" className="quiet-button" disabled={busy} onClick={onCancel}>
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
