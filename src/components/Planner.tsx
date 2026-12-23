/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Plus, Calendar, Clock, Trash2, CheckCircle, Circle, 
  ChevronLeft, ChevronRight, Headphones, History, Repeat, RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PlannerEvent } from '../types';
import { 
  getTodayStr, 
  getPastDateStr, 
  convertToPersianDate,
  getJalaliParts,
  getDaysInJalaliMonth,
  jalaliToGregorian,
  jalaliToDateStr,
  isEventOccurringOnDate,
  isEventCompletedOnDate,
  isEventCompleted,
  getOverdueEvents
} from '../utils';

interface PlannerProps {
  events: PlannerEvent[];
  onAddEvent: (title: string, date: string, startTime: string, category: any, color?: string, recurring?: any, recurringDaysOfWeek?: number[], recurringDayOfMonth?: number) => void;
  onToggleEvent: (eventId: string, date?: string) => void;
  onDeleteEvent: (eventId: string) => void;
}

const WEEKDAYS_SELECT = [
  { day: 6, label: 'شنبه' },
  { day: 0, label: 'یک‌شنبه' },
  { day: 1, label: 'دوشنبه' },
  { day: 2, label: 'سه‌شنبه' },
  { day: 3, label: 'چهارشنبه' },
  { day: 4, label: 'پنج‌شنبه' },
  { day: 5, label: 'جمعه' }
];

const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند'
];

const WEEKDAY_NAMES = [
  'شنبه',
  'یک‌شنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه'
];

function getPersianWeekdayIndex(gregorianDay: number): number {
  return (gregorianDay + 1) % 7;
}

const EVENT_COLORS = [
  { value: '#6366f1', label: 'بنفش', bgClass: 'bg-indigo-500' },
  { value: '#f59e0b', label: 'نارنجی', bgClass: 'bg-amber-500' },
  { value: '#10b981', label: 'سبز', bgClass: 'bg-emerald-500' },
  { value: '#ef4444', label: 'قرمز', bgClass: 'bg-rose-500' },
  { value: '#8b5cf6', label: 'ویولت', bgClass: 'bg-violet-500' },
  { value: '#06b6d4', label: 'آبی ساین', bgClass: 'bg-cyan-500' },
  { value: '#ec4899', label: 'صورتی', bgClass: 'bg-pink-500' }
];

const getCategoryColorOnly = (cat: string) => {
  switch (cat) {
    case 'work': return '#6366f1';
    case 'personal': return '#f59e0b';
    case 'health': return '#10b981';
    case 'learning': return '#8b5cf6';
    default: return '#78716c';
  }
};

