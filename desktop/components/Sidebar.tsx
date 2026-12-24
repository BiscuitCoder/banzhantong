import brandIcon from '../icon.svg';
import { useLayoutEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Icon } from '../../app/shared';
import type { Album } from '../../lib/types';

export function Sidebar({
  albums,
  albumId,
  collapsed,
  hasUpdate = false,
  onCollapseChange,
}: {
  albums: Album[];
  albumId: string;
  collapsed: boolean;
  hasUpdate?: boolean;
  onCollapseChange: (collapsed: boolean) => void;
}) {
  const location = useLocation();
  const [width, setWidth] = useState(232);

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
      <Link className="brand" to="/">
        <img className="brand-symbol" src={brandIcon} width="28" height="28" alt="" />
        <span>照片分分</span>
      </Link>

      <div className="sidebar-primary-nav">
        <NavLink className={navClass} aria-label="人员管理" title="人员管理" to="/classes">
          <Icon name="people" />
          {!collapsed && <span>人员管理</span>}
        </NavLink>
        <NavLink className={navClass} aria-label="导出记录" title="导出记录" to="/exports">
          <Icon name="folder" />
          {!collapsed && <span>导出记录</span>}
        </NavLink>
        <NavLink className={navClass} aria-label="常用工具" title="常用工具" to="/tools">
          <Icon name="grid" />
          {!collapsed && <span>常用工具</span>}
        </NavLink>
      </div>

      <div className="sidebar-section album-label">
        {!collapsed && <span>我的相册</span>}
        <Link
          className="icon-button sidebar-new-album"
          aria-label="新建相册"
          title="新建相册"
          state={{ background: location }}
          to="/import"
        >
          <Icon name="plus" size={14} />
          {!collapsed && <span>新建</span>}
        </Link>
      </div>

      <div className="album-nav">
        {albums.map((a) => (
          <Link
            key={a.id}
            title={a.name}
            aria-label={a.name}
            className={'album-link ' + (a.id === albumId && location.pathname === '/' ? 'active' : '')}
            to={'/?album=' + a.id}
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
          title={collapsed ? '展开侧栏（⌘\\）' : '收起侧栏（⌘\\）'}
          aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
          aria-expanded={!collapsed}
          onClick={() => onCollapseChange(!collapsed)}
        >
          <Icon name="panel" />
          {!collapsed && <span>收起侧栏</span>}
        </button>
        <NavLink className={`${navClass({ isActive: location.pathname === '/settings' })} nav-settings`} aria-label="系统设置" title={hasUpdate ? '系统设置（有新版本可用）' : '系统设置'} to="/settings">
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
    </aside>
  );
}
