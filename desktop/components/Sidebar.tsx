import brandIcon from '../icon.svg';
import { useEffect, useLayoutEffect, useState, type FocusEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Icon } from '../../app/shared';
import type { Album } from '../../lib/types';

type TooltipState = { text: string; meta?: string; top: number; left: number };

export function Sidebar({
  albums,
  albumId,
  collapsed,
  hasUpdate = false,
  canGoBack = false,
  onBack,
  onCollapseChange,
}: {
  albums: Album[];
  albumId: string;
  collapsed: boolean;
  hasUpdate?: boolean;
  canGoBack?: boolean;
  onBack?: () => void;
  onCollapseChange: (collapsed: boolean) => void;
}) {
  const location = useLocation();
  const [width, setWidth] = useState(232);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  useEffect(() => {
    if (!collapsed) setTooltip(null);
  }, [collapsed]);

  function showTip(el: HTMLElement, text: string, meta?: string) {
    if (!collapsed) return;
    const rect = el.getBoundingClientRect();
    setTooltip({ text, meta, top: rect.top + rect.height / 2, left: rect.right + 10 });
  }

  function tipHandlers(text: string, meta?: string) {
    return {
      onPointerEnter: (event: PointerEvent<HTMLElement>) => showTip(event.currentTarget, text, meta),
      onPointerLeave: () => setTooltip(null),
      onFocus: (event: FocusEvent<HTMLElement>) => showTip(event.currentTarget, text, meta),
      onBlur: () => setTooltip(null),
    };
  }

  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--edge', width + 'px');
    return () => { document.documentElement.style.removeProperty('--edge'); };
  }, [width]);

  function resize(x: number) {
    // Separate thresholds keep the rail from flickering near the snap point.
    if (x < (collapsed ? 144 : 120)) {
      if (!collapsed) onCollapseChange(true);
      return;
    }
    if (collapsed) onCollapseChange(false);
    setWidth(Math.min(400, Math.max(192, Math.round(x))));
  }

  const navClass = ({ isActive }: { isActive: boolean }) => 'nav-button ' + (isActive ? 'current' : '');

  return (
    <aside className="sidebar" aria-label="主导航">
      <div className="sidebar-head">
        <Link className="brand" to="/">
          <img className="brand-symbol" src={brandIcon} width="28" height="28" alt="" />
          <span>照片分分</span>
        </Link>
        {canGoBack && !collapsed && (
          <button
            type="button"
            className="icon-button back"
            aria-label="返回"
            title="返回（⌘[）"
            onClick={onBack}
          >
            <Icon name="back" size={16} />
          </button>
        )}
      </div>

      <div className="sidebar-primary-nav">
        <NavLink
          className={navClass}
          aria-label="标签管理"
          title={collapsed ? undefined : '标签管理'}
          to="/classes"
          {...tipHandlers('标签管理')}
        >
          <Icon name="tag" />
          {!collapsed && <span>标签管理</span>}
        </NavLink>
        <NavLink
          className={navClass}
          aria-label="导出记录"
          title={collapsed ? undefined : '导出记录'}
          to="/exports"
          {...tipHandlers('导出记录')}
        >
          <Icon name="folder" />
          {!collapsed && <span>导出记录</span>}
        </NavLink>
        <NavLink
          className={navClass}
          aria-label="常用工具"
          title={collapsed ? undefined : '常用工具'}
          to="/tools"
          {...tipHandlers('常用工具')}
        >
          <Icon name="grid" />
          {!collapsed && <span>常用工具</span>}
        </NavLink>
      </div>

      <div className="sidebar-section album-label">
        {!collapsed && <span>我的相册</span>}
        <Link
          className="icon-button sidebar-new-album"
          aria-label="新建相册"
          title={collapsed ? undefined : '新建相册'}
          state={{ background: location }}
          to="/import"
          {...tipHandlers('新建相册')}
        >
          <Icon name="plus" size={14} />
          {!collapsed && <span>新建</span>}
        </Link>
      </div>

      <div className="album-nav" onScroll={() => setTooltip(null)}>
        {albums.map((a) => (
          <Link
            key={a.id}
            title={collapsed ? undefined : a.name}
            aria-label={a.name}
            className={'album-link ' + (a.id === albumId && location.pathname === '/' ? 'active' : '')}
            to={'/?album=' + a.id}
            {...tipHandlers(a.name, String(a.count))}
          >
            <Icon name="folder" size={16} />
            <span className="album-link-name">{a.name}</span>
            <small className="album-link-count">{a.count}</small>
          </Link>
        ))}
      </div>

      <div className="sidebar-bottom">
        <button
          className="nav-button collapse-control"
          title={collapsed ? undefined : '收起侧栏（⌘\\）'}
          aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
          aria-expanded={!collapsed}
          onClick={() => onCollapseChange(!collapsed)}
          {...tipHandlers('展开侧栏（⌘\\）')}
        >
          <Icon name="panel" />
          {!collapsed && <span>收起侧栏</span>}
        </button>
        <NavLink
          className={`${navClass({ isActive: location.pathname === '/settings' })} nav-settings`}
          aria-label="系统设置"
          title={collapsed ? undefined : hasUpdate ? '系统设置（有新版本可用）' : '系统设置'}
          to="/settings"
          {...tipHandlers(hasUpdate ? '系统设置（有新版本）' : '系统设置')}
        >
          <Icon name="settings" />
          {!collapsed && <span>系统设置</span>}
          {hasUpdate && <i className="update-dot" aria-label="有新版本可用" />}
        </NavLink>
      </div>
      <div
        className="sidebar-resizer"
        role="separator"
        aria-label="调整侧栏宽度"
        aria-orientation="vertical"
        aria-valuemin={64}
        aria-valuemax={400}
        aria-valuenow={collapsed ? 64 : width}
        tabIndex={0}
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          event.currentTarget.parentElement!.classList.add('resizing');
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) resize(event.clientX);
        }}
        onLostPointerCapture={(event) => event.currentTarget.parentElement!.classList.remove('resizing')}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') resize(width <= 192 || collapsed ? 64 : width - 16);
          else if (event.key === 'ArrowRight') resize(collapsed ? width : width + 16);
          else if (event.key === 'Enter') onCollapseChange(!collapsed);
          else return;
          event.preventDefault();
          event.stopPropagation();
        }}
      />
      {tooltip &&
        createPortal(
          <div
            className="sidebar-tooltip"
            role="tooltip"
            style={{ top: tooltip.top, left: tooltip.left }}
          >
            <span>{tooltip.text}</span>
            {tooltip.meta !== undefined && (
              <span className="sidebar-tooltip-meta">{tooltip.meta}</span>
            )}
          </div>,
          document.body,
        )}
    </aside>
  );
}
