import { useId, useRef, useEffect, type ReactNode } from 'react';
import { Icon } from '../app/shared';

export function Modal({
  title,
  children,
  onDismiss,
  busy,
  wide,
}: {
  title: string;
  children: ReactNode;
  onDismiss: () => void;
  busy?: boolean;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLElement>('input:not([type=checkbox]),textarea')?.focus();
    let frame2 = 0;
    const frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        el.setAttribute('data-entered', '');
      });
    });
    return () => {
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
      el.removeAttribute('data-entered');
      el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={'feedback-dialog editor' + (wide ? ' wide' : '')}
      aria-labelledby={id}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDownCapture={(event) => {
        // Dismiss before text input loses focus, even if the WebView consumes the later click.
        if (busy || event.pointerType !== 'mouse' || event.button !== 0 || event.ctrlKey) return;
        if (!(event.target as Element).closest('button[data-dismiss]:enabled')) return;
        if (!event.currentTarget.querySelector('input:focus, textarea:focus')) return;
        event.preventDefault();
        event.currentTarget.close();
        onDismiss();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onDismiss();
      }}
    >
      <header>
        <h2 id={id}>{title}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="关闭"
          disabled={busy}
          data-dismiss
          onClick={onDismiss}
        >
          <Icon name="close" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
