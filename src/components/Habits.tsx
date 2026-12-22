/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Plus, CheckCircle, Circle, Trash2, Flame, Award, Calendar, 
  ChevronLeft, ChevronRight, Activity, TrendingUp, Sparkles, Clock, Edit2, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Habit } from '../types';
import { getTodayStr, getPastDateStr } from '../utils';

interface HabitsProps {
  habits: Habit[];
  onToggleHabit: (habitId: string, date: string) => void;
  onAddHabit: (name: string, description: string, category: string, color: string, startTime?: string, endTime?: string) => void;
  onDeleteHabit: (habitId: string) => void;
  onUpdateHabit?: (habit: Habit) => void;
}

export default function Habits({
  habits,
  onToggleHabit,
  onAddHabit,
  onDeleteHabit,
  onUpdateHabit
}: HabitsProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('سلامتی');
  const [color, setColor] = useState('bg-emerald-500');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Edit Habit State
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');

  const todayStr = getTodayStr();

  const handleOpenEdit = (habit: Habit) => {
    setEditingHabit(habit);
    setEditName(habit.name);
    setEditDescription(habit.description || '');
    setEditStartTime(habit.startTime || '');
    setEditEndTime(habit.endTime || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHabit || !editName.trim()) return;
    const updated: Habit = {
      ...editingHabit,
      name: editName.trim(),
      description: editDescription.trim(),
      startTime: editStartTime || undefined,
      endTime: editEndTime || undefined,
    };
    if (onUpdateHabit) {
      onUpdateHabit(updated);
    }
    setEditingHabit(null);
  };

  // Last 7 days helper list for history checkboxes
  const last7Days = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const dateStr = d.toISOString().split('T')[0];
    const dayFa = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'narrow' }).format(d);
    return { dateStr, dayFa };
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const colors = ['bg-emerald-500', 'bg-indigo-500', 'bg-violet-500', 'bg-sky-500', 'bg-rose-500', 'bg-amber-500', 'bg-teal-500'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    onAddHabit(name, description, '', randomColor, startTime || undefined, endTime || undefined);
    setName('');
    setDescription('');
    setStartTime('');
    setEndTime('');
    setShowAddForm(false);
  };

  // Streaks calculations
  const totalStreaks = habits.reduce((sum, h) => sum + h.streak, 0);
  const bestStreak = habits.length > 0 ? Math.max(...habits.map(h => h.maxStreak)) : 0;
  const averageCompletion = habits.length > 0 
    ? Math.round(habits.reduce((acc, h) => {
        const historyDays = Object.keys(h.history).length;
        if (historyDays === 0) return acc;
        const completes = Object.values(h.history).filter(Boolean).length;
        return acc + (completes / historyDays);
      }, 0) / habits.length * 100)
    : 0;

  return (
    <div className="space-y-6 pb-12" id="habits-tab-container">
      {/* Habits Header Analytics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" id="habits-analytics-cards">
        <div className="p-4 glass-card rounded-xl flex items-center gap-3">
          <div className="p-2.5 bg-orange-100/50 dark:bg-orange-950/20 text-orange-600 dark:text-orange-400 rounded-lg border border-orange-200/20 dark:border-white/5">
            <Flame className="w-5 h-5 fill-current animate-pulse" />
          </div>
          <div>
            <span className="text-2xs text-stone-500 dark:text-stone-400 block font-semibold">مجموع زنجیره فعال عادات</span>
            <span className="text-xl font-bold font-mono text-stone-850 dark:text-white">{totalStreaks} روز</span>
          </div>
        </div>

        <div className="p-4 glass-card rounded-xl flex items-center gap-3">
          <div className="p-2.5 bg-amber-100/50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 rounded-lg border border-amber-200/20 dark:border-white/5">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <span className="text-2xs text-stone-500 dark:text-stone-400 block font-semibold">بهترین رکورد مداومت</span>
            <span className="text-xl font-bold font-mono text-stone-850 dark:text-white">{bestStreak} روز پیاپی</span>
          </div>
        </div>

        <div className="p-4 glass-card rounded-xl flex items-center gap-3">
          <div className="p-2.5 bg-emerald-100/50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 rounded-lg border border-emerald-200/20 dark:border-white/5">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <span className="text-2xs text-stone-500 dark:text-stone-400 block font-semibold">میانگین پایبندی به عادات</span>
            <span className="text-xl font-bold font-mono text-stone-850 dark:text-white">{averageCompletion}٪</span>
          </div>
        </div>
      </div>

      <div className="flex justify-between items-center glass-card p-4 rounded-xl">
        <div>
          <h2 className="text-base font-bold text-stone-850 dark:text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-500" />
            ردیاب هفتگی و مدیریت عادات
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">زنجیره عادات خود را با تیک زدن مداوم زنده نگه دارید</p>
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="px-4 py-2 glass-btn rounded-lg text-xs font-semibold cursor-pointer transition-all active:scale-95 flex items-center gap-1.5"
        >
          {showAddForm ? 'انصراف' : 'افزودن عادت جدید'}
        </button>
      </div>

      {/* CREATE NEW HABIT FORM */}
      <AnimatePresence>
        {showAddForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <form onSubmit={handleSubmit} className="glass-card p-5 rounded-xl space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">نام عادت</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثلا: پیاده‌روی سریع روزانه"
                    className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">توضیحات کوتاه</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="مثلا: نیم ساعت قبل از ناهار برای افزایش سوخت‌وساز"
                    className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4" dir="rtl">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">ساعت شروع</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 font-mono text-center cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">ساعت پایان</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 font-mono text-center cursor-pointer"
                  />
                </div>
              </div>



              <button
                type="submit"
                className="w-full py-2.5 glass-btn-primary text-sm font-semibold rounded-xl cursor-pointer shadow-md transition-all"
              >
                ذخیره عادت جدید
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HABITS LIST TABLE/GRID */}
      <div className="glass-card rounded-xl overflow-hidden" id="habits-records-table">
        <div className="p-4 bg-stone-100/50 dark:bg-white/5 border-b border-stone-200/30 dark:border-white/5 flex justify-between items-center text-xs text-stone-500 dark:text-stone-400 font-bold">
          <div className="w-1/3 text-right">عنوان عادت</div>
          <div className="w-1/2 text-center flex justify-around px-2">
            {last7Days.map((d, i) => (
              <span key={i} className="w-8 text-center" title={d.dateStr}>{d.dayFa}</span>
            ))}
          </div>
          <div className="w-1/6 text-left">عملیات</div>
        </div>

        <div className="divide-y divide-stone-200/30 dark:divide-white/5">
          {habits.length === 0 ? (
            <div className="text-center py-16 text-stone-450 dark:text-stone-500">
              هنوز هیچ عادتی اضافه نکرده‌اید.
            </div>
          ) : (
            habits.map((habit) => (
              <div key={habit.id} className="p-4 flex items-center justify-between hover:bg-white/10 dark:hover:bg-white/5 transition-colors">
                {/* Name, Category & Color */}
                <div className="w-1/3 flex items-start gap-3">
                  <div className={`w-3 h-3 rounded-full mt-1.5 flex-shrink-0 ${habit.color}`} />
                  <div className="text-right">
                    <span className="text-sm font-bold text-stone-850 dark:text-white block">{habit.name}</span>
                    {habit.description && (
                      <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-1 mt-0.5">{habit.description}</p>
                    )}
                    {(habit.startTime || habit.endTime) && (
                      <p className="text-3xs text-stone-500 dark:text-stone-400 font-mono mt-1 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-indigo-500" />
                        ساعت: {habit.startTime || '00:00'} تا {habit.endTime || '23:59'}
                      </p>
                    )}
                  </div>
                </div>

                {/* 7 Days History Toggles */}
                <div className="w-1/2 flex justify-around px-2" id={`habit-${habit.id}-history-grid`}>
                  {last7Days.map((day) => {
                    const isDone = !!habit.history[day.dateStr];
                    const isToday = day.dateStr === todayStr;
                    return (
                      <button
                        key={day.dateStr}
                        onClick={() => onToggleHabit(habit.id, day.dateStr)}
                        className="w-8 h-8 flex items-center justify-center rounded-lg transition-all focus:outline-none cursor-pointer"
                        title={isDone ? 'علامت به عنوان انجام نشده' : 'علامت به عنوان انجام شده'}
                      >
                        {isDone ? (
                          <CheckCircle className="w-5.5 h-5.5 text-emerald-500 fill-emerald-100 dark:fill-stone-900" />
                        ) : (
                          <Circle className={`w-5.5 h-5.5 hover:scale-105 transition-transform ${isToday ? 'text-indigo-400 dark:text-indigo-400 border-dashed' : 'text-stone-300 dark:text-stone-700'}`} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Edit & Delete Habit */}
                <div className="w-1/6 flex items-center justify-end gap-1.5">
                  <button
                    onClick={() => handleOpenEdit(habit)}
                    className="p-2 text-stone-400 hover:text-indigo-500 hover:bg-indigo-50/55 dark:hover:bg-indigo-950/20 rounded-lg active:scale-95 transition-all cursor-pointer border border-transparent hover:border-stone-200/20 dark:hover:border-white/5 shrink-0"
                    title="ویرایش عادت"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>

                  {confirmDeleteId === habit.id ? (
                    <button
                      onClick={() => {
                        onDeleteHabit(habit.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 py-1 text-4xs font-bold text-white bg-rose-500 hover:bg-rose-600 rounded-lg active:scale-95 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                      title="تایید نهایی حذف"
                    >
                      <Trash2 className="w-3 h-3" />
                      تایید
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setConfirmDeleteId(habit.id);
                        setTimeout(() => setConfirmDeleteId(curr => curr === habit.id ? null : curr), 4000);
                      }}
                      className="p-2 text-stone-400 hover:text-rose-500 hover:bg-rose-50/55 dark:hover:bg-rose-950/20 rounded-lg active:scale-95 transition-all cursor-pointer border border-transparent hover:border-stone-200/20 dark:hover:border-white/5 shrink-0"
                      title="حذف عادت"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* EDIT HABIT MODAL */}
      <AnimatePresence>
        {editingHabit && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setEditingHabit(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="glass-card p-6 rounded-2xl max-w-md w-full border border-stone-200/60 dark:border-white/10 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-stone-200/30 dark:border-white/10">
                <h3 className="text-base font-bold text-stone-850 dark:text-white flex items-center gap-2">
                  <Edit2 className="w-4 h-4 text-indigo-500" />
                  ویرایش عادت
                </h3>
                <button
                  onClick={() => setEditingHabit(null)}
                  className="p-1 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">نام عادت</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">توضیحات کوتاه</label>
                  <input
                    type="text"
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4" dir="rtl">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-500 dark:text-stone-400">ساعت شروع</label>
                    <input
                      type="time"
                      value={editStartTime}
                      onChange={(e) => setEditStartTime(e.target.value)}
                      className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 font-mono text-center cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-500 dark:text-stone-400">ساعت پایان</label>
                    <input
                      type="time"
                      value={editEndTime}
                      onChange={(e) => setEditEndTime(e.target.value)}
                      className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 font-mono text-center cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 glass-btn-primary text-sm font-semibold rounded-xl cursor-pointer shadow-md transition-all"
                  >
                    ذخیره تغییرات
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingHabit(null)}
                    className="px-4 py-2.5 glass-btn text-sm font-semibold rounded-xl cursor-pointer transition-all"
                  >
                    انصراف
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
