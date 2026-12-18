import { useState } from 'react';
import { useI18n } from '../i18n';
import {
  clampEthiopianDay,
  daysInEthiopianMonth,
  ethiopianToGregorian,
  formatEthiopianDate,
  getEthiopianMonths,
  getEthiopianWeekday,
  getTodayGregorian,
  gregorianToEthiopian,
} from '../logic/dates';

interface EthiopianDatePickerProps {
  value: string; // YYYY-MM-DD (Gregorian)
  onChange: (gregorian: string) => void;
  maxDate?: string; // YYYY-MM-DD (defaults to today)
}

export function EthiopianDatePicker({
  value,
  onChange,
  maxDate,
}: EthiopianDatePickerProps) {
  const { lang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const today = maxDate ?? getTodayGregorian();
  const eth = gregorianToEthiopian(value);
  const todayEth = gregorianToEthiopian(today);
  const months = getEthiopianMonths(lang);

  const years: number[] = [];
  for (let y = todayEth.year - 2; y <= todayEth.year + 1; y += 1) {
    years.push(y);
  }

  const maxDay = daysInEthiopianMonth(eth.year, eth.month);
  const days = Array.from({ length: maxDay }, (_, i) => i + 1);
  const isFuture = value > today;

  function updateParts(nextYear: number, nextMonth: number, nextDay: number) {
    const clampedDay = clampEthiopianDay(nextYear, nextMonth, nextDay);
    const nextGregorian = ethiopianToGregorian({
      year: nextYear,
      month: nextMonth,
      day: clampedDay,
    });
    onChange(nextGregorian);
  }

  const weekdaySeparator = lang === 'am' ? '፣ ' : ', ';

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[52px] rounded-xl border border-[#D1E5E6] bg-white px-4 py-3 text-left flex items-center justify-between gap-3 active:bg-[#EBF3F3] cursor-pointer"
      >
        <div>
          <div className="text-[18px] font-semibold text-[#1E293B] leading-tight">
            {getEthiopianWeekday(value, lang)}
            {weekdaySeparator}
            {formatEthiopianDate(value, lang)}
          </div>
          <div className="text-[12px] text-slate-500 mt-0.5">
            {value === today ? t('datePicker.today') : value} ·{' '}
            {t('datePicker.tapToChange')}
          </div>
        </div>
        <span className="text-sm font-semibold text-[#2C5357] shrink-0">
          {open ? t('common.close') : t('datePicker.change')}
        </span>
      </button>

      {open && (
        <div className="rounded-xl border border-[#D1E5E6] bg-[#EBF3F3] p-3 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="block text-[14px] font-semibold text-[#1F3A3D] mb-1">
                {t('datePicker.day')}
              </span>
              <select
                value={eth.day}
                onChange={(e) =>
                  updateParts(eth.year, eth.month, Number(e.target.value))
                }
                className="w-full min-h-[48px] rounded-lg border border-[#D1E5E6] bg-white px-2 text-[16px] text-[#1E293B]"
              >
                {days.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[14px] font-semibold text-[#1F3A3D] mb-1">
                {t('datePicker.month')}
              </span>
              <select
                value={eth.month}
                onChange={(e) =>
                  updateParts(eth.year, Number(e.target.value), eth.day)
                }
                className="w-full min-h-[48px] rounded-lg border border-[#D1E5E6] bg-white px-2 text-[16px] text-[#1E293B]"
              >
                {months.map((name, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[14px] font-semibold text-[#1F3A3D] mb-1">
                {t('datePicker.year')}
              </span>
              <select
                value={eth.year}
                onChange={(e) =>
                  updateParts(Number(e.target.value), eth.month, eth.day)
                }
                className="w-full min-h-[48px] rounded-lg border border-[#D1E5E6] bg-white px-2 text-[16px] text-[#1E293B]"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onChange(today)}
              className="min-h-[44px] px-3 rounded-lg bg-white border border-[#D1E5E6] text-sm font-medium text-[#2C5357] cursor-pointer"
            >
              {t('datePicker.today')}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-[44px] px-4 rounded-lg bg-[#2C5357] text-white text-sm font-semibold cursor-pointer"
            >
              {t('common.done')}
            </button>
          </div>
        </div>
      )}

      {isFuture && (
        <div className="rounded-lg bg-[#FEE2E2] text-[#991B1B] px-3 py-2 text-sm font-semibold">
          {t('datePicker.futureNotAllowed')}
        </div>
      )}
    </div>
  );
}
