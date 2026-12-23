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
    default: '班照通 — 班级活动照片整理归类小工具',
    template: '%s | 班照通',
  },
  description:
    '专为学校老师打造的班级活动照片整理归类小工具。选好照片点一下学生名字，合照自动分给对应的每个孩子，一键导出按学生分好的文件夹。纯本地运行，支持 macOS 与 Windows。',
  keywords: [
    '班照通',
    '班级照片整理',
    '学生照片归档',
    '幼儿园照片分类',
    '活动照片整理工具',
    '班级合照分发',
    '老师实用工具',
    '本地相册整理',
  ],
  authors: [{ name: 'Keylen (BiscuitCoder)', url: RELEASE_META.githubUrl }],
  creator: 'BiscuitCoder',
  publisher: '班照通',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    url: RELEASE_META.siteUrl,
    siteName: '班照通',
    title: '班照通 — 拍完几百张班级活动照，一键按学生分好文件夹',
    description:
      '专为学校老师打造的班级活动照片整理归类小工具。纯本地运行保护隐私，免费支持 macOS 与 Windows。',
    images: [
      {
        url: '/desktop-preview.png',
        width: 2560,
        height: 1680,
        alt: '班照通桌面端主界面预览',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: '班照通 — 班级活动照片整理归类小工具',
    description:
      '拍完几百张班级活动照，点一下学生名字，一键按学生分好文件夹。支持 macOS & Windows。',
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
