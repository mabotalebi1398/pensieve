/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { 
  gregorianToJalali, 
  jalaliToDateStr, 
  getDaysInJalaliMonth, 
  getJalaliParts,
  jalaliToGregorian,
  JALALI_MONTH_NAMES,
  getTodayStr,
  getPastDateStr,
  getPersianFullDate
} from '../utils';

interface PersianDatePickerProps {
  value: string; // YYYY-MM-DD format
  onChange: (dateStr: string) => void;
  label?: string;
  id?: string;
}

const WEEKDAY_ABBRS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

export default function PersianDatePicker({
  value,
  onChange,
  label = 'تاریخ شمسی',
  id = 'persian-date-picker-input'
}: PersianDatePickerProps) {
  const [showCalendarGrid, setShowCalendarGrid] = useState(false);

  // Parse current selected Jalali parts
  const currentJalali = useMemo(() => {
    if (!value) {
      const todayJalali = getJalaliParts(new Date());
      return { year: todayJalali.year, month: todayJalali.month, day: todayJalali.day };
    }
    const parts = value.split('-');
    if (parts.length === 3) {
      const gy = parseInt(parts[0], 10);
      const gm = parseInt(parts[1], 10);
      const gd = parseInt(parts[2], 10);
      if (!isNaN(gy) && !isNaN(gm) && !isNaN(gd)) {
        const { jy, jm, jd } = gregorianToJalali(gy, gm, gd);
        return { year: jy, month: jm, day: jd };
      }
    }
    const todayJalali = getJalaliParts(new Date());
    return { year: todayJalali.year, month: todayJalali.month, day: todayJalali.day };
  }, [value]);

  const todayJalali = useMemo(() => getJalaliParts(new Date()), []);
  const maxDays = useMemo(() => getDaysInJalaliMonth(currentJalali.year, currentJalali.month), [currentJalali.year, currentJalali.month]);

  // Generate Year range (e.g. 1398 to 1410)
  const yearsRange = useMemo(() => {
    const list: number[] = [];
    for (let y = todayJalali.year - 4; y <= todayJalali.year + 4; y++) {
      list.push(y);
    }
    return list;
  }, [todayJalali.year]);

  const daysRange = useMemo(() => {
    return Array.from({ length: maxDays }, (_, i) => i + 1);
  }, [maxDays]);

  const startBlankDays = useMemo(() => {
    const firstGreg = jalaliToGregorian(currentJalali.year, currentJalali.month, 1);
    const firstDate = new Date(firstGreg.gy, firstGreg.gm - 1, firstGreg.gd);
    return (firstDate.getDay() + 1) % 7;
  }, [currentJalali.year, currentJalali.month]);

  const handleYearMonthChange = (year: number, month: number) => {
    const safeDay = Math.min(currentJalali.day, getDaysInJalaliMonth(year, month));
    onChange(jalaliToDateStr(year, month, safeDay));
  };

  const handleYearChange = (year: number) => {
    const safeDay = Math.min(currentJalali.day, getDaysInJalaliMonth(year, currentJalali.month));
    const nextDateStr = jalaliToDateStr(year, currentJalali.month, safeDay);
    onChange(nextDateStr);
  };

  const handleMonthChange = (month: number) => {
    const safeDay = Math.min(currentJalali.day, getDaysInJalaliMonth(currentJalali.year, month));
    const nextDateStr = jalaliToDateStr(currentJalali.year, month, safeDay);
    onChange(nextDateStr);
  };

  const handleDayChange = (day: number) => {
    const nextDateStr = jalaliToDateStr(currentJalali.year, currentJalali.month, day);
    onChange(nextDateStr);
  };

  // Quick preset handlers
  const handleSetToday = () => {
    onChange(getTodayStr());
  };

  const handleSetYesterday = () => {
    onChange(getPastDateStr(1));
  };

  const handleSetTwoDaysAgo = () => {
    onChange(getPastDateStr(2));
  };

  const handleSetMonthStart = () => {
    const nextDateStr = jalaliToDateStr(currentJalali.year, currentJalali.month, 1);
    onChange(nextDateStr);
  };

  const fullPersianFormatted = useMemo(() => {
    return getPersianFullDate(value || getTodayStr());
  }, [value]);

  return (
    <div className="space-y-2 select-none" dir="rtl">
      {label && (
        <div className="flex items-center justify-between">
          <label htmlFor={id} className="text-xs font-bold text-stone-600 dark:text-stone-300 flex items-center gap-1.5">
            <CalendarIcon className="w-3.5 h-3.5 text-indigo-500" />
            <span>{label}</span>
          </label>
          <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
            {fullPersianFormatted}
          </span>
        </div>
      )}

      {/* Main Jalali Selectors Box */}
      <div 
        id={id}
        className="p-3 bg-stone-100/90 dark:bg-stone-900/80 rounded-2xl border border-stone-200/80 dark:border-white/10 space-y-2.5 shadow-2xs"
      >
        {/* Dropdowns for Year, Month, Day */}
        <div className="grid grid-cols-3 gap-2">
          {/* Day */}
          <div>
            <span className="block text-[10px] text-stone-400 font-semibold mb-1">روز</span>
            <select
              value={currentJalali.day}
              onChange={(e) => handleDayChange(parseInt(e.target.value, 10))}
              className="w-full px-2 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-white/10 text-xs font-bold text-stone-850 dark:text-white cursor-pointer outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              {daysRange.map(d => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* Month */}
          <div>
            <span className="block text-[10px] text-stone-400 font-semibold mb-1">ماه</span>
            <select
              value={currentJalali.month}
              onChange={(e) => handleMonthChange(parseInt(e.target.value, 10))}
              className="w-full px-2 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-white/10 text-xs font-bold text-stone-850 dark:text-white cursor-pointer outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              {JALALI_MONTH_NAMES.map((name, idx) => (
                <option key={idx} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          {/* Year */}
          <div>
            <span className="block text-[10px] text-stone-400 font-semibold mb-1">سال</span>
            <select
              value={currentJalali.year}
              onChange={(e) => handleYearChange(parseInt(e.target.value, 10))}
              className="w-full px-2 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-white/10 text-xs font-bold text-stone-850 dark:text-white cursor-pointer outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              {yearsRange.map(y => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Shortcut Buttons & Calendar toggle */}
        <div className="flex items-center justify-between pt-1 border-t border-stone-200/50 dark:border-white/5 gap-1.5 flex-wrap">
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={handleSetToday}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                value === getTodayStr() 
                  ? 'bg-indigo-600 text-white shadow-2xs' 
                  : 'bg-white/80 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-indigo-50 dark:hover:bg-white/10'
              }`}
            >
              امروز
            </button>
            <button
              type="button"
              onClick={handleSetYesterday}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                value === getPastDateStr(1) 
                  ? 'bg-indigo-600 text-white shadow-2xs' 
                  : 'bg-white/80 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-indigo-50 dark:hover:bg-white/10'
              }`}
            >
              دیروز
            </button>
            <button
              type="button"
              onClick={handleSetTwoDaysAgo}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                value === getPastDateStr(2) 
                  ? 'bg-indigo-600 text-white shadow-2xs' 
                  : 'bg-white/80 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-indigo-50 dark:hover:bg-white/10'
              }`}
            >
              پریروز
            </button>
            <button
              type="button"
              onClick={handleSetMonthStart}
              className="px-2 py-1 rounded-lg text-[11px] font-medium bg-white/80 dark:bg-stone-800 text-stone-500 dark:text-stone-400 hover:bg-indigo-50 dark:hover:bg-white/10 transition-all cursor-pointer"
            >
              اول ماه
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowCalendarGrid(!showCalendarGrid)}
            className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer flex items-center gap-1"
          >
            <CalendarIcon className="w-3 h-3" />
            <span>{showCalendarGrid ? 'بستن تقویم' : 'نمای تقویم'}</span>
          </button>
        </div>

        {/* Visual Mini Persian Calendar grid when toggled */}
        {showCalendarGrid && (
          <div className="pt-2.5 border-t border-stone-200/50 dark:border-white/5 animate-fade-in">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-stone-700 dark:text-stone-200">
                {JALALI_MONTH_NAMES[currentJalali.month - 1]} {currentJalali.year}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (currentJalali.month === 12) {
                      handleYearMonthChange(currentJalali.year + 1, 1);
                    } else {
                      handleYearMonthChange(currentJalali.year, currentJalali.month + 1);
                    }
                  }}
                  className="p-1 hover:bg-stone-200 dark:hover:bg-white/10 rounded-lg text-stone-500"
                  title="ماه بعد"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (currentJalali.month === 1) {
                      handleYearMonthChange(currentJalali.year - 1, 12);
                    } else {
                      handleYearMonthChange(currentJalali.year, currentJalali.month - 1);
                    }
                  }}
                  className="p-1 hover:bg-stone-200 dark:hover:bg-white/10 rounded-lg text-stone-500"
                  title="ماه قبل"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-stone-400 pb-1">
              {WEEKDAY_ABBRS.map((w, idx) => (
                <div key={idx} className={idx === 6 ? 'text-rose-500 font-extrabold' : ''}>{w}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: startBlankDays }).map((_, i) => (
                <div key={`blank-${i}`} className="h-7" />
              ))}
              {daysRange.map(d => {
                const isSelected = d === currentJalali.day;
                const isToday = 
                  d === todayJalali.day && 
                  currentJalali.month === todayJalali.month && 
                  currentJalali.year === todayJalali.year;

                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleDayChange(d)}
                    className={`h-7 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : isToday
                        ? 'border border-indigo-500 text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/20'
                        : 'bg-white/60 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-indigo-100/60 dark:hover:bg-white/10'
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
