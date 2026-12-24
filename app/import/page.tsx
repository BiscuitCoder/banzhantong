'use client';

import { FeedbackDialog } from '../feedback-dialog';
import { useDefaultAlbumName, api, desktop, Icon, textInputProps } from '../shared';
import { useWorkspace } from '../workspace';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ImportResult } from '@/lib/types';

export default function ImportPage() {
  const router = useRouter();
  const { loadCatalog, albums } = useWorkspace();
  const defaultName = useDefaultAlbumName(albums);
  const [error, setError] = useState('');
  const [directory, setDirectory] = useState('');
  const [albumName, setAlbumName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  async function doImport(e: React.FormEvent) {
    e.preventDefault(); setImporting(true); setError(''); setImportResult(null);
    try {
      const result = await api<ImportResult>('albums', { directory, name: albumName.trim() || defaultName });
      setImportResult(result); await loadCatalog(); router.replace('/import?album=' + result.albumId);
    } catch (e) { setError((e as Error).message); } finally { setImporting(false); }
  }
  return <>
    {error && <FeedbackDialog title="导入失败" message={error} onClose={() => setError('')}/>}
    <section className="page-heading"><div><p className="eyebrow">ADD A COLLECTION</p><h1>把新的回忆放进来</h1><p>从本机文件夹导入。支持 JPEG、PNG、WebP，自动识别重复照片。</p></div></section>
    <section className="import-panel"><div className="import-illustration"><Icon name="folder" size={60}/><span>一个文件夹，一段共同回忆。</span></div>
      <form onSubmit={doImport}><label>相册名称<input {...textInputProps} placeholder={defaultName} value={albumName} onChange={e => setAlbumName(e.target.value)} disabled={importing}/></label>
         {desktop ? <button type="button" className="quiet-button" disabled={importing} onClick={async () => {
          try {
            const path = await api<string | null>('choose-directory');
            if (path) setDirectory(path);
          } catch (error) { setError((error as Error).message); }
        }}><Icon name="folder"/>{directory || '选择照片文件夹'}</button> : <label>本机文件夹的完整路径<input {...textInputProps} placeholder="/Users/你的名字/Pictures/活动相册" required value={directory} onChange={e => setDirectory(e.target.value)} disabled={importing}/></label>}
        <p className="form-note">会递归读取子文件夹，并复制原图到本地图库。原文件保留，相同目录重复导入只补充新照片。</p>
        <button className="primary-button" disabled={importing || !directory}>{importing ? '正在校验并导入，请稍候…' : '导入照片'}</button>
      </form>
      {importResult && <div className="import-result" role="status"><strong>新增 {importResult.added} 张 · 已存在 {importResult.existing} 张 · 失败 {importResult.failures.length} 张</strong>
        <button className="text-button" onClick={() => router.push('/?album=' + importResult.albumId)}>查看相册</button>{importResult.failures.length > 0 && <details><summary>查看导入失败文件</summary>{importResult.failures.map((f, i) => <p key={i}>{f.file}：{f.error}</p>)}</details>}</div>}
    </section>
  </>;
}
