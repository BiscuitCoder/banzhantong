import { match, pinyin } from 'pinyin-pro';
import type { Child } from './types';

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f\s'’-]/g, '').toLowerCase();

export function sortChildren<T extends Child>(children: T[]): T[] {
  return [...children].sort((a, b) => normalize(pinyin(a.name, { toneType: 'none', mode: 'surname' }))
    .localeCompare(normalize(pinyin(b.name, { toneType: 'none', mode: 'surname' })), 'en'));
}

export function searchChildren(children: Child[], input: string): Child[] {
  children = sortChildren(children);
  const query = normalize(input);
  if (!query) return children;
  return children.map((child, index) => {
    const terms = [child.name, ...child.aliases.split(/[,，;；\n]+/)].filter(Boolean);
    let score = Infinity;
    for (const term of terms) {
      const name = normalize(term);
      const full = normalize(pinyin(term, { toneType: 'none', mode: 'surname' }));
      const initials = normalize(pinyin(term, { pattern: 'first', toneType: 'none', mode: 'surname' }));
      if ([name, full, initials].includes(query)) score = Math.min(score, 0);
      else if ([name, full, initials].some(text => text.startsWith(query))) score = Math.min(score, 1);
      else if ([name, full, initials].some(text => text.includes(query))) score = Math.min(score, 2);
      else if (match(term, query, { precision: 'any', continuous: false }) !== null) score = Math.min(score, 3);
    }
    return { child, score, index };
  }).filter(item => Number.isFinite(item.score))
    .sort((a, b) => a.score - b.score || a.index - b.index).map(item => item.child);
}
