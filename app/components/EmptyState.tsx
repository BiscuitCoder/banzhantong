'use client';

import type { ReactNode } from 'react';
import { Icon } from '../shared';

type IconName = Parameters<typeof Icon>[0]['name'];

export function EmptyState({
  icon = 'grid',
  title,
  description,
  action,
  compact = false,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`blank-state empty-state${compact ? ' is-compact' : ''}`} role="status">
      <span className="empty-state-icon" aria-hidden="true">
        <Icon name={icon} size={compact ? 24 : 30} />
      </span>
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {action && <div className="blank-actions">{action}</div>}
    </div>
  );
}
