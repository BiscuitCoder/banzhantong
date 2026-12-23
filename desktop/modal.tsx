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
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={'feedback-dialog editor' + (wide ? ' wide' : '')}
      aria-labelledby={id}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onDismiss();
      }}
    >
      <header>
        <h2 id={id}>{title}</h2>
        <button type="button" className="icon-button" aria-label="关闭" disabled={busy} onClick={onDismiss}>
          <Icon name="close" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
