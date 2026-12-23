'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { detectDevice, getDownloadTarget, type DetectedDevice } from '@/lib/platform';
import { RELEASE_META } from '@/lib/releases';
import { ChangelogButton } from './ChangelogModal';
import { DownloadIcon, GithubIcon } from './Icons';

export function SiteHeader() {
  const [detected, setDetected] = useState<DetectedDevice | null>(null);

  useEffect(() => {
    let cancelled = false;
    detectDevice().then((result) => {
      if (!cancelled) setDetected(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const matched =
    RELEASE_META.downloads.find((d) => d.id === (detected?.id ?? 'macos-arm64')) ??
    RELEASE_META.downloads[0];
  const downloadTarget = getDownloadTarget(matched);

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand-wordmark" aria-label="照片分分首页">
          <img src="/icon.svg" alt="照片分分图标" width={36} height={36} className="brand-icon" />
          <span>照片分分</span>
        </Link>

        <nav className="header-nav" aria-label="主导航">
          <Link href="/#features">功能介绍</Link>
          <Link href="/#guide">安装说明</Link>
          <ChangelogButton className="nav-link-btn">更新日志</ChangelogButton>
          <Link href="/#contact">反馈交流</Link>
        </nav>

        <div className="header-actions">
          <a
            href={RELEASE_META.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="icon-pill-btn"
            aria-label="访问 GitHub 开源仓库"
            title="GitHub 开源仓库"
          >
            <GithubIcon size={18} />
          </a>
          <a
            href={downloadTarget.href}
            className="btn btn-dark btn-sm"
            target={downloadTarget.isLocal ? undefined : '_blank'}
            rel={downloadTarget.isLocal ? undefined : 'noopener noreferrer'}
            download={downloadTarget.filename}
          >
            <DownloadIcon size={15} />
            <span>免费下载</span>
          </a>
        </div>
      </div>
    </header>
  );
}
