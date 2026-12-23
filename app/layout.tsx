import { Suspense } from 'react';
import WorkspaceLayout from './workspace';
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: '照片分分', description: '照片分分，人人有份。' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body>
    <Suspense fallback={<p className="blank-state">正在加载工作台…</p>}>
      <WorkspaceLayout>{children}</WorkspaceLayout>
    </Suspense>
  </body></html>;
}