export default function Planner({
  events,
  onAddEvent,
  onToggleEvent,
  onDeleteEvent
}: PlannerProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayStr());
  const [startTime, setStartTime] = useState('09:00');
  const [category, setCategory] = useState<'work' | 'personal' | 'health' | 'learning'>('work');
  const [selectedColor, setSelectedColor] = useState('#6366f1');
  const [recurring, setRecurring] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none');
  const [recurringDaysOfWeek, setRecurringDaysOfWeek] = useState<number[]>([]);
  const [recurringDayOfMonth, setRecurringDayOfMonth] = useState<number>(1);
  
  // Date filter for calendar layout (e.g. today, tomorrow, past)
  const [selectedFilterDate, setSelectedFilterDate] = useState<string>(getTodayStr());
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState<string | null>(null);

  // Parse today's Persian date components
  const todayObj = new Date();
  const todayJalali = getJalaliParts(todayObj);

  const [currentJalaliYear, setCurrentJalaliYear] = useState(todayJalali.year);
  const [currentJalaliMonth, setCurrentJalaliMonth] = useState(todayJalali.month);

  const yearsRange = Array.from({ length: 11 }).map((_, i) => todayJalali.year - 5 + i);

  const selectedDateObj = new Date(date + 'T00:00:00');
  const selectedJalali = getJalaliParts(isNaN(selectedDateObj.getTime()) ? new Date() : selectedDateObj);

  const handlePrevMonth = () => {
    if (currentJalaliMonth === 1) {
      setCurrentJalaliMonth(12);
      setCurrentJalaliYear(prev => prev - 1);
    } else {
      setCurrentJalaliMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentJalaliMonth === 12) {
      setCurrentJalaliMonth(1);
      setCurrentJalaliYear(prev => prev + 1);
    } else {
      setCurrentJalaliMonth(prev => prev + 1);
    }
  };

  const toggleDayOfWeek = (dIndex: number) => {
    setRecurringDaysOfWeek(prev => 
      prev.includes(dIndex) ? prev.filter(x => x !== dIndex) : [...prev, dIndex]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    onAddEvent(title, date, startTime, category, selectedColor, recurring, recurringDaysOfWeek, recurringDayOfMonth);
    setTitle('');
    setShowAddForm(false);
  };

  const getCategoryColor = (cat: string) => {
    switch (cat) {
      case 'work': return 'border-indigo-500/20 text-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20';
      case 'personal': return 'border-amber-500/20 text-amber-600 bg-amber-50/50 dark:bg-amber-950/20';
      case 'health': return 'border-emerald-500/20 text-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20';
      case 'learning': return 'border-violet-500/20 text-violet-600 bg-violet-50/50 dark:bg-violet-950/20';
      default: return 'border-stone-500/20 text-stone-600 bg-stone-50/50';
    }
  };

  const getCategoryLabel = (cat: string) => {
    switch (cat) {
      case 'work': return 'کار و پروژه‌ها';
      case 'personal': return 'امور شخصی';
      case 'health': return 'سلامت و ورزش';
      case 'learning': return 'یادگیری و رشد';
      default: return 'نامشخص';
    }
  };

  // Generate calendar grid for current month/year
  const firstDayGreg = jalaliToGregorian(currentJalaliYear, currentJalaliMonth, 1);
  const firstDayDate = new Date(firstDayGreg.gy, firstDayGreg.gm - 1, firstDayGreg.gd);
  const startBlankDays = getPersianWeekdayIndex(firstDayDate.getDay());
  const totalDaysInMonth = getDaysInJalaliMonth(currentJalaliYear, currentJalaliMonth);

  const daysArray = [];
  // Fill blank cells
  for (let i = 0; i < startBlankDays; i++) {
    daysArray.push({ isBlank: true, key: `blank-${i}` });
  }
  // Fill month days
  for (let d = 1; d <= totalDaysInMonth; d++) {
    const dateStr = jalaliToDateStr(currentJalaliYear, currentJalaliMonth, d);
    daysArray.push({
      isBlank: false,
      dayNum: d,
      dateStr,
      key: `day-${d}`
    });
  }

  // Filter events by selected date (including recurring tasks)
  const filteredEvents = events
    .filter(e => isEventOccurringOnDate(e, selectedFilterDate))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <div className="space-y-6 pb-12" id="planner-tab-container">
      
      {/* Planner Header */}
      <div className="flex justify-between items-center glass-card p-4 rounded-xl">
        <div>
          <h2 className="text-base font-bold text-stone-850 dark:text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-500" />
            پلنر زمانی و تقویم تسک‌ها
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">کارها و برنامه‌های روزانه خود را زمان‌بندی و پیگیری کنید</p>
        </div>
        <button
          onClick={() => {
            setShowAddForm(!showAddForm);
            if (!showAddForm) {
              setDate(selectedFilterDate);
            }
          }}
          className="px-4 py-2 glass-btn rounded-lg text-xs font-semibold cursor-pointer transition-all active:scale-95 flex items-center gap-1.5"
        >
          {showAddForm ? 'انصراف' : 'ثبت برنامه جدید'}
        </button>
      </div>

      {/* CREATE NEW EVENT FORM */}
      <AnimatePresence>
        {showAddForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <form onSubmit={handleSubmit} className="glass-card p-5 rounded-xl space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                
                {/* Title */}
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">عنوان فعالیت / رویداد</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثلا: جلسه همفکری تیم فنی، مطالعه زبان"
                    className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
                    required
                  />
                </div>

                {/* Time */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">ساعت شروع</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full p-2 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 font-mono text-center"
                    required
                  />
                </div>

              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Date */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">تاریخ (شمسی)</label>
                  <div className="grid grid-cols-3 gap-1">
                    {/* Day */}
                    <select
                      value={selectedJalali.day}
                      onChange={(e) => {
                        const dNum = parseInt(e.target.value, 10);
                        setDate(jalaliToDateStr(selectedJalali.year, selectedJalali.month, dNum));
                      }}
                      className="p-2 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs font-bold focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-center cursor-pointer"
                    >
                      {Array.from({ length: getDaysInJalaliMonth(selectedJalali.year, selectedJalali.month) }).map((_, i) => (
                        <option key={i + 1} value={i + 1} className="bg-stone-100 dark:bg-stone-900">
                          {i + 1}
                        </option>
                      ))}
                    </select>

                    {/* Month */}
                    <select
                      value={selectedJalali.month}
                      onChange={(e) => {
                        const mNum = parseInt(e.target.value, 10);
                        const maxDays = getDaysInJalaliMonth(selectedJalali.year, mNum);
                        const validDay = Math.min(selectedJalali.day, maxDays);
                        setDate(jalaliToDateStr(selectedJalali.year, mNum, validDay));
                      }}
                      className="p-2 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs font-bold focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-center cursor-pointer"
                    >
                      {JALALI_MONTH_NAMES.map((mName, idx) => (
                        <option key={idx + 1} value={idx + 1} className="bg-stone-100 dark:bg-stone-900">
                          {mName}
                        </option>
                      ))}
                    </select>

                    {/* Year */}
                    <select
                      value={selectedJalali.year}
                      onChange={(e) => {
                        const yNum = parseInt(e.target.value, 10);
                        const maxDays = getDaysInJalaliMonth(yNum, selectedJalali.month);
                        const validDay = Math.min(selectedJalali.day, maxDays);
                        setDate(jalaliToDateStr(yNum, selectedJalali.month, validDay));
                      }}
                      className="p-2 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs font-bold focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-center cursor-pointer"
                    >
                      {Array.from({ length: 11 }).map((_, i) => {
                        const yVal = todayJalali.year - 5 + i;
                        return (
                          <option key={yVal} value={yVal} className="bg-stone-100 dark:bg-stone-900">
                            {yVal}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <span className="text-[10px] text-indigo-500 dark:text-indigo-400 block mt-1 text-center font-bold">
                    {convertToPersianDate(date)}
                  </span>
                </div>

                {/* Category */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">دسته‌بندی فعالیت</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full p-2 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:border-indigo-400 text-stone-700 dark:text-stone-300 cursor-pointer"
                  >
                    <option value="work" className="bg-stone-100 dark:bg-stone-900">💼 کار و پروژه‌ها</option>
                    <option value="personal" className="bg-stone-100 dark:bg-stone-900">🏡 امور شخصی و خانوادگی</option>
                    <option value="health" className="bg-stone-100 dark:bg-stone-900">🥗 سلامت، غذا و ورزش</option>
                    <option value="learning" className="bg-stone-100 dark:bg-stone-900">🎓 یادگیری و ارتقای فردی</option>
                  </select>
                </div>

                {/* Recurring Task Option */}
                <div className="space-y-2 col-span-1 md:col-span-2">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400 block">تکرار خودکار تسک</label>
                  <select
                    value={recurring}
                    onChange={(e) => setRecurring(e.target.value as any)}
                    className="w-full p-2 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:border-indigo-400 text-stone-700 dark:text-stone-300 cursor-pointer"
                  >
                    <option value="none" className="bg-stone-100 dark:bg-stone-900">بدون تکرار (یک‌باره)</option>
                    <option value="daily" className="bg-stone-100 dark:bg-stone-900">🔄 تکرار روزانه (هر روز)</option>
                    <option value="weekly" className="bg-stone-100 dark:bg-stone-900">📅 تکرار هفتگی (روزهای خاص)</option>
                    <option value="monthly" className="bg-stone-100 dark:bg-stone-900">🗓️ تکرار ماهانه (روز مشخص ماه)</option>
                  </select>

                  {/* Weekly Days selection */}
                  {recurring === 'weekly' && (
                    <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl space-y-2">
                      <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 block">
                        انتخاب روزهای تکرار در هفته:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS_SELECT.map((w) => {
                          const isSelected = recurringDaysOfWeek.includes(w.day);
                          return (
                            <button
                              key={w.day}
                              type="button"
                              onClick={() => toggleDayOfWeek(w.day)}
                              className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-indigo-600 text-white border-indigo-500 shadow-xs ring-1 ring-indigo-400'
                                  : 'bg-white/50 dark:bg-white/5 text-stone-600 dark:text-stone-300 border-stone-200/60 dark:border-white/10 hover:border-indigo-300'
                              }`}
                            >
                              {w.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Monthly Day selection */}
                  {recurring === 'monthly' && (
                    <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl space-y-2">
                      <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300 block">
                        انتخاب روز مشخص از هر ماه:
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-stone-600 dark:text-stone-400 font-bold">روز:</span>
                        <select
                          value={recurringDayOfMonth}
                          onChange={(e) => setRecurringDayOfMonth(parseInt(e.target.value) || 1)}
                          className="p-1.5 bg-white/70 dark:bg-black/40 border border-purple-500/30 rounded-lg text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer"
                        >
                          {Array.from({ length: 31 }, (_, i) => i + 1).map((dNum) => (
                            <option key={dNum} value={dNum} className="bg-stone-100 dark:bg-stone-900">
                              روز {dNum} هر ماه
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {/* Color Selector */}
                <div className="space-y-1 col-span-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400 block">رنگ رویداد روی تقویم</label>
                  <div className="flex flex-wrap gap-1.5 items-center py-1.5 justify-center">
                    {EVENT_COLORS.map((c) => {
                      const isSelected = selectedColor === c.value;
                      return (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => setSelectedColor(c.value)}
                          className={`w-5 h-5 rounded-full transition-all cursor-pointer relative flex items-center justify-center ${c.bgClass} hover:scale-110 ${
                            isSelected ? 'ring-2 ring-stone-900 dark:ring-white ring-offset-2 dark:ring-offset-stone-950 scale-105 shadow-sm' : ''
                          }`}
                          title={c.label}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 glass-btn-primary text-sm font-semibold rounded-xl cursor-pointer shadow-md transition-all"
              >
                افزودن به تقویم برنامه‌ریزی
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TWO-COLUMN PLANNER LAYOUT (7:5) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* MONTHLY PERSIAN CALENDAR CARD */}
        <div className="xl:col-span-7 glass-card p-5 rounded-2xl space-y-4 h-full flex flex-col justify-between" id="planner-horizontal-calendar">
        {/* Calendar Nav & Month Year selectors */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200/20 dark:border-white/5 pb-4">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-sm md:text-base text-stone-850 dark:text-white">تقویم ماهانه</h3>
            <span className="text-xs font-mono font-bold bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 px-2.5 py-0.5 rounded-full">
              {JALALI_MONTH_NAMES[currentJalaliMonth - 1]} {currentJalaliYear}
            </span>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            {/* Year & Month select dropdowns */}
            <div className="flex items-center gap-2">
              <select
                value={currentJalaliMonth}
                onChange={(e) => setCurrentJalaliMonth(parseInt(e.target.value, 10))}
                className="bg-stone-100/80 dark:bg-stone-900 border border-stone-200/50 dark:border-white/10 rounded-xl px-2.5 py-1.5 text-xs font-semibold cursor-pointer text-stone-700 dark:text-stone-300 outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {JALALI_MONTH_NAMES.map((name, idx) => (
                  <option key={idx} value={idx + 1}>{name}</option>
                ))}
              </select>

              <select
                value={currentJalaliYear}
                onChange={(e) => setCurrentJalaliYear(parseInt(e.target.value, 10))}
                className="bg-stone-100/80 dark:bg-stone-900 border border-stone-200/50 dark:border-white/10 rounded-xl px-2.5 py-1.5 text-xs font-semibold cursor-pointer text-stone-700 dark:text-stone-300 outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {yearsRange.map((yr) => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>
            </div>

            {/* Nav Arrows */}
            <div className="flex items-center gap-1 bg-stone-100/40 dark:bg-black/25 p-1 rounded-xl border border-stone-200/30 dark:border-white/5">
              <button
                onClick={handlePrevMonth}
                className="p-1.5 rounded-lg hover:bg-stone-200/60 dark:hover:bg-white/5 text-stone-500 dark:text-stone-400 active:scale-95 transition-all cursor-pointer"
                title="ماه قبل"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={handleNextMonth}
                className="p-1.5 rounded-lg hover:bg-stone-200/60 dark:hover:bg-white/5 text-stone-500 dark:text-stone-400 active:scale-95 transition-all cursor-pointer"
                title="ماه بعد"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Days grid */}
        <div className="w-full">
          {/* Weekday headers */}
          <div className="grid grid-cols-7 text-center text-[10px] sm:text-xs font-bold text-stone-500 dark:text-stone-400 pb-2 border-b border-stone-200/20 dark:border-white/5">
            {WEEKDAY_NAMES.map((wName, idx) => (
              <div key={idx} className={`py-1 truncate ${idx === 6 ? 'text-rose-500 dark:text-rose-450 font-extrabold' : ''}`}>
                {wName}
              </div>
            ))}
          </div>

          {/* Grid Cells */}
          <div className="grid grid-cols-7 gap-1.5 mt-3">
            {daysArray.map((cell) => {
              if (cell.isBlank) {
                return <div key={cell.key} className="aspect-square opacity-20" />;
              }
              
              const isSelected = selectedFilterDate === cell.dateStr;
              const isToday = cell.dateStr === getTodayStr();
              const dayEvents = events.filter(e => isEventOccurringOnDate(e, cell.dateStr));

              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => {
                    setSelectedFilterDate(cell.dateStr);
                    setDate(cell.dateStr);
                  }}
                  className={`aspect-square p-1 rounded-xl border flex flex-col items-center justify-between transition-all cursor-pointer relative ${
                    isSelected 
                      ? 'bg-stone-900 dark:bg-white/15 border-stone-900 dark:border-white/15 text-white font-bold shadow-md' 
                      : 'bg-white/30 dark:bg-slate-900/40 border-stone-200/50 dark:border-white/10 text-stone-700 dark:text-stone-300 hover:border-indigo-400/40 dark:hover:border-indigo-500/30'
                  }`}
                >
                  {/* Day number */}
                  <span className={`text-[10px] sm:text-xs font-semibold self-start mr-1 mt-0.5 ${isToday && !isSelected ? 'text-indigo-600 dark:text-indigo-400' : ''}`}>
                    {cell.dayNum}
                  </span>
                  
                  {/* Colored circles for events */}
                  <div className="flex gap-0.5 justify-center items-center h-2.5 w-full overflow-hidden mb-1">
                    {dayEvents.slice(0, 3).map((event) => {
                      const dotColor = event.color || getCategoryColorOnly(event.category);
                      return (
                        <span 
                          key={event.id} 
                          className="w-1.5 h-1.5 rounded-full inline-block shrink-0" 
                          style={{ backgroundColor: dotColor }}
                          title={event.title}
                        />
                      );
                    })}
                    {dayEvents.length > 3 && (
                      <span className="text-[7px] leading-none font-bold text-stone-400 dark:text-stone-500">+</span>
                    )}
                  </div>

                  {/* Today tiny indicator */}
                  {isToday && (
                    <span className={`absolute top-1 left-1 w-1 h-1 rounded-full ${isSelected ? 'bg-white' : 'bg-indigo-500'}`} />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TODAY EVENTS LIST */}
      <div className="xl:col-span-5 glass-card p-5 rounded-2xl flex flex-col h-full min-h-0" id="planner-events-list">
        <div className="flex justify-between items-center mb-4 shrink-0">
          <h3 className="font-bold text-sm md:text-base text-stone-850 dark:text-white">
            برنامه‌های تاریخ: <span className="text-indigo-600 dark:text-indigo-400 font-bold font-mono text-xs md:text-sm">{convertToPersianDate(selectedFilterDate)}</span>
          </h3>
          <span className="text-xs text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 dark:bg-indigo-500/20 px-2.5 py-0.5 rounded-full font-bold font-mono">{filteredEvents.length} تسک ثبت‌شده</span>
        </div>

        <div className="space-y-2.5 flex-1 min-h-0 overflow-y-auto custom-scrollbar pl-1">
          {filteredEvents.length === 0 ? (
            <div className="text-center py-14 text-stone-450 dark:text-stone-500 text-sm">
              برنامه‌ای برای این روز ثبت نشده است. می‌توانید با زدن دکمه ثبت برنامه جدید، برای این روز تسک تعیین کنید.
            </div>
          ) : (
            filteredEvents.map((event) => {
              const borderLeftColor = event.color || getCategoryColorOnly(event.category);
              const isCompletedThisDay = isEventCompletedOnDate(event, selectedFilterDate);
              return (
                <motion.div
                  key={event.id}
                  className={`flex items-center justify-between p-3.5 rounded-xl border-l-4 border transition-all ${
                    isCompletedThisDay 
                      ? 'bg-white/10 dark:bg-white/5 border-stone-200/20 dark:border-white/5 opacity-70' 
                      : 'bg-white/40 dark:bg-slate-900/40 border-stone-200/50 dark:border-white/10 hover:border-indigo-400/40'
                  } ${getCategoryColor(event.category)}`}
                  style={{ borderLeftColor: borderLeftColor }}
                  whileHover={{ x: -2 }}
                >
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleEvent(event.id, selectedFilterDate)}
                      className="text-stone-400 hover:text-stone-600 transition-colors focus:outline-none cursor-pointer"
                    >
                      {isCompletedThisDay ? (
                        <CheckCircle className="w-5.5 h-5.5 text-emerald-500 fill-emerald-100 dark:fill-stone-900" />
                      ) : (
                        <Circle className="w-5.5 h-5.5 text-stone-300 dark:text-stone-700 hover:scale-105 transition-transform" />
                      )}
                    </button>
                    
                    <div className="text-right">
                      <span className={`text-base md:text-lg font-bold block ${isCompletedThisDay ? 'line-through text-stone-455 dark:text-stone-500' : 'text-stone-850 dark:text-white'}`}>
                        {event.title}
                      </span>
                      <div className="flex items-center gap-1.5 text-[11px] text-stone-450 dark:text-stone-400 mt-1 font-medium flex-wrap">
                        <Clock className="w-3 h-3 text-indigo-500" />
                        <span className="font-mono">{event.startTime}</span>
                        <span>•</span>
                        <span>{getCategoryLabel(event.category)}</span>
                        {event.recurring && event.recurring !== 'none' && (
                          <span className="px-1.5 py-0.5 rounded-md bg-purple-500/15 text-purple-600 dark:text-purple-300 font-bold text-[10px] flex items-center gap-1 border border-purple-500/20">
                            <Repeat className="w-2.5 h-2.5" />
                            {event.recurring === 'daily' && 'تکرار روزانه'}
                            {event.recurring === 'weekly' && (
                              event.recurringDaysOfWeek && event.recurringDaysOfWeek.length > 0
                                ? `تکرار هفتگی (${event.recurringDaysOfWeek.map(d => WEEKDAYS_SELECT.find(w => w.day === d)?.label).filter(Boolean).join('، ')})`
                                : 'تکرار هفتگی'
                            )}
                            {event.recurring === 'monthly' && (
                              event.recurringDayOfMonth 
                                ? `تکرار ماهانه (روز ${event.recurringDayOfMonth})`
                                : 'تکرار ماهانه'
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {confirmDeleteEventId === event.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteEvent(event.id);
                        setConfirmDeleteEventId(null);
                      }}
                      className="px-2.5 py-1 text-4xs font-bold text-white bg-rose-500 hover:bg-rose-600 rounded-lg active:scale-95 transition-all cursor-pointer flex items-center gap-1 shrink-0 animate-pulse"
                      title="تایید نهایی حذف"
                    >
                      <Trash2 className="w-3 h-3" />
                      تایید
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteEventId(event.id);
                        setTimeout(() => setConfirmDeleteEventId(curr => curr === event.id ? null : curr), 4000);
                      }}
                      className="p-2 text-stone-400 hover:text-rose-500 hover:bg-rose-50/55 dark:hover:bg-rose-950/20 rounded-lg active:scale-95 transition-all cursor-pointer border border-transparent hover:border-stone-200/20 dark:hover:border-white/5 shrink-0"
                      title="حذف برنامه"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </motion.div>
              );
            })
          )}
        </div>

        {/* Divider & Previous Tasks Section */}
        {(() => {
          const todayString = getTodayStr();
          const referenceDate = (selectedFilterDate && selectedFilterDate > todayString) 
            ? selectedFilterDate 
            : todayString;
          const pastEvents = getOverdueEvents(events, referenceDate);

          return (
            <div className="mt-6 pt-5 border-t border-stone-200/40 dark:border-white/10">
              <div className="flex justify-between items-center mb-3.5">
                <h4 className="font-bold text-sm md:text-base text-stone-850 dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-amber-500" />
                  تسک‌های انجام‌نشده قبل
                </h4>
                <span className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 dark:bg-amber-500/20 px-2.5 py-0.5 rounded-full font-bold font-mono">
                  {pastEvents.length} تسک معوقه
                </span>
              </div>

              {pastEvents.length === 0 ? (
                <div className="text-center py-6 text-stone-450 dark:text-stone-500 text-xs">
                  تسک معوقه‌ای از روزهای قبل وجود ندارد (برای مشاهده تسک‌های انجام‌شده، روز مورد نظر را در تقویم انتخاب کنید).
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {pastEvents.map((event) => {
                    const borderLeftColor = event.color || getCategoryColorOnly(event.category);
                    return (
                      <motion.div
                        key={`${event.id}_${event.date}`}
                        className={`flex items-center justify-between p-3 rounded-xl border-l-4 border transition-all bg-white/40 dark:bg-slate-900/40 border-stone-200/50 dark:border-white/10 hover:border-amber-400/40 ${getCategoryColor(event.category)}`}
                        style={{ borderLeftColor: borderLeftColor }}
                        whileHover={{ x: -2 }}
                      >
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onToggleEvent(event.id, event.date)}
                            className="text-stone-400 hover:text-stone-600 transition-colors focus:outline-none cursor-pointer"
                            title="علامت به عنوان انجام شده"
                          >
                            <Circle className="w-5.5 h-5.5 text-stone-300 dark:text-stone-700 hover:text-emerald-500 hover:scale-105 transition-all" />
                          </button>
                          
                          <div className="text-right">
                            <span 
                              onClick={() => onToggleEvent(event.id, event.date)}
                              className="text-sm md:text-base font-bold block text-stone-850 dark:text-white cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400"
                            >
                              {event.title}
                            </span>
                            <div className="flex items-center gap-2 text-[11px] text-stone-450 dark:text-stone-400 mt-0.5 font-medium">
                              <span className="text-stone-600 dark:text-stone-300 font-semibold">{convertToPersianDate(event.date)}</span>
                              <span>•</span>
                              <Clock className="w-3 h-3 text-indigo-500" />
                              <span className="font-mono">{event.startTime}</span>
                              <span>•</span>
                              <span>{getCategoryLabel(event.category)}</span>
                            </div>
                          </div>
                        </div>

                        {confirmDeleteEventId === event.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteEvent(event.id);
                              setConfirmDeleteEventId(null);
                            }}
                            className="px-2.5 py-1 text-4xs font-bold text-white bg-rose-500 hover:bg-rose-600 rounded-lg active:scale-95 transition-all cursor-pointer flex items-center gap-1 shrink-0 animate-pulse"
                            title="تایید نهایی حذف"
                          >
                            <Trash2 className="w-3 h-3" />
                            تایید
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteEventId(event.id);
                              setTimeout(() => setConfirmDeleteEventId(curr => curr === event.id ? null : curr), 4000);
                            }}
                            className="p-2 text-stone-400 hover:text-rose-500 hover:bg-rose-50/55 dark:hover:bg-rose-950/20 rounded-lg active:scale-95 transition-all cursor-pointer border border-transparent hover:border-stone-200/20 dark:hover:border-white/5 shrink-0"
                            title="حذف برنامه"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}
      </div>
      </div>

    </div>
  );
}
