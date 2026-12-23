import Link from 'next/link';
import { RELEASE_META } from '@/lib/releases';
import { GithubIcon } from './Icons';

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand-wordmark" aria-label="班照通首页">
          <img src="/icon.svg" alt="" width={24} height={24} className="brand-icon" />
          <span>
            班照通<span className="brand-dot">.</span>
          </span>
        </Link>

        <nav className="header-nav" aria-label="主导航">
          <Link href="/#features">功能特性</Link>
          <Link href="/#download">下载安装</Link>
          <Link href="/changelog">更新日志</Link>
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
            <GithubIcon size={17} />
          </a>
          <Link href="/#download" className="btn btn-dark btn-sm">
            立即下载
          </Link>
        </div>
      </div>
    </header>
  );
}
