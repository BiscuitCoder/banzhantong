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
      { value: '', label: '全部班级' },
      ...Array.from(groups, ([value, label]) => ({ value, label })),
    ],
    [groups],
  );

  const navClass = ({ isActive }: { isActive: boolean }) => 'nav-button ' + (isActive ? 'current' : '');

  return (
    <aside className="sidebar" aria-label="主导航">
      <Link className="brand" to="/">
        <svg className="brand-symbol" viewBox="88 88 848 848" width="28" height="28" aria-hidden="true">
          <defs>
            <linearGradient id="bzt-mark-bg" gradientUnits="userSpaceOnUse" x1="88" y1="88" x2="936" y2="936">
              <stop offset="0%" stopColor="#169186" />
              <stop offset="52%" stopColor="#0d6f67" />
              <stop offset="100%" stopColor="#073c38" />
            </linearGradient>
            <radialGradient id="bzt-mark-sheen" gradientUnits="userSpaceOnUse" cx="260" cy="210" r="580">
              <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="bzt-mark-depth" gradientUnits="userSpaceOnUse" cx="840" cy="860" r="540">
              <stop offset="0%" stopColor="#032624" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#032624" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="bzt-mark-bevel" gradientUnits="userSpaceOnUse" x1="512" y1="88" x2="512" y2="936">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.36" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="bzt-mark-stack-l" gradientUnits="userSpaceOnUse" x1="236" y1="256" x2="726" y2="750">
              <stop offset="0%" stopColor="#ccfbf1" stopOpacity="0.44" />
              <stop offset="100%" stopColor="#5eead4" stopOpacity="0.16" />
            </linearGradient>
            <linearGradient id="bzt-mark-stack-r" gradientUnits="userSpaceOnUse" x1="298" y1="264" x2="774" y2="750">
              <stop offset="0%" stopColor="#99f6e4" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#2dd4bf" stopOpacity="0.08" />
            </linearGradient>
            <linearGradient id="bzt-mark-card" gradientUnits="userSpaceOnUse" x1="512" y1="246" x2="512" y2="778">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="68%" stopColor="#f5fbfa" />
              <stop offset="100%" stopColor="#e7f3f1" />
            </linearGradient>
            <linearGradient id="bzt-mark-card-rim" gradientUnits="userSpaceOnUse" x1="512" y1="246" x2="512" y2="778">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#cce3df" stopOpacity="0.4" />
            </linearGradient>
            <linearGradient id="bzt-mark-frame" gradientUnits="userSpaceOnUse" x1="294" y1="288" x2="730" y2="652">
              <stop offset="0%" stopColor="#0b5e57" />
              <stop offset="55%" stopColor="#0f7e75" />
              <stop offset="100%" stopColor="#17b0a1" />
            </linearGradient>
            <radialGradient id="bzt-mark-glow" gradientUnits="userSpaceOnUse" cx="610" cy="355" r="320">
              <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#fef3c7" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="bzt-mark-person-b" gradientUnits="userSpaceOnUse" x1="520" y1="400" x2="660" y2="658">
              <stop offset="0%" stopColor="#dffcf6" />
              <stop offset="100%" stopColor="#8ae8d8" />
            </linearGradient>
            <linearGradient id="bzt-mark-person-f" gradientUnits="userSpaceOnUse" x1="360" y1="360" x2="540" y2="658">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#dcf4f0" />
            </linearGradient>
            <linearGradient id="bzt-mark-dot" gradientUnits="userSpaceOnUse" x1="320" y1="702" x2="344" y2="728">
              <stop offset="0%" stopColor="#fcd34d" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
            <clipPath id="bzt-mark-squircle-clip">
              <rect x="88" y="88" width="848" height="848" rx="196" />
            </clipPath>
            <clipPath id="bzt-mark-frame-clip">
              <rect x="294" y="288" width="436" height="364" rx="38" />
            </clipPath>
          </defs>
          <g clipPath="url(#bzt-mark-squircle-clip)">
            <rect x="88" y="88" width="848" height="848" rx="196" fill="url(#bzt-mark-bg)" />
            <rect x="88" y="88" width="848" height="848" fill="url(#bzt-mark-sheen)" />
            <rect x="88" y="88" width="848" height="848" fill="url(#bzt-mark-depth)" />
          </g>
          <rect x="91" y="91" width="842" height="842" rx="193" fill="none" stroke="url(#bzt-mark-bevel)" strokeWidth="6" />
          <rect x="298" y="264" width="476" height="486" rx="56" fill="url(#bzt-mark-stack-r)" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="3" transform="rotate(7 536 507)" />
          <rect x="236" y="256" width="490" height="494" rx="58" fill="url(#bzt-mark-stack-l)" stroke="#ffffff" strokeOpacity="0.26" strokeWidth="3" transform="rotate(-9 481 503)" />
          <rect x="242" y="268" width="540" height="532" rx="68" fill="#042c29" fillOpacity="0.08" />
          <rect x="248" y="262" width="528" height="532" rx="66" fill="#042c29" fillOpacity="0.14" />
          <rect x="252" y="256" width="520" height="532" rx="64" fill="#042c29" fillOpacity="0.24" />
          <rect x="252" y="246" width="520" height="532" rx="64" fill="url(#bzt-mark-card)" />
          <rect x="253.5" y="247.5" width="517" height="529" rx="62.5" fill="none" stroke="url(#bzt-mark-card-rim)" strokeWidth="3" />
          <g clipPath="url(#bzt-mark-frame-clip)">
            <rect x="294" y="288" width="436" height="364" fill="url(#bzt-mark-frame)" />
            <rect x="294" y="288" width="436" height="364" fill="url(#bzt-mark-glow)" />
            <circle cx="592" cy="448" r="48" fill="url(#bzt-mark-person-b)" />
            <path d="M492 658C492 572 534 516 592 516C650 516 692 572 692 658Z" fill="url(#bzt-mark-person-b)" />
            <g fill="#073f3a" fillOpacity="0.18" transform="translate(14 8)">
              <circle cx="446" cy="424" r="64" />
              <path d="M326 658C326 558 376 504 446 504C516 504 566 558 566 658Z" />
            </g>
            <circle cx="446" cy="424" r="64" fill="url(#bzt-mark-person-f)" />
            <path d="M326 658C326 558 376 504 446 504C516 504 566 558 566 658Z" fill="url(#bzt-mark-person-f)" />
            <rect x="296.5" y="290.5" width="431" height="359" rx="35.5" fill="none" stroke="#063e39" strokeOpacity="0.18" strokeWidth="5" />
          </g>
          <circle cx="332" cy="715" r="14" fill="url(#bzt-mark-dot)" />
          <rect x="364" y="703" width="176" height="24" rx="12" fill="#0f766e" fillOpacity="0.24" />
          <rect x="556" y="703" width="88" height="24" rx="12" fill="#14b8a6" fillOpacity="0.30" />
        </svg>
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
        <NavLink className={`${navClass({ isActive: location.pathname === '/settings' })} nav-settings`} aria-label="系统设置" title={hasUpdate ? '系统设置（有新版本可用）' : '系统设置'} to="/settings">
          <Icon name="settings" />
          {!collapsed && <span>系统设置</span>}
          {hasUpdate && <i className="update-dot" aria-label="有新版本可用" />}
        </NavLink>
      </div>
    </aside>
  );
}
