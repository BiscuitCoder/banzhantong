import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Modal } from '../modal';
import { useNavigate } from 'react-router-dom';
import type { AnnouncementItem } from '../announcement';
import { openExternalUrl } from '../updater';

export function AnnouncementBar({
  item,
  onDismiss,
}: {
  item: AnnouncementItem;
  onDismiss: () => void;
}) {
  const navigate = useNavigate();
  const hasLink = Boolean(item.link && item.link.trim());
  const tone = item.tone ?? 'update';

  const handleJump = () => {
    const target = item.link?.trim();
    if (!target) return;
    if (target.startsWith('/')) {
      navigate(target);
    } else {
      void openExternalUrl(target);
    }
  };

  const viewport = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(0);
  const [reading, setReading] = useState(false);

  useLayoutEffect(() => {
    const box = viewport.current!;
    const clip = box.firstElementChild!;
    const text = clip.querySelector('span')!;
    // Compare against the full row so the full-text button can disappear on resize.
    const measure = () => {
      const width = text.offsetWidth;
      setOverflow(width > box.clientWidth ? width - clip.clientWidth : 0);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(clip);
    observer.observe(text);
    measure();
    return () => observer.disconnect();
  }, [item.content]);

  return (
    <aside
      className={`announcement-bar is-${tone}`}
      role="region"
      aria-label="通知公告"
    >
      <span className="announcement-badge">
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m3 11 18-5v12L3 14v-3z" />
          <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
        </svg>
        <span>{item.badge || '公告'}</span>
      </span>

      <div className="announcement-text" ref={viewport}>
        <div className="announcement-clip">
          <span className={overflow ? 'scrolling' : undefined} style={overflow ? {
            '--notice-distance': `-${overflow}px`,
            '--notice-duration': `${Math.max(6, overflow / 32)}s`,
          } as CSSProperties : undefined}>{item.content}</span>
        </div>
        {overflow > 0 && (
          <button type="button" className="announcement-link" onClick={() => setReading(true)}>
            全文
          </button>
        )}
      </div>
      {reading && (
        <Modal title={item.title || '公告全文'} onDismiss={() => setReading(false)}>
          <p className="announcement-history-content">{item.content}</p>
          {hasLink && (
            <div className="feedback-actions">
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  setReading(false);
                  handleJump();
                }}
              >
                {item.linkText || '查看详情'}
              </button>
            </div>
          )}
        </Modal>
      )}

      <div className="announcement-actions">
        {hasLink && (
          <button
            type="button"
            className="announcement-link"
            onClick={handleJump}
          >
            <span>{item.linkText || '查看详情'}</span>
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M7 17 17 7" />
              <path d="M8 7h9v9" />
            </svg>
          </button>
        )}
        {item.dismissible !== false && (
          <button
            type="button"
            className="announcement-close"
            aria-label="关闭公告"
            title="关闭公告"
            onClick={onDismiss}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        )}
      </div>
    </aside>
  );
}
