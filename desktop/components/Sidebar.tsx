import brandIcon from '../icon.svg';
import { useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Icon, Select } from '../../app/shared';
import type { Album } from '../../lib/types';

export function Sidebar({
  albums,
  albumId,
  collapsed,
  hasUpdate = false,
  onToggleCollapse,
}: {
  albums: Album[];
  albumId: string;
  collapsed: boolean;
  hasUpdate?: boolean;
  onToggleCollapse: () => void;
}) {
  const [group, setGroup] = useState('');
  const location = useLocation();

  const groups = useMemo(
    () => new Map(albums.flatMap((a) => a.groups?.map((g) => [g.id, g.name] as const) ?? [])),
    [albums],
  );

  const visible = useMemo(
    () =>
      groups.has(group) && !collapsed
        ? albums.filter((a) => a.groups?.some((g) => g.id === group))
        : albums,
    [albums, groups, group, collapsed],
  );

  const filterOptions = useMemo(
    () => [
      { value: '', label: '全部分组' },
      ...Array.from(groups, ([value, label]) => ({ value, label })),
    ],
    [groups],
  );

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

      {!collapsed && !!albums.length && (
        <div className="sidebar-filter">
          <Select
            label="筛选分组"
            value={groups.has(group) ? group : ''}
            options={filterOptions}
            onChange={setGroup}
          />
        </div>
      )}

      <div className="album-nav">
        {visible.map((a) => (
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
          onClick={onToggleCollapse}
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
    </aside>
  );
}
