'use client';

import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { searchChildren } from '@/lib/search';
import type { Child } from '@/lib/types';
import { desktop, Icon } from '../shared';

const EMPTY_OPTIONS: Child[] = [];

export function ChildPicker({
  children,
  selected,
  onToggle,
  single = false,
  label = '添加孩子',
  disabled = false,
}: {
  children: Child[];
  selected: string[];
  onToggle: (id: string) => void;
  single?: boolean;
  label?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const listId = useId();

  const activeChildren = useMemo(
    () => (mounted ? children.filter((c) => c.active) : EMPTY_OPTIONS),
    [children, mounted],
  );
  const options = useMemo(() => {
    if (!mounted) return EMPTY_OPTIONS;
    const matched = searchChildren(activeChildren, query);
    if (desktop) {
      matched.sort((a, b) => {
        const left = a.group ?? '';
        const right = b.group ?? '';
        return left === right ? 0 : left < right ? -1 : 1;
      });
    }
    return matched;
  }, [mounted, activeChildren, query]);

  useLayoutEffect(() => {
    if (!open || !root.current || !panel.current) return;
    const trigger = root.current;
    const menu = panel.current;
    const card = trigger.closest('.photo-card');
    // Keep the search field still when filtering shortens the list.
    const height = menu.offsetHeight;
    let frame = 0;

    function align() {
      frame = 0;
      const anchor = trigger.getBoundingClientRect();
      const right = document.documentElement.clientWidth - 8;
      const bottom = window.innerHeight - 8;
      if (anchor.bottom <= 0 || anchor.top >= window.innerHeight) {
        setOpen(false);
        return;
      }
      const width = menu.offsetWidth;
      let left = Math.min(anchor.left, right - width);
      let top = anchor.bottom + 6;
      if (top + height > bottom) {
        const bounds = card?.getBoundingClientRect() ?? anchor;
        if (bounds.right + 8 + width <= right) left = bounds.right + 8;
        else if (bounds.left - width - 8 >= 8) left = bounds.left - width - 8;
        else top = anchor.top - height - 6;
        top = Math.min(top, bottom - height);
      }
      const x = Math.max(8, left) + 'px';
      const y = Math.max(8, top) + 'px';
      if (menu.style.left !== x) menu.style.left = x;
      if (menu.style.top !== y) menu.style.top = y;
    }

    function scheduleAlign() {
      if (!frame) frame = requestAnimationFrame(align);
    }

    align();
    input.current?.focus({ preventScroll: true });

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleAlign) : null;
    observer?.observe(trigger);
    window.addEventListener('scroll', scheduleAlign, { passive: true, capture: true });
    window.addEventListener('resize', scheduleAlign, { passive: true });

    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('scroll', scheduleAlign, { capture: true });
      window.removeEventListener('resize', scheduleAlign);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const switchPicker = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== listId) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    window.addEventListener('class-album:picker-open', switchPicker);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('class-album:picker-open', switchPicker);
    };
  }, [open, listId]);

  function showPicker() {
    if (disabled || open) return;
    window.dispatchEvent(new CustomEvent('class-album:picker-open', { detail: listId }));
    setQuery('');
    setCursor(0);
    setMounted(true);
    setOpen(true);
  }

  function choose(id: string) {
    onToggle(id);
    if (query) {
      setQuery('');
      setCursor(0);
      panel.current?.querySelector('.picker-options')?.scrollTo(0, 0);
    }
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }

  const display = single && selected[0] ? children.find((c) => c.id === selected[0])?.name : label;

  return (
    <div
      className="child-picker"
      ref={root}
      onPointerMove={(event) => {
        if (event.pointerType !== 'touch') showPicker();
      }}
    >
      <button
        className={`picker-trigger ${single && selected.length ? 'chosen' : ''}`}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          showPicker();
          requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
        }}
      >
        <Icon name={single ? 'people' : 'plus'} size={16} />
        {display}
        <span className="chevron">⌄</span>
      </button>
      {mounted && (
        <div
          ref={panel}
          className={`picker-reveal ${open ? 'showing' : 'hiding'}`}
          inert={!open}
          aria-hidden={!open}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && !open) setMounted(false);
          }}
        >
          <div className="picker-menu">
            <div className="picker-search">
              <Icon name="search" size={16} />
              <input
                ref={input}
                role="combobox"
                aria-label="搜索孩子姓名"
                aria-autocomplete="list"
                aria-expanded={open}
                aria-controls={listId}
                aria-activedescendant={options[cursor] ? `${listId}-${cursor}` : undefined}
                placeholder="姓名 / 全拼 / 首字母"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCursor(0);
                }}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing) return;
                  if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
                    event.preventDefault();
                    const step = { ArrowDown: 3, ArrowUp: -3, ArrowLeft: -1, ArrowRight: 1 }[event.key]!;
                    const next = Math.max(0, Math.min(cursor + step, options.length - 1));
                    setCursor(next);
                    document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' });
                  }
                  if (event.key === 'Enter' && !event.repeat && options[cursor]) {
                    event.preventDefault();
                    choose(options[cursor].id);
                  }
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    setOpen(false);
                    root.current?.querySelector('button')?.focus({ preventScroll: true });
                  }
                }}
              />
            </div>
            <div className="picker-options" id={listId} role="listbox" aria-multiselectable={!single} aria-label="孩子名单">
              {options.map((child, i) => (
                <Fragment key={child.id}>
                  {child.group && child.group !== options[i - 1]?.group && (
                    <strong className="group-title">{child.group}</strong>
                  )}
                  <button
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={selected.includes(child.id)}
                    className={`picker-option ${i === cursor ? 'cursor' : ''}`}
                    onPointerMove={() => setCursor(i)}
                    title={child.name}
                    onClick={() => choose(child.id)}
                  >
                    <span className="option-name">{child.name}</span>
                    <span className={`check-box ${selected.includes(child.id) ? 'checked' : ''}`}>
                      {selected.includes(child.id) && <Icon name="check" size={12} />}
                    </span>
                  </button>
                </Fragment>
              ))}
              {!options.length && <p className="picker-empty">没有匹配姓名，试试拼音或首字母。</p>}
            </div>
            <div className="picker-hint">方向键选择 · Enter 确认 · Esc 收起</div>
          </div>
        </div>
      )}
    </div>
  );
}
