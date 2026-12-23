import type { CSSProperties, KeyboardEvent } from 'react';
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
  const duration = Math.max(16, Math.min(42, Math.round(item.content.length * 0.42)));

  const handleJump = () => {
    const target = item.link?.trim();
    if (!target) return;
    if (target.startsWith('/')) {
      navigate(target);
    } else {
      void openExternalUrl(target);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!hasLink) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleJump();
    }
  };

  const trackStyle = { '--marquee-duration': `${duration}s` } as CSSProperties;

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

      <div
        className={`announcement-marquee${hasLink ? ' is-clickable' : ''}`}
        role={hasLink ? 'button' : undefined}
        tabIndex={hasLink ? 0 : undefined}
        title={hasLink ? '点击查看详情（悬停暂停滚动）' : '悬停暂停滚动'}
        onClick={hasLink ? handleJump : undefined}
        onKeyDown={hasLink ? handleKeyDown : undefined}
      >
        <div className="announcement-track" style={trackStyle}>
          <span className="announcement-text">{item.content}</span>
          <span className="announcement-text" aria-hidden="true">
            {item.content}
          </span>
        </div>
      </div>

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
