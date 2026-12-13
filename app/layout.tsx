import { Suspense } from 'react';
import WorkspaceLayout from './workspace';
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: '拾光 · 班级相册', description: '把班级里的每一个小小瞬间，整理给每一个孩子。' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body>
    <Suspense fallback={<p className="blank-state">正在加载工作台…</p>}>
      <WorkspaceLayout>{children}</WorkspaceLayout>
    </Suspense>
  </body></html>;
}
