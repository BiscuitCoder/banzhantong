import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { invoke } from '@tauri-apps/api/core';

export const desktop = !!process.env.NEXT_PUBLIC_DESKTOP;

export const textInputProps = {
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false,
} as const;

// Share one measuring context across the grid, including when the sidebar is resized.
let fileNameObserver: ResizeObserver | undefined;

function observeFileNames() {
  const context = document.createElement('canvas').getContext('2d')!;
  const widthOf = (text: string) => context.measureText(text).width;
  return new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      const el = target as HTMLSpanElement;
      const name = el.title;
      const style = getComputedStyle(el);
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      let label = name;
      if (widthOf(name) > contentRect.width) {
        const half = (contentRect.width - widthOf('…') - 2) / 2;
        const chars = Array.from(name);
        function fit(fromEnd: boolean) {
          let low = 0;
          let high = chars.length;
          while (low < high) {
            const n = Math.ceil((low + high) / 2);
            const part = fromEnd ? chars.slice(-n) : chars.slice(0, n);
            if (widthOf(part.join('')) <= half) low = n;
            else high = n - 1;
          }
          return (fromEnd ? chars.slice(chars.length - low) : chars.slice(0, low)).join('');
        }
        label = fit(false) + '…' + fit(true);
      }
      if (el.textContent !== label) el.textContent = label;
    }
  });
}

export function FileName({ name, className = '' }: { name: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.textContent = name;
    fileNameObserver ??= observeFileNames();
    fileNameObserver.observe(el);
    return () => fileNameObserver?.unobserve(el);
  }, [name]);
  return <span ref={ref} className={`file-name ${className}`} title={name} aria-label={name} />;
}

export function useDefaultAlbumName(albums: { name: string }[]) {
  const [base] = useState(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}/${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}:${pad(now.getMinutes())}`;
  });
  const names = new Set(albums.map((album) => album.name));
  let candidate = base;
  for (let i = 2; names.has(candidate); i++) candidate = `${base}(${i})`;
  return candidate;
}

export async function api<T>(url: string, body?: unknown, method = 'POST'): Promise<T> {
  if (desktop) {
    try {
      return await invoke<T>('album', { url, method: body === undefined ? 'GET' : method, body: body ?? null });
    } catch (error) { throw new Error(String(error)); }
  }
  const response = await fetch(`/api/${url}`, body === undefined ? { cache: 'no-store' } : {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || '操作失败，请重试。');
  return result;
}

export function Icon({ name, size = 18 }: { name: 'back' | 'panel' | 'down' | 'grid' | 'people' | 'tag' | 'plus' | 'check' | 'search' | 'edit' | 'eraser' | 'trash' | 'expand' | 'folder' | 'reveal' | 'close' | 'mail' | 'rotate' | 'settings'; size?: number }) {
  const paths = {
    back: <path d="M20 12H4m7-7-7 7 7 7"/>,
    down: <path d="m6 9 6 6 6-6"/>,
    panel: <><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 4v16"/></>,
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    people: <><circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5"/></>,
    tag: <><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".75" fill="currentColor"/></>,
    plus: <path d="M12 5v14M5 12h14"/>, check: <path d="m5 12 4 4L19 6"/>,
    search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
    edit: <path d="m15 5 4 4M4 20l4.5-1L21 6.5a2.12 2.12 0 0 0 0-3l-.5-.5a2.12 2.12 0 0 0-3 0L5 15.5 4 20Z"/>,
    eraser: <><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></>,
    trash: <><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></>,
    expand: <><path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/></>,
    folder: <path d="M3 7V4h6l3 3h9v13H3Z"/>,
    reveal: <><path d="M3 7V5a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v4"/><path d="M3 7v11a2 2 0 0 0 2 2h7"/><path d="M16 14h5v5"/><path d="m21 14-6 6"/></>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></>,
    settings: <><circle cx="12" cy="12" r="4"/><path d="M8 3h8l1 3 4 2v8l-4 2-1 3H8l-1-3-4-2V8l4-2z"/></>, rotate: <><path d="M20 7V2m0 5h-5M20 7a9 9 0 1 0 1 8"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

type SelectProps = {
  size?: 'sm' | 'md' | 'lg';
  label: string;
  value: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  onChange: (value: string) => void;
};

export function Select({ size = 'md', label, value, options, disabled, onChange }: SelectProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const selected = options.findIndex(option => option.value === value);
  const [active, setActive] = useState(-1);
  const open = !disabled && active >= 0 && active < options.length;
  const close = () => setActive(-1);

  useLayoutEffect(() => {
    if (!open) return;
    const menu = list.current!;
    const place = () => {
      const rect = trigger.current!.getBoundingClientRect();
      const below = innerHeight - rect.bottom - 14;
      const above = rect.top - 14;
      const up = below < Math.min(260, menu.scrollHeight) && above > below;
      const width = Math.min(innerWidth - 16, Math.max(rect.width, 160));
      Object.assign(menu.style, {
        width: width + 'px',
        left: Math.max(8, Math.min(rect.left, innerWidth - width - 8)) + 'px',
        top: up ? 'auto' : rect.bottom + 6 + 'px',
        bottom: up ? innerHeight - rect.top + 6 + 'px' : 'auto',
        maxHeight: Math.min(260, up ? above : below) + 'px',
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !list.current?.contains(target)) close();
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  useLayoutEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function choose(index: number) {
    close();
    trigger.current?.focus({ preventScroll: true });
    if (selected !== index) onChange(options[index].value);
  }

  return <>
    <button ref={trigger} type="button" role="combobox" className="select-field" data-size={size} aria-label={label}
      aria-expanded={open} aria-controls={open ? id : undefined}
      aria-activedescendant={open ? id + '-' + active : undefined}
      disabled={disabled || !options.length}
      onBlur={close}
      onClick={e => {
        e.currentTarget.focus({ preventScroll: true });
        setActive(open ? -1 : Math.max(selected, 0));
      }}
      onKeyDown={e => {
        if (e.key === 'Escape' && open) close();
        else if (e.key === 'Enter' || e.key === ' ') open ? choose(active) : setActive(Math.max(selected, 0));
        else if (e.key === 'Home') setActive(0);
        else if (e.key === 'End') setActive(options.length - 1);
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const step = e.key === 'ArrowDown' ? 1 : -1;
          setActive(open ? (active + step + options.length) % options.length : Math.max(selected, 0));
        } else return;
        e.preventDefault();
        e.stopPropagation();
      }}>
      <span>{options[selected]?.label ?? label}</span><Icon name="down" size={16}/>
    </button>
    {open && createPortal(
      <div ref={list} id={id} role="listbox" aria-label={label} className="select-menu"
        onMouseDown={e => e.preventDefault()}>
        {options.map((option, i) => (
          <div key={option.value} id={id + '-' + i} role="option" aria-selected={i === selected}
            className={active === i ? 'highlighted' : ''} onPointerMove={e => {
              if (e.pointerType === 'mouse' && active !== i) setActive(i);
            }} onClick={() => choose(i)}>
            <span>{option.label}</span>{selected === i && <Icon name="check" size={16}/>}
          </div>
        ))}
      </div>, document.body)}
  </>;
}
