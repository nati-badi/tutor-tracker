import { useState } from 'react';
import { AlertCircle, Calendar, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[54px] rounded-[20px] border border-input bg-white/80 dark:bg-black/25 px-4 py-3 text-left flex flex-wrap items-center justify-between gap-2 active:opacity-85 cursor-pointer transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Calendar className="w-5 h-5 text-primary dark:text-foreground shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-[1.0625rem] font-semibold text-foreground leading-tight break-words">
              {getEthiopianWeekday(value, lang)}
              {weekdaySeparator}
              {formatEthiopianDate(value, lang)}
            </div>
            <div className="text-xs text-muted-foreground mt-0.5 break-words">
              {value === today ? t('datePicker.today') : value} ·{' '}
              {t('datePicker.tapToChange')}
            </div>
          </div>
        </div>
        <span className="text-sm font-semibold text-muted-foreground shrink-0 inline-flex items-center gap-1">
          <span>{open ? t('common.close') : t('datePicker.change')}</span>
          {open ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
        </span>
      </button>

      {open && (
        <div className="rounded-[20px] bg-secondary/75 p-4 space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="block text-[0.8125rem] font-semibold text-foreground mb-1.5">
                {t('datePicker.day')}
              </span>
              <select
                value={eth.day}
                onChange={(e) =>
                  updateParts(eth.year, eth.month, Number(e.target.value))
                }
                className="w-full min-h-[48px] rounded-[16px] border border-input bg-white/90 dark:bg-card px-2 text-base text-foreground"
              >
                {days.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[0.8125rem] font-semibold text-foreground mb-1.5">
                {t('datePicker.month')}
              </span>
              <select
                value={eth.month}
                onChange={(e) =>
                  updateParts(eth.year, Number(e.target.value), eth.day)
                }
                className="w-full min-h-[48px] rounded-[16px] border border-input bg-white/90 dark:bg-card px-2 text-base text-foreground"
              >
                {months.map((name, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[0.8125rem] font-semibold text-foreground mb-1.5">
                {t('datePicker.year')}
              </span>
              <select
                value={eth.year}
                onChange={(e) =>
                  updateParts(Number(e.target.value), eth.month, eth.day)
                }
                className="w-full min-h-[48px] rounded-[16px] border border-input bg-white/90 dark:bg-card px-2 text-base text-foreground"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center justify-between gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange(today)}
            >
              {t('datePicker.today')}
            </Button>
            <Button
              type="button"
              variant="accent"
              size="sm"
              onClick={() => setOpen(false)}
              className="px-5"
            >
              {t('common.done')}
            </Button>
          </div>
        </div>
      )}

      {isFuture && (
        <div
          role="alert"
          className="rounded-[18px] bg-due-bg text-due-fg px-4 py-2.5 text-sm font-semibold flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{t('datePicker.futureNotAllowed')}</span>
        </div>
      )}
    </div>
  );
}
