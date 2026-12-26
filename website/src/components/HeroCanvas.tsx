'use client';

import { useEffect, useState } from 'react';

function FolderIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 6.75A2.75 2.75 0 0 1 5.75 4h3.9a2.75 2.75 0 0 1 2.02.88l1.1 1.2c.24.27.58.42.94.42h4.54A2.75 2.75 0 0 1 21 9.25v8A2.75 2.75 0 0 1 18.25 20H5.75A2.75 2.75 0 0 1 3 17.25v-10.5Z" />
    </svg>
  );
}

export function HeroCanvas() {
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    if (!zoomOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [zoomOpen]);

  return (
    <div className="hero-visual">
      <div className="desktop-window">
        <div className="window-titlebar" aria-hidden="true">
          <div className="window-dots">
            <span className="dot-red" />
            <span className="dot-yellow" />
            <span className="dot-green" />
          </div>
          <span className="window-title">照片分分</span>
          <span className="window-spacer" />
        </div>

        <button
          type="button"
          className="screenshot-trigger"
          onClick={() => setZoomOpen(true)}
          aria-label="放大查看照片分分桌面端主界面截图"
        >
          <img
            src="/desktop-preview.png"
            alt="照片分分桌面端主界面截图：活动照片、商品分类与多场景标签快速整理归档"
            width={1280}
            height={840}
            className="desktop-screenshot-img"
            fetchPriority="high"
          />
        </button>
      </div>

      {/* Single curved red arrow from top-right "导出相册" button to the floating folder card */}
      <svg
        className="export-connector-arrow"
        aria-hidden="true"
        viewBox="0 0 60 264"
        preserveAspectRatio="none"
        fill="none"
      >
        <defs>
          <linearGradient id="exportArrowRed" x1="8" y1="14" x2="26" y2="242" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f43f5e" />
            <stop offset="100%" stopColor="#dc2626" />
          </linearGradient>
        </defs>
        <circle cx="10" cy="14" r="6" fill="rgba(244, 63, 94, 0.2)" />
        <circle cx="10" cy="14" r="3.2" fill="#f43f5e" />
        <path
          d="M14 14 C 52 14, 54 214, 24 236"
          stroke="url(#exportArrowRed)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M27.5 224 L20.5 239 L36.5 238 L30.2 232.2 Z"
          fill="#dc2626"
          stroke="#dc2626"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </svg>

      {/* Floating exported folder directory card */}
      <div className="export-preview-wrap" aria-label="按相册和标签归档示例">
        <div className="export-float-card">
          <div className="export-float-head">
            <span className="export-folder-root-icon">
              <FolderIcon size={15} />
            </span>
            <strong className="export-root-name">归档</strong>
          </div>

          <ul className="export-tree">
            <li>
              <span><FolderIcon />2026 春季运动会</span>
              <ul>
                <li>
                  <span><FolderIcon size={14} />接力赛</span>
                  <ul className="archive-photos">
                    {['0321', '0327', '0345'].map(id => (
                      <li key={id}>
                        <span><i aria-hidden="true" />IMG_{id}.jpg</span>
                      </li>
                    ))}
                  </ul>
                </li>
                {['林*雨', '陈*轩'].map(name => (
                  <li key={name}><span><FolderIcon size={14} />{name}</span></li>
                ))}
              </ul>
            </li>
            {['新款商品分类', '摄影素材归档'].map(album => (
              <li key={album}><span><FolderIcon />{album}</span></li>
            ))}
          </ul>

          <div className="export-float-foot">
            多标签照片自动归入对应文件夹
          </div>
        </div>
      </div>

      {zoomOpen && (
        <div
          className="modal-backdrop lightbox-backdrop"
          role="presentation"
          onClick={() => setZoomOpen(false)}
        >
          <div
            className="lightbox-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="照片分分桌面端主界面高清预览"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="lightbox-close"
              onClick={() => setZoomOpen(false)}
              aria-label="关闭大图预览"
            >
              ×
            </button>
            <img
              src="/desktop-preview.png"
              alt="照片分分桌面端主界面高清大图"
              className="lightbox-img"
            />
          </div>
        </div>
      )}
    </div>
  );
}
