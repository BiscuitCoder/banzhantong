'use client';

import { useEffect, type RefObject } from 'react';

export function useGridNavigation(grid: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      const container = grid.current;
      if (
        !container ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      ) {
        return;
      }

      const focus = document.activeElement;
      if (
        focus?.closest('input, textarea, select, [contenteditable], .picker-menu, dialog') ||
        document.querySelector('.picker-reveal.showing')
      ) {
        return;
      }

      const current = focus?.closest<HTMLElement>('.photo-card');

      // Desktop-friendly quick preview (Space) & rotate (R) on focused photo card.
      if (current && !current.classList.contains('trashed')) {
        if (event.key === ' ') {
          event.preventDefault();
          const expandBtn = current.querySelector<HTMLButtonElement>('.photo-tools button:last-child');
          expandBtn?.click();
          return;
        }
        if (event.key === 'r' || event.key === 'R') {
          event.preventDefault();
          const rotateBtn = current.querySelector<HTMLButtonElement>('.photo-tools button:first-child');
          rotateBtn?.click();
          return;
        }
      }

      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;

      const cards = Array.from(container.querySelectorAll<HTMLElement>('.photo-card:not(.trashed)'));
      if (!cards.length) return;
      event.preventDefault();

      let index = current ? cards.indexOf(current) : -1;
      if (index < 0) {
        index = cards.findIndex((card) => card.getBoundingClientRect().top >= 0);
        if (index < 0) index = cards.length - 1;
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        index += event.key === 'ArrowLeft' ? -1 : 1;
      } else {
        // Follow the rendered rows, including enlarged photos that span two columns.
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const origin = cards[index];
        let next = index + step;
        while (cards[next]?.offsetTop === origin.offsetTop) next += step;
        const row = cards[next]?.offsetTop;
        for (; cards[next] && cards[next].offsetTop === row; next += step) {
          if (
            cards[index] === origin ||
            Math.abs(cards[next].offsetLeft - origin.offsetLeft) <
              Math.abs(cards[index].offsetLeft - origin.offsetLeft)
          ) {
            index = next;
          }
        }
      }
      const card = cards[index];
      if (!card) return;
      card.querySelector<HTMLButtonElement>('.picker-trigger')?.focus({ preventScroll: true });
      card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    document.addEventListener('keydown', navigate);
    return () => document.removeEventListener('keydown', navigate);
  }, [grid]);
}
