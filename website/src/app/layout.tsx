import type { Metadata, Viewport } from 'next';
import { RELEASE_META } from '@/lib/releases';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#f7f7f5',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(RELEASE_META.siteUrl),
  title: {
    default: '照片分分 — 本地照片标签分类与归档工具',
    template: '%s | 照片分分',
  },
  description:
    '照片分分，各归其类。适合活动照片、商品分类、人员分组、设备巡检和摄影素材整理。在本地快速打标签，按标签导出，多标签照片自动归入每个对应目录。支持 macOS 和 Windows。',
  keywords: [
    '照片分分',
    '照片分类',
    '照片标签整理',
    '按标签归档',
    '商品图片分类',
    '活动照片整理工具',
    '设备巡检照片',
    '摄影素材归档',
    '本地相册整理',
  ],
  authors: [{ name: 'Keylen (BiscuitCoder)', url: RELEASE_META.githubUrl }],
  creator: 'BiscuitCoder',
  publisher: '照片分分',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    url: RELEASE_META.siteUrl,
    siteName: '照片分分',
    title: '照片分分 — 按标签分类整理本地照片',
    description:
      '照片分分，各归其类。适合活动照片、商品分类、人员分组、设备巡检和摄影素材整理。在本地快速打标签，按标签导出，多标签照片自动归入每个对应目录。支持 macOS 和 Windows。',
    images: [
      {
        url: '/desktop-preview.png',
        width: 2560,
        height: 1680,
        alt: '照片分分桌面端主界面预览',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: '照片分分 — 本地照片标签分类与归档工具',
    description:
      '在本地给照片打标签，支持活动照片、商品分类、设备巡检与素材整理，导出时自动按标签建好文件夹。支持 macOS & Windows。',
    images: ['/desktop-preview.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
    },
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
