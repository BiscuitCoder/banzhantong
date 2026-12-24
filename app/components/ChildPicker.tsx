'use client';

import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { searchChildren } from '@/lib/search';
import type { Child } from '@/lib/types';
import { desktop, Icon, textInputProps } from '../shared';

const EMPTY_OPTIONS: Child[] = [];

export function ChildPicker({
  children,
  selected,
  onToggle,
  single = false,
  label = '添加成员',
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
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const listId = useId();

  const activeChildren = useMemo(
    () => (open ? children.filter((c) => c.active) : EMPTY_OPTIONS),
    [children, open],
  );
  const options = useMemo(() => {
    if (!open) return EMPTY_OPTIONS;
    const matched = searchChildren(activeChildren, query);
    if (!query.trim()) matched.reverse();
    if (desktop) {
      matched.sort((a, b) => {
        const left = a.group ?? '';
        const right = b.group ?? '';
        return left === right ? 0 : left < right ? -1 : 1;
      });
    }
    return matched;
  }, [open, activeChildren, query]);

  useLayoutEffect(() => {
    if (!open || !root.current || !panel.current) return;
    const trigger = root.current.querySelector('button')!;
    const menu = panel.current;
    const naturalHeight = menu.offsetHeight || 280;
    let frame = 0;
    let previous: DOMRect | undefined;
    let previousWidth = 0;
    let previousHeight = 0;

    // Grid reflow can move a button without resizing it or firing a scroll event.
    function align() {
      const anchor = trigger.getBoundingClientRect();
      const width = document.documentElement.clientWidth || window.innerWidth;
      const height = document.documentElement.clientHeight || window.innerHeight;
      if (anchor.bottom <= 0 || anchor.top >= height || anchor.right <= 0 || anchor.left >= width) {
        setOpen(false);
        return;
      }
      frame = requestAnimationFrame(align);
      if (previous?.left === anchor.left && previous.top === anchor.top && previous.bottom === anchor.bottom &&
          previousWidth === width && previousHeight === height) return;
      previous = anchor;
      previousWidth = width;
      previousHeight = height;
      const below = height - anchor.bottom - 14;
      const above = anchor.top - 14;
      const up = below < naturalHeight && above > below;
      const left = Math.max(8, Math.min(anchor.left, width - menu.offsetWidth - 8));
      Object.assign(menu.style, {
        left: left + 'px',
        top: up ? 'auto' : anchor.bottom + 6 + 'px',
        bottom: up ? height - anchor.top + 6 + 'px' : 'auto',
        maxHeight: Math.max(0, up ? above : below) + 'px',
      });
    }

    align();
    input.current?.focus({ preventScroll: true });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !panel.current?.contains(target)) setOpen(false);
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
    setOpen(true);
  }

  function choose(id: string) {
    onToggle(id);
    if (query) {
      setQuery('');
      setCursor(0);
      panel.current?.querySelector('.picker-options')?.scrollTo(0, 0);
    }
    if (document.activeElement !== input.current) input.current?.focus({ preventScroll: true });
  }

  const display = single && selected[0] ? children.find((c) => c.id === selected[0])?.name : label;

  return (
    <div className={`child-picker ${open ? 'is-open' : ''}`} ref={root}>
      <button
        className={`picker-trigger ${single && selected.length ? 'chosen' : ''}`}
        onMouseEnter={() => showPicker()}
        onPointerMove={(event) => {
          if (event.pointerType !== 'touch') showPicker();
        }}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          showPicker();
          requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
        }}
      >
        <Icon name={single ? 'people' : 'plus'} size={16} />
        {display}
        <Icon name="down" size={14} />
      </button>
      {open && createPortal(
        <div
          ref={panel}
          className="picker-reveal showing"
        >
          <div className="picker-menu">
            <div className="picker-search">
              <Icon name="search" size={16} />
              <input
                {...textInputProps}
                ref={input}
                role="combobox"
                aria-label="搜索成员姓名"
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
            <div className="picker-options" id={listId} role="listbox" aria-multiselectable={!single} aria-label="成员名单">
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
                    type="button"
                    onMouseDown={(event) => {
                      if (event.button !== 0 || event.ctrlKey) return;
                      // Keep search focused while selecting consecutive members.
                      event.preventDefault();
                      choose(child.id);
                    }}
                    onClick={(event) => {
                      // Keyboard and assistive activation have no preceding mouse press.
                      if (event.detail === 0) choose(child.id);
                    }}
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
        </div>,
        document.body,
      )}
    </div>
  );
}
