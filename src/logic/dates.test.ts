import { describe, expect, it } from 'vitest';
import {
  addDays,
  clampEthiopianDay,
  daysInEthiopianMonth,
  ethiopianToGregorian,
  formatEthiopianDate,
  getEthiopianWeekday,
  getTodayGregorian,
  gregorianToEthiopian,
  isEthiopianLeapYear,
} from './dates';

describe('Ethiopian date conversion', () => {
  const cases = [
    {
      gregorian: '2026-09-11',
      ethiopian: { year: 2019, month: 1, day: 1 },
      formatted: '1 መስከረም 2019',
    },
    {
      gregorian: '2026-11-26',
      ethiopian: { year: 2019, month: 3, day: 17 },
      formatted: '17 ኅዳር 2019',
      weekday: 'ሐሙስ',
    },
    {
      gregorian: '2026-12-13',
      ethiopian: { year: 2019, month: 4, day: 4 },
      formatted: '4 ታኅሣሥ 2019',
      weekday: 'እሑድ',
    },
    {
      gregorian: '2026-12-15',
      ethiopian: { year: 2019, month: 4, day: 6 },
      formatted: '6 ታኅሣሥ 2019',
    },
    {
      gregorian: '2027-09-11',
      ethiopian: { year: 2019, month: 13, day: 6 },
      formatted: '6 ጳጉሜ 2019',
    },
    {
      gregorian: '2027-09-12',
      ethiopian: { year: 2020, month: 1, day: 1 },
      formatted: '1 መስከረም 2020',
    },
  ];

  for (const testCase of cases) {
    it(`converts ${testCase.gregorian} <-> ${testCase.formatted}`, () => {
      expect(gregorianToEthiopian(testCase.gregorian)).toEqual(testCase.ethiopian);
      expect(formatEthiopianDate(testCase.gregorian)).toBe(testCase.formatted);
      expect(ethiopianToGregorian(testCase.ethiopian)).toBe(testCase.gregorian);
      if (testCase.weekday) {
        expect(getEthiopianWeekday(testCase.gregorian)).toBe(testCase.weekday);
      }
    });
  }

  it('handles Ethiopian leap years and Pagume day clamping', () => {
    expect(isEthiopianLeapYear(2019)).toBe(true);
    expect(isEthiopianLeapYear(2020)).toBe(false);
    expect(daysInEthiopianMonth(2019, 13)).toBe(6);
    expect(daysInEthiopianMonth(2020, 13)).toBe(5);
    expect(clampEthiopianDay(2020, 13, 6)).toBe(5);
    expect(clampEthiopianDay(2019, 13, 6)).toBe(6);
  });

  it('derives today from local calendar parts, not UTC', () => {
    // Local 01:30 on 2026-12-18 (even if UTC is still 2026-12-17 in UTC+3)
    const localDate = new Date(2026, 11, 18, 1, 30, 0);
    expect(getTodayGregorian(localDate)).toBe('2026-12-18');
  });

  it('adds days accurately across month boundaries', () => {
    expect(addDays('2026-11-26', 29)).toBe('2026-12-25');
    expect(addDays('2026-11-26', 30)).toBe('2026-12-26');
  });

  it('formats Ethiopian dates and weekdays in English when requested', () => {
    expect(formatEthiopianDate('2026-09-11', 'en')).toBe('1 Meskerem 2019');
    expect(formatEthiopianDate('2026-11-26', 'en')).toBe('17 Hidar 2019');
    expect(formatEthiopianDate('2026-12-13', 'en')).toBe('4 Tahsas 2019');
    expect(formatEthiopianDate('2027-09-11', 'en')).toBe('6 Pagume 2019');
    expect(getEthiopianWeekday('2026-11-26', 'en')).toBe('Thursday');
    expect(getEthiopianWeekday('2026-12-13', 'en')).toBe('Sunday');
  });
});
