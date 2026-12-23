'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { CHANGELOG_LABELS, RELEASE_META } from '@/lib/releases';

interface ChangelogContextValue {
  openChangelog: () => void;
}

const ChangelogContext = createContext<ChangelogContextValue>({
  openChangelog: () => {},
});

export function useChangelog() {
  return useContext(ChangelogContext);
}

export function ChangelogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  const openChangelog = useCallback(() => setOpen(true), []);
  const closeChangelog = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeChangelog();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeChangelog]);

  return (
    <ChangelogContext.Provider value={{ openChangelog }}>
      {children}
      {open && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={closeChangelog}
        >
          <div
            className="modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="changelog-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h2 id="changelog-modal-title">更新日志</h2>
                <p className="modal-subtitle">
                  当前最新版本 v{RELEASE_META.version} · {RELEASE_META.releasedAt}
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={closeChangelog}
                aria-label="关闭更新日志"
              >
                ×
              </button>
            </div>

            <div className="modal-body">
              <div className="changelog-grid">
                {RELEASE_META.changelog.map((entry, idx) => (
                  <article key={entry.version} className="changelog-card modal-log-card">
                    <div className="changelog-head">
                      <div className="changelog-version-wrap">
                        <strong className="changelog-version">v{entry.version}</strong>
                        {idx === 0 && <span className="latest-pill">最新</span>}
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
            </div>

            <div className="modal-foot">
              <a
                href={RELEASE_META.releasesUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-light btn-sm"
              >
                查看 GitHub Releases
              </a>
              <button
                type="button"
                className="btn btn-dark btn-sm"
                onClick={closeChangelog}
              >
                知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </ChangelogContext.Provider>
  );
}

export function ChangelogButton({
  className = '',
  children = '更新日志',
}: {
  className?: string;
  children?: ReactNode;
}) {
  const { openChangelog } = useChangelog();
  return (
    <button type="button" className={className} onClick={openChangelog}>
      {children}
    </button>
  );
}
