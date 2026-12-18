import { useState } from 'react';
import {
  clampEthiopianDay,
  daysInEthiopianMonth,
  ETHIOPIAN_MONTHS,
  ethiopianToGregorian,
  formatEthiopianDate,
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
  const [open, setOpen] = useState(false);
  const today = maxDate ?? getTodayGregorian();
  const eth = gregorianToEthiopian(value);
  const todayEth = gregorianToEthiopian(today);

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

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[52px] rounded-xl border border-[#D1E5E6] bg-white px-4 py-3 text-left flex items-center justify-between gap-3 active:bg-[#EBF3F3] cursor-pointer"
      >
        <div>
          <div className="text-[18px] font-semibold text-[#1E293B] leading-tight">
            {getEthiopianWeekday(value)}፣ {formatEthiopianDate(value)}
          </div>
          <div className="text-[12px] text-slate-500 mt-0.5">
            {value === today ? 'ዛሬ · Today' : value} · ቀን ለመቀየር ይንኩ / Tap to change
          </div>
        </div>
        <span className="text-sm font-semibold text-[#2C5357] shrink-0">
          {open ? 'ዝጋ' : 'ቀይር'}
        </span>
      </button>

      {open && (
        <div className="rounded-xl border border-[#D1E5E6] bg-[#EBF3F3] p-3 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="block text-[14px] font-semibold text-[#1F3A3D]">ቀን</span>
              <span className="block text-[11px] text-slate-500 mb-1">Day</span>
              <select
                value={eth.day}
                onChange={(e) => updateParts(eth.year, eth.month, Number(e.target.value))}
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
              <span className="block text-[14px] font-semibold text-[#1F3A3D]">ወር</span>
              <span className="block text-[11px] text-slate-500 mb-1">Month</span>
              <select
                value={eth.month}
                onChange={(e) => updateParts(eth.year, Number(e.target.value), eth.day)}
                className="w-full min-h-[48px] rounded-lg border border-[#D1E5E6] bg-white px-2 text-[16px] text-[#1E293B]"
              >
                {ETHIOPIAN_MONTHS.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[14px] font-semibold text-[#1F3A3D]">ዓመት</span>
              <span className="block text-[11px] text-slate-500 mb-1">Year</span>
              <select
                value={eth.year}
                onChange={(e) => updateParts(Number(e.target.value), eth.month, eth.day)}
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
              ዛሬ · Today
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-[44px] px-4 rounded-lg bg-[#2C5357] text-white text-sm font-semibold cursor-pointer"
            >
              እሺ · Done
            </button>
          </div>
        </div>
      )}

      {isFuture && (
        <div className="rounded-lg bg-[#FEE2E2] text-[#991B1B] px-3 py-2 text-sm">
          <div className="font-semibold">የወደፊት ቀን መምረጥ አይቻልም</div>
          <div className="text-[12px]">Future dates are not allowed.</div>
        </div>
      )}
    </div>
  );
}
