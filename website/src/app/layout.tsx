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
    default: '照片分分 — 活动照片整理归类小工具',
    template: '%s | 照片分分',
  },
  description:
    '照片分分，人人有份。为学校活动、公司团建和婚礼整理照片。在本地标记人物，按姓名导出，合照每人一份。支持 macOS 和 Windows。',
  keywords: [
    '照片分分',
    '照片整理',
    '按姓名归档',
    '幼儿园照片分类',
    '活动照片整理工具',
    '婚礼合照分发',
    '公司活动照片',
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
    title: '照片分分 — 按姓名整理活动照片',
    description:
      '照片分分，人人有份。为学校活动、公司团建和婚礼整理照片。在本地标记人物，按姓名导出，合照每人一份。支持 macOS 和 Windows。',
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
    title: '照片分分 — 活动照片整理归类小工具',
    description:
      '在本地标记照片中的人物，导出时自动按姓名分好文件夹。支持 macOS & Windows。',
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
