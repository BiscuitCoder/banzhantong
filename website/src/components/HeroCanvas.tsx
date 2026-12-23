'use client';

import { useEffect, useState } from 'react';

function FolderIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 6.75A2.75 2.75 0 0 1 5.75 4h3.9a2.75 2.75 0 0 1 2.02.88l1.1 1.2c.24.27.58.42.94.42h4.54A2.75 2.75 0 0 1 21 9.25v8A2.75 2.75 0 0 1 18.25 20H5.75A2.75 2.75 0 0 1 3 17.25v-10.5Z" />
    </svg>
  );
}

const EXPORT_TREE = [
  {
    group: '摄影组',
    students: [
      { name: '林*雨', count: '4 张' },
      { name: '陈*轩', count: '3 张' },
      { name: '周*琪', count: '3 张' },
    ],
  },
  {
    group: '策划组',
    students: [
      { name: '张*然', count: '4 张' },
      { name: '刘*远', count: '3 张' },
      { name: '王*宇', count: '3 张' },
    ],
  },
];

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
            alt="照片分分桌面端主界面截图：活动照片整理与按姓名快速标注归档"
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
      <div className="export-preview-wrap" aria-label="导出后的文件夹目录预览">
        <div className="export-float-card">
          <div className="export-float-head">
            <span className="export-folder-root-icon">
              <FolderIcon size={15} />
            </span>
            <strong className="export-root-name">2026 春季运动会_归档</strong>
          </div>

          <div className="export-tree">
            {EXPORT_TREE.map((section) => (
              <div key={section.group} className="export-group">
                <div className="export-group-row">
                  <span className="folder-icon-sm">
                    <FolderIcon size={13} />
                  </span>
                  <span>{section.group}</span>
                </div>
                <ul className="export-student-list">
                  {section.students.map((student) => (
                    <li key={student.name}>
                      <span className="tree-branch" aria-hidden="true" />
                      <span className="folder-icon-xs">
                        <FolderIcon size={12} />
                      </span>
                      <span className="student-folder-name">{student.name}</span>
                      <span className="student-folder-count">{student.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="export-float-foot">
            合照自动复制到对应成员目录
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
