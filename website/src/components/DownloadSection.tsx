'use client';

import { useEffect, useState } from 'react';
import { formatFileSize, RELEASE_META, type DownloadEntry } from '@/lib/releases';
import { AppleIcon, DownloadIcon, GithubIcon, WindowsIcon } from './Icons';

function detectPlatformId(): string {
  if (typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('win')) return 'windows-x64';
  if (ua.includes('mac')) {
    // Default recommend Apple Silicon on modern Macs while showing both options clearly.
    return 'macos-arm64';
  }
  return '';
}

function getPlatformIcon(id: string) {
  if (id.startsWith('windows')) return <WindowsIcon size={20} />;
  return <AppleIcon size={20} />;
}

export function DownloadSection() {
  const [recommended, setRecommended] = useState<string>('');

  useEffect(() => {
    setRecommended(detectPlatformId());
  }, []);

  return (
    <section id="download" className="section">
      <div className="container">
        <div className="section-head">
          <div className="eyebrow">下载安装 · V{RELEASE_META.version}</div>
          <h2 className="section-title">选择适合你电脑的安装包</h2>
          <p className="section-desc">
            最新正式版发布于 {RELEASE_META.releasedAt}。官网直链部署于 Cloudflare 全球节点，后续可在软件「系统设置」内一键在线升级。
          </p>
        </div>

        <div className="download-grid">
          {RELEASE_META.downloads.map((item: DownloadEntry) => {
            const isRec = recommended === item.id;
            const hasLocalFile = Boolean(item.sitePath && item.sizeBytes > 0);
            const primaryHref = hasLocalFile ? item.sitePath : item.githubUrl;
            const sizeLabel = formatFileSize(item.sizeBytes);

            return (
              <article
                key={item.id}
                className={`download-card ${isRec ? 'is-recommended' : ''}`}
              >
                <div className="download-card-top">
                  <div className="platform-icon">{getPlatformIcon(item.id)}</div>
                  {isRec && <span className="rec-badge">推荐当前设备</span>}
                </div>

                <h3>{item.label}</h3>
                <p className="download-meta">
                  {item.arch} · {item.requirement}
                </p>

                <div className="download-card-actions">
                  <a
                    href={primaryHref}
                    className={`btn ${isRec ? 'btn-dark' : 'btn-light'} btn-block`}
                    target={hasLocalFile ? undefined : '_blank'}
                    rel={hasLocalFile ? undefined : 'noopener noreferrer'}
                    download={hasLocalFile ? item.filename : undefined}
                  >
                    <DownloadIcon size={16} />
                    <span>
                      {hasLocalFile
                        ? `官网下载${sizeLabel ? ` (${sizeLabel})` : ''}`
                        : '前往 GitHub 下载'}
                    </span>
                  </a>

                  {hasLocalFile ? (
                    <a
                      href={item.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="backup-link"
                    >
                      <GithubIcon size={14} />
                      <span>GitHub Releases 备用下载</span>
                    </a>
                  ) : (
                    <span className="backup-hint">
                      本地包尚未同步，点击上方前往 Releases 获取
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <div className="install-tips">
          <div className="tip-card">
            <strong>macOS 安装提示</strong>
            <p>
              打开对应芯片的 <code>.dmg</code> 文件，将「照片分分」拖入「应用程序」文件夹。如遇未公证提示，可在「系统设置 → 隐私与安全性」中点击「仍要打开」。
            </p>
          </div>
          <div className="tip-card">
            <strong>Windows 安装与数据位置</strong>
            <p>
              运行 <code>.exe</code> 安装包按向导完成安装。本地图库数据保存在系统用户目录下，卸载重装或在线更新均不会丢失相册和标注。
            </p>
          </div>
          <div className="tip-card">
            <strong>自动更新接口</strong>
            <p>
              桌面端默认从 <code>{RELEASE_META.siteUrl}/latest.json</code> 检查签名更新，网络异常时自动回退至 GitHub Releases。
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
