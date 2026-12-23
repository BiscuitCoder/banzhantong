import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { CHANGELOG_LABELS, RELEASE_META } from '@/lib/releases';

export const metadata: Metadata = {
  title: '更新日志',
  description: `查看班照通桌面版（当前最新 v${RELEASE_META.version}）的全部历史版本更新记录、新功能、性能优化与问题修复。`,
  alternates: {
    canonical: '/changelog',
  },
  openGraph: {
    title: '更新日志 | 班照通',
    description: `班照通桌面版最新 v${RELEASE_META.version} 及历次版本发布说明。`,
    url: `${RELEASE_META.siteUrl}/changelog`,
  },
};

export default function ChangelogPage() {
  return (
    <>
      <SiteHeader />

      <main className="container" style={{ paddingBottom: '72px' }}>
        <div className="page-hero">
          <Link href="/" className="back-link">
            ← 返回官网首页
          </Link>
          <h1>更新日志</h1>
          <p>
            当前最新正式版为 <strong>v{RELEASE_META.version}</strong>（发布于{' '}
            {RELEASE_META.releasedAt}）。桌面端用户可直接在「系统设置 → 检查更新」内在线升级。
          </p>
        </div>

        <div className="changelog-grid">
          {RELEASE_META.changelog.map((entry, idx) => (
            <article key={entry.version} className="changelog-card">
              <div className="changelog-head">
                <div className="changelog-version-wrap">
                  <strong className="changelog-version">v{entry.version}</strong>
                  {idx === 0 && <span className="latest-pill">最新版本</span>}
                </div>
                <span className="changelog-date">{entry.date}</span>
              </div>
              <p className="changelog-summary">{entry.summary}</p>
              <ul className="changelog-items">
                {entry.items.map((item, i) => (
                  <li key={i}>
                    <span className={`tag-badge tag-${item.type}`}>
                      {CHANGELOG_LABELS[item.type]}
                    </span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <div style={{ marginTop: '32px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <Link href="/#download" className="btn btn-dark btn-sm">
            下载最新版本 v{RELEASE_META.version}
          </Link>
          <a
            href={RELEASE_META.releasesUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-light btn-sm"
          >
            在 GitHub Releases 查看全部包
          </a>
        </div>
      </main>
    </>
  );
}
