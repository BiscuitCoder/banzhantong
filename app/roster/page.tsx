'use client';

import { FeedbackDialog } from '../feedback-dialog';
import { api, Icon, textInputProps } from '../shared';
import { useWorkspace } from '../workspace';
import { useEffect, useRef, useState } from 'react';
import type { Child } from '@/lib/types';

function RosterRow({ child, onSaved }: { child: Child; onSaved: () => void }) {
  const [name, setName] = useState(child.name);
  const [aliases, setAliases] = useState(child.aliases);
  const [state, setState] = useState('');
  const queue = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => { setName(child.name); setAliases(child.aliases); }, [child]);
  function save(patch: Partial<Child> = {}) {
    const value = { name, aliases, active: child.active, ...patch };
    if (value.name === child.name && value.aliases === child.aliases && value.active === child.active) return;
    setState('保存中…');
    queue.current = queue.current.catch(() => {}).then(async () => {
      try { await api(`children/${child.id}`, value, 'PATCH'); setState('已保存'); onSaved(); }
      catch (error) { setState((error as Error).message); }
    });
  }
  return <div className={`roster-row ${child.active ? '' : 'disabled-row'}`}>
    <input {...textInputProps} aria-label={`姓名 ${child.name}`} value={name} onChange={e => setName(e.target.value)} onBlur={() => save()}/>
    <input {...textInputProps} aria-label={`搜索别名 ${child.name}`} placeholder="搜索别名，多个用逗号分隔" value={aliases} onChange={e => setAliases(e.target.value)} onBlur={() => save()}/>
    <button className="quiet-button" onClick={() => save({ active: !child.active })}>{child.active ? '停用' : '启用'}</button>
    <span className="roster-state" aria-live="polite">{state}</span>
  </div>;
}

export default function RosterPage() {
  const { children, loadCatalog } = useWorkspace();
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');
  return <>
    {error && <FeedbackDialog title="添加成员失败" message={error} onClose={() => setError('')}/>}
    <section className="page-heading"><div><p className="eyebrow">CLASS ROSTER</p><h1>每一个名字，都值得记住</h1><p>修改后自动保存。停用保留已有绑定，姓名与别名都可用于搜索。</p></div></section>
    <section className="roster-panel"><div className="roster-note">名单根据截图录入，请核对生僻字。“待确认姓名”对应手写姓名，可直接修改。</div>
      <div className="roster-table-heading"><span>成员姓名</span><span>搜索别名 / 多音字</span><span>状态</span></div>
      {children.map(child => <RosterRow key={child.id} child={child} onSaved={() => void loadCatalog()}/>)}
      <form className="add-child" onSubmit={async e => { e.preventDefault(); if (!newName.trim()) return; try { await api('children', { name: newName, aliases: '', active: true }); setNewName(''); await loadCatalog(); } catch (e) { setError((e as Error).message); } }}><input {...textInputProps} placeholder="输入新成员姓名" aria-label="新增成员姓名" value={newName} onChange={e => setNewName(e.target.value)} required/><button className="primary-button" type="submit"><Icon name="plus" size={16}/>添加成员</button></form>
    </section>
  </>;
}
