'use client';

import { useEffect, useId, useRef, useState } from 'react';

type Feedback = { title: string; message: React.ReactNode; danger?: boolean };
type Confirmation = Feedback & { action: string };

export function FeedbackDialog({ title, message, danger, action, onClose }: Feedback & {
  action?: string; onClose: (accepted: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.showModal();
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
    };
  }, []);

  return <dialog ref={ref} className={`feedback-dialog${danger ? ' danger' : ''}`} role="alertdialog"
    aria-labelledby={id} aria-describedby={id + '-message'}
    onKeyDown={event => event.stopPropagation()}
    onClose={event => onClose(event.currentTarget.returnValue === 'accept')}>
    <h2 id={id}>{title}</h2>
    <p id={id + '-message'}>{message}</p>
    <div className="feedback-actions">
      {action && <button type="button" onClick={() => ref.current?.close()}>取消</button>}
      <button type="button" className="primary-button" onClick={() => ref.current?.close('accept')}>{action || '知道了'}</button>
    </div>
  </dialog>;
}

export function useConfirmation() {
  const [request, setRequest] = useState<(Confirmation & { resolve: (accepted: boolean) => void }) | null>(null);
  function ask(options: Confirmation) {
    return new Promise<boolean>(resolve => setRequest({ ...options, resolve }));
  }
  const confirmation = request && <FeedbackDialog {...request} onClose={accepted => {
    setRequest(null);
    request.resolve(accepted);
  }}/>;
  return { ask, confirmation };
}
