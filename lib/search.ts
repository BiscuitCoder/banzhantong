import { match, pinyin } from 'pinyin-pro';
import type { Child } from './types';

type CachedTerm = { norm: string; full: string; initials: string };

const termCache = new Map<string, CachedTerm>();

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s'’-]/g, '')
    .toLowerCase();

function getCachedTerm(term: string): CachedTerm {
  let cached = termCache.get(term);
  if (!cached) {
    cached = {
      norm: normalize(term),
      full: normalize(pinyin(term, { toneType: 'none', mode: 'surname' })),
      initials: normalize(pinyin(term, { pattern: 'first', toneType: 'none', mode: 'surname' })),
    };
    termCache.set(term, cached);
  }
  return cached;
}

export function sortChildren<T extends Child>(children: T[]): T[] {
  return children
    .map((child) => ({ child, key: getCachedTerm(child.name).full }))
    .sort((a, b) => a.key.localeCompare(b.key, 'en'))
    .map((entry) => entry.child);
}

export function searchChildren(children: Child[], input: string): Child[] {
  const sorted = sortChildren(children);
  const query = normalize(input);
  if (!query) return sorted;
  return sorted
    .map((child, index) => {
      const terms = [child.name, ...child.aliases.split(/[,，;；\n]+/)].filter(Boolean);
      let score = Infinity;
      for (const term of terms) {
        const { norm, full, initials } = getCachedTerm(term);
        if (norm === query || full === query || initials === query) score = Math.min(score, 0);
        else if (norm.startsWith(query) || full.startsWith(query) || initials.startsWith(query))
          score = Math.min(score, 1);
        else if (norm.includes(query) || full.includes(query) || initials.includes(query))
          score = Math.min(score, 2);
        else if (match(term, query, { precision: 'any', continuous: false }) !== null)
          score = Math.min(score, 3);
      }
      return { child, score, index };
    })
    .filter((item) => Number.isFinite(item.score))
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((item) => item.child);
}
