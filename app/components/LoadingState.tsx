'use client';

export function LoadingState({
  variant = 'grid',
  count,
  label = '正在加载…',
}: {
  variant?: 'grid' | 'list' | 'page';
  count?: number;
  label?: string;
}) {
  if (variant === 'list') {
    const rows = count ?? 5;
    return (
      <div className="loading-skeleton skeleton-list" role="status" aria-label={label}>
        {Array.from({ length: rows }, (_, i) => (
          <div className="skeleton-row" key={i}>
            <span className="skeleton-block skeleton-line-lg" />
            <span className="skeleton-block skeleton-line-sm" />
            <span className="skeleton-block skeleton-pill" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'page') {
    return (
      <div className="loading-skeleton skeleton-page" role="status" aria-label={label}>
        <div className="skeleton-page-head">
          <span className="skeleton-block skeleton-title" />
          <span className="skeleton-block skeleton-button" />
        </div>
        <div className="skeleton-block skeleton-panel" />
      </div>
    );
  }

  const cards = count ?? 8;
  return (
    <div className="loading-skeleton photo-grid skeleton-grid" role="status" aria-label={label}>
      {Array.from({ length: cards }, (_, i) => (
        <div className="skeleton-card" key={i}>
          <div className="skeleton-block skeleton-thumb" />
          <div className="skeleton-card-body">
            <span className="skeleton-block skeleton-line-md" />
            <span className="skeleton-block skeleton-line-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}
