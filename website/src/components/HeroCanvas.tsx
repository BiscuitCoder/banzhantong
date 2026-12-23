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
    group: '大一班',
    students: [
      { name: '林小雨', count: '3 张' },
      { name: '陈明轩', count: '2 张' },
      { name: '周安琪', count: '2 张' },
    ],
  },
  {
    group: '大二班',
    students: [
      { name: '张悦然', count: '2 张' },
      { name: '刘思远', count: '2 张' },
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
          <span className="window-title">班照通</span>
          <span className="window-spacer" />
        </div>

        <button
          type="button"
          className="screenshot-trigger"
          onClick={() => setZoomOpen(true)}
          aria-label="放大查看班照通桌面端主界面截图"
        >
          <img
            src="/desktop-preview.png"
            alt="班照通桌面端主界面截图：班级活动照片整理与按学生快速标注归档"
            width={1280}
            height={840}
            className="desktop-screenshot-img"
            fetchPriority="high"
          />
        </button>
      </div>

      {/* Floating exported folder directory card with curved arrow */}
      <div className="export-preview-wrap" aria-label="导出后的文件夹目录预览">
        <div className="export-arrow-wrap" aria-hidden="true">
          <span className="export-arrow-badge">一键导出后</span>
          <svg
            className="export-arrow"
            width="64"
            height="42"
            viewBox="0 0 64 42"
            fill="none"
          >
            <path
              d="M4 6 C 22 6, 36 16, 56 34"
              stroke="#111111"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M46 34 L57 35 L54 24"
              stroke="#111111"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="export-float-card">
          <div className="export-float-head">
            <span className="export-folder-root-icon">
              <FolderIcon size={15} />
            </span>
            <strong className="export-root-name">2026 春季运动会_归档</strong>
            <span className="export-auto-pill">自动分好</span>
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
            合照自动复制到对应学生目录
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
            aria-label="班照通桌面端主界面高清预览"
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
              alt="班照通桌面端主界面高清大图"
              className="lightbox-img"
            />
          </div>
        </div>
      )}
    </div>
  );
}
