import { useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Icon, Select } from '../../app/shared';
import type { Album } from '../../lib/types';

export function Sidebar({
  albums,
  albumId,
  collapsed,
  onToggleCollapse,
}: {
  albums: Album[];
  albumId: string;
  collapsed: boolean;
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
      { value: '', label: '全部班级' },
      ...Array.from(groups, ([value, label]) => ({ value, label })),
    ],
    [groups],
  );

  const navClass = ({ isActive }: { isActive: boolean }) => 'nav-button ' + (isActive ? 'current' : '');

  return (
    <aside className="sidebar" aria-label="主导航">
      <Link className="brand" to="/">
        <span className="brand-symbol" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </span>
        <span>班照通</span>
      </Link>

      <div className="sidebar-primary-nav">
        <NavLink className={navClass} aria-label="班级管理" title="班级管理" to="/classes">
          <Icon name="people" />
          {!collapsed && <span>班级管理</span>}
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
          className="icon-button"
          aria-label="新建相册"
          title="新建相册"
          state={{ background: location }}
          to="/import"
        >
          <Icon name="plus" size={16} />
        </Link>
      </div>

      {!collapsed && !!albums.length && (
        <div className="sidebar-filter">
          <Select
            label="筛选班级"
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
            <small>{a.count}</small>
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
        <NavLink className={navClass} aria-label="系统设置" title="系统设置" to="/settings">
          <Icon name="settings" />
          {!collapsed && <span>系统设置</span>}
        </NavLink>
      </div>
    </aside>
  );
}
