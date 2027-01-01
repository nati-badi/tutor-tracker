import type { Language } from '../db/types';
import { getEthiopianMonths, gregorianToEthiopian } from './dates';

export interface SectionHeader {
  key: string;
  label: string;
}

/**
 * Extracts a single displayable initial character for letter separation
 * (supports Amharic Fidel, Latin A-Z, and '#' for digits/symbols).
 */
export function getWordSectionHeader(text: string): SectionHeader {
  const trimmed = text.trim();
  if (!trimmed) return { key: '#', label: '#' };
  const first = Array.from(trimmed)[0] ?? '#';
  if (/^[0-9]/.test(first)) return { key: '#', label: '#' };
  if (/^[a-zA-Z]/.test(first)) {
    const upper = first.toUpperCase();
    return { key: upper, label: upper };
  }
  if (/[\p{L}]/u.test(first)) return { key: first, label: first };
  return { key: '#', label: '#' };
}

/**
 * Builds an Ethiopian month + year section header for date separation
 * (e.g. "የካቲት 2018" or "Yekatit 2018").
 */
export function getDateSectionHeader(
  dateStr: string,
  lang: Language,
): SectionHeader {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { key: dateStr, label: dateStr };
  }
  const eth = gregorianToEthiopian(dateStr);
  const months = getEthiopianMonths(lang);
  const monthName = months[eth.month - 1] ?? String(eth.month);
  return {
    key: `${eth.year}-${String(eth.month).padStart(2, '0')}`,
    label: `${monthName} ${eth.year}`,
  };
}
