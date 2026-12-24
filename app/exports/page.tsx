'use client';

import { FeedbackDialog, useConfirmation } from '../feedback-dialog';
import { EmptyState } from '../components/EmptyState';
import { LoadingState } from '../components/LoadingState';
import { api, desktop, Icon, textInputProps } from '../shared';
import { useWorkspace } from '../workspace';
import { useEffect, useState } from 'react';
import type { ExportRecord } from '@/lib/types';

export default function ExportHistory() {
  const { albums } = useWorkspace();
  const { ask, confirmation } = useConfirmation();
  const [rows, setRows] = useState<ExportRecord[]>();
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let stopped = false;
    let timer: number;
    async function load() {
      try {
        const records = await api<ExportRecord[]>('exports');
        if (stopped) return;
        setRows(records);
        if (records.some(r => r.status === 'running' || !desktop && r.delivery?.status === 'sending')) {
          timer = window.setTimeout(load, 2000);
        }
      } catch (e) { if (!stopped) setError((e as Error).message); }
    }
    void load();
    return () => { stopped = true; clearTimeout(timer); };
  }, [revision]);

  async function send(row: ExportRecord, name: string, to: string) {
    const count = row.copies - row.missing;
    if (!(await ask({
      title: '发送照片归档？', action: '确认发送',
      message: `将「${name}」中所有成员的 ${count} 份照片发送至 ${to}。\n${desktop ? '归档较大时会分多封发送。' : '共 '+row.parts+' 封邮件。'}${row.missing ? '缺失的 ' + row.missing + ' 份不会发送。' : ''}${row.delivery ? '本次将从第 1 包开始发送。' : ''}`,
    }))) return;
    setBusy(true);
    setError('');
    try {
      await api(`exports/${row.id}/email`, { to, missing: row.missing });
      setSelected('');
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); setRevision(n=>n+1); }
  }

  async function removeRecord(row: ExportRecord, name: string) {
    let deleteFiles = false;
    if (
      !(await ask({
        title: '删除导出记录？',
        action: '确认删除',
        danger: true,
        message: <>
          将移除「{name}」的这条导出记录，保留相册原图。
          <label className="delete-export-files">
            <input type="checkbox" onChange={event => { deleteFiles = event.currentTarget.checked; }}/>
            同时将本次导出的文件夹移入系统回收站
          </label>
        </>,
      }))
    ) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api(`exports/${row.id}`, { deleteFiles }, 'DELETE');
      setRevision((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    {confirmation}
    <section className="page-heading history-heading">
      <h1>导出记录{rows && <small>共 {rows.length} 条</small>}</h1>
      <button className="quiet-button" onClick={() => { setError(''); setRevision(n => n + 1); }}><Icon name="rotate" size={15}/>刷新</button>
    </section>
    {error && <FeedbackDialog title="导出记录操作失败" message={error} onClose={() => setError('')}/>}
    <section className="history" aria-label="全部导出记录">
      {!rows && !error && <LoadingState variant="list" count={4} label="正在读取归档…" />}
      {rows?.length === 0 && (
        <EmptyState
          compact
          icon="folder"
          title="暂无导出记录"
          description="在相册工作台导出后，记录会显示在这里。"
        />
      )}
      {!!rows?.length && <div className="history-line history-head">
        <span>相册名称</span><span>导出时间 ↓</span><span>照片数量</span><span>文件大小</span><span>操作</span>
      </div>}
      {rows?.map(row => {
        const name = row.folderName || row.name || albums.find(a => a.id === row.albumId)?.name || '活动相册';
        const delivery = desktop ? undefined : row.delivery;
        const sending = delivery?.status === 'sending';
        const expanded = selected === row.id;
        const issue = row.status === 'running' ? '正在归档…' : row.status === 'failed' ? '归档失败' :
          row.issue || (!row.parts ? '空归档' : row.missing ? `缺少 ${row.missing} 份副本，仅发送现存的 ${row.copies - row.missing} 份` : '');
        return <article key={row.id}>
          <div className="history-line">
            <strong>{name}</strong>
            <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' })}</time>
            <span>{row.photos} 张</span>
            <span>{row.parts ? (row.bytes / 1024 / 1024).toFixed(1) + ' MB' : '—'}</span>
            <div className="actions">{desktop && <>
              <button className="quiet-button" title="打开文件夹" onClick={() => api(`exports/${row.id}/open`, {}).catch(e => setError(e.message))}>
                <Icon name="folder" size={16}/>打开
              </button>
              <button className="danger" disabled={busy} onClick={() => void removeRecord(row, name)}>删除</button>
            </>}
            {!desktop && <button className="quiet-button" aria-expanded={expanded} disabled={row.status!=="done" || !row.parts || sending || busy}
              onClick={() => setSelected(expanded ? '' : row.id)}>
              {!expanded && <Icon name="mail" size={16}/>}{sending ? '发送中…' : expanded ? '取消' : '发送至邮箱'}
            </button>}</div>
          </div>
          {issue && <p className="history-warning">{issue}</p>}
          {delivery && <p role="status" className={delivery.status === 'failed' ? 'history-warning' : ''}>
            {sending ? '正在发送' : delivery.status === 'sent' ? '已提交邮件服务器' : '发送失败'} · {delivery.to} · 已提交 {delivery.sent} 封 {delivery.error}
          </p>}
          {!desktop && selected === row.id && <form onSubmit={e => {
            e.preventDefault();
            void send(row, name, String(new FormData(e.currentTarget).get('to')).trim());
          }}>
            <p>按姓名整理的 {row.copies - row.missing} 份照片将按大小分包发送，每个 ZIP 可单独解压。</p>
            <input {...textInputProps} autoFocus required type="email" name="to" aria-label="收件邮箱" placeholder="请输入收件邮箱"/>
            <button className="primary-button" disabled={busy || sending}>确认发送</button>
          </form>}
        </article>;
      })}
    </section>
  </>;
}
