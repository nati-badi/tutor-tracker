export interface EthiopianDate {
  year: number;
  month: number; // 1..13
  day: number; // 1..30 (or 1..5 / 1..6 for Pagume)
}

export type DateLanguage = 'am' | 'en';

export const ETHIOPIAN_MONTHS = [
  'መስከረም',
  'ጥቅምት',
  'ኅዳር',
  'ታኅሣሥ',
  'ጥር',
  'የካቲት',
  'መጋቢት',
  'ሚያዝያ',
  'ግንቦት',
  'ሰኔ',
  'ሐምሌ',
  'ነሐሴ',
  'ጳጉሜ',
] as const;

export const ETHIOPIAN_MONTHS_EN = [
  'Meskerem',
  'Tikimt',
  'Hidar',
  'Tahsas',
  'Tir',
  'Yekatit',
  'Megabit',
  'Miazia',
  'Ginbot',
  'Sene',
  'Hamle',
  'Nehase',
  'Pagume',
] as const;

export const ETHIOPIAN_WEEKDAYS = [
  'ሰኞ',
  'ማክሰኞ',
  'ረቡዕ',
  'ሐሙስ',
  'ዓርብ',
  'ቅዳሜ',
  'እሑድ',
] as const;

export const ETHIOPIAN_WEEKDAYS_EN = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export function getEthiopianMonths(lang: DateLanguage = 'am'): readonly string[] {
  return lang === 'en' ? ETHIOPIAN_MONTHS_EN : ETHIOPIAN_MONTHS;
}

const MS_PER_DAY = 86_400_000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function mod(a: number, b: number): number {
  return ((a % b) + b) % b;
}

export function isEthiopianLeapYear(year: number): boolean {
  return mod(year, 4) === 3;
}

export function daysInEthiopianMonth(year: number, month: number): number {
  if (month < 1 || month > 13) {
    throw new RangeError(`Invalid Ethiopian month: ${month}`);
  }
  if (month === 13) {
    return isEthiopianLeapYear(year) ? 6 : 5;
  }
  return 30;
}

export function clampEthiopianDay(year: number, month: number, day: number): number {
  const maxDay = daysInEthiopianMonth(year, month);
  return Math.max(1, Math.min(day, maxDay));
}

export function gregorianToUnixDays(gregorian: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(gregorian);
  if (!match) {
    throw new Error(`Invalid Gregorian date string: ${gregorian}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

export function unixDaysToGregorian(unixDays: number): string {
  const date = new Date(unixDays * MS_PER_DAY);
  const year = date.getUTCFullYear();
  const month = pad2(date.getUTCMonth() + 1);
  const day = pad2(date.getUTCDate());
  return `${year}-${month}-${day}`;
}

export function gregorianToEthiopian(gregorian: string): EthiopianDate {
  const unixDays = gregorianToUnixDays(gregorian);
  const d = unixDays + 716732;
  const r = mod(d, 1461);
  const n = mod(r, 365) + 365 * Math.floor(r / 1460);
  const year = 4 * Math.floor(d / 1461) + Math.floor(r / 365) - Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = mod(n, 30) + 1;
  return { year, month, day };
}

export function ethiopianToGregorian(ethiopian: EthiopianDate): string {
  const { year, month, day } = ethiopian;
  const jdn =
    1723856 +
    365 +
    365 * (year - 1) +
    Math.floor(year / 4) +
    30 * month +
    day -
    31;
  const unixDays = jdn - 2440588;
  return unixDaysToGregorian(unixDays);
}

export function formatEthiopianDate(
  gregorian: string,
  lang: DateLanguage = 'am',
): string {
  const { year, month, day } = gregorianToEthiopian(gregorian);
  const months = getEthiopianMonths(lang);
  const monthName = months[month - 1];
  return `${day} ${monthName} ${year}`;
}

export function formatEthiopianMonthDay(
  gregorian: string,
  lang: DateLanguage = 'am',
): string {
  const { month, day } = gregorianToEthiopian(gregorian);
  const months = getEthiopianMonths(lang);
  const monthName = months[month - 1];
  return `${monthName} ${day}`;
}

export function getEthiopianWeekday(
  gregorian: string,
  lang: DateLanguage = 'am',
): string {
  const unixDays = gregorianToUnixDays(gregorian);
  // 1970-01-01 (unixDays = 0) was Thursday (index 3 in Monday-first array).
  const weekdayIndex = mod(unixDays + 3, 7);
  return lang === 'en'
    ? ETHIOPIAN_WEEKDAYS_EN[weekdayIndex]
    : ETHIOPIAN_WEEKDAYS[weekdayIndex];
}

export function getTodayGregorian(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = pad2(now.getMonth() + 1);
  const day = pad2(now.getDate());
  return `${year}-${month}-${day}`;
}

export function addDays(gregorian: string, days: number): string {
  return unixDaysToGregorian(gregorianToUnixDays(gregorian) + days);
}
