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
    default: '班照通 — 专为老师打造的本地班级照片整理与标注工具',
    template: '%s | 班照通',
  },
  description:
    '班照通是一款专为幼儿园与中小学老师打造的免费桌面软件。纯本地离线存储保护学生隐私，支持拼音首字母秒级标注、合照多人归档、一键去水印及签名在线自动更新，支持 macOS 与 Windows。',
  keywords: [
    '班照通',
    '班级照片整理',
    '学生照片归档',
    '幼儿园照片分类',
    '照片标注工具',
    '拼音搜索照片',
    '照片去水印',
    '本地相册管理',
    '教师效率工具',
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
    title: '班照通 — 专为老师打造的本地班级照片整理与标注工具',
    description:
      '纯本地高速图库管理、拼音首字母快速标注、合照自动按学生归档、内置去水印与在线更新。免费支持 macOS 与 Windows。',
    images: [
      {
        url: '/icon.svg',
        width: 512,
        height: 512,
        alt: '班照通应用图标',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: '班照通 — 本地班级照片整理与标注工具',
    description:
      '纯本地离线保护学生隐私，拼音秒选学生、一键按学生导出归档文件夹，免费支持 macOS & Windows。',
    images: ['/icon.svg'],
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
