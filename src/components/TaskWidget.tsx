/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Clock,
  Edit3,
  Maximize2,
  Pin,
  PinOff,
  Plus,
  Power,
  Trash2,
  X,
} from 'lucide-react';
import { PlannerEvent } from '../types';
import {
  convertToPersianDate,
  getOverdueEvents,
  getTodayStr,
  isEventCompletedOnDate,
  isEventOccurringOnDate,
} from '../utils';
import {
  closeTaskWidgetNative,
  getAutoStartNative,
  openMainAppNative,
  setAutoStartNative,
  toggleWidgetPinNative,
} from '../lib/secureKey';

interface TaskWidgetProps {
  events: PlannerEvent[];
  onToggleEvent: (eventId: string, onDate?: string) => void;
  onAddEvent: (
    title: string,
    date: string,
    startTime: string,
    category: 'work' | 'personal' | 'health' | 'learning',
    recurring?: 'none' | 'daily' | 'weekly' | 'monthly'
  ) => void;
  onUpdateEvent: (
    eventId: string,
    updates: Partial<Pick<PlannerEvent, 'title' | 'startTime' | 'category'>>
  ) => void;
  onDeleteEvent: (eventId: string) => void;
}

const CATEGORY_LABELS: Record<'work' | 'personal' | 'health' | 'learning', { label: string; dot: string }> = {
  work: { label: 'کار', dot: 'bg-sky-400' },
  personal: { label: 'شخصی', dot: 'bg-violet-400' },
  health: { label: 'سلامتی', dot: 'bg-emerald-400' },
  learning: { label: 'یادگیری', dot: 'bg-amber-400' },
};

export default function TaskWidget({
  events,
  onToggleEvent,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
}: TaskWidgetProps) {
  const todayStr = getTodayStr();
  const [isPinned, setIsPinned] = useState(true);
  const [autoStart, setAutoStart] = useState(false);

  useEffect(() => {
    getAutoStartNative().then(setAutoStart);
  }, []);
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('09:00');
  const [newCategory, setNewCategory] = useState<'work' | 'personal' | 'health' | 'learning'>('work');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTime, setEditTime] = useState('09:00');

  const todayTasks = useMemo(() => {
    return (events || [])
      .filter((e) => isEventOccurringOnDate(e, todayStr))
      .sort((a, b) => {
        const doneA = isEventCompletedOnDate(a, todayStr) ? 1 : 0;
        const doneB = isEventCompletedOnDate(b, todayStr) ? 1 : 0;
        if (doneA !== doneB) return doneA - doneB;
        return (a.startTime || '').localeCompare(b.startTime || '');
      });
  }, [events, todayStr]);

  const overdueTasks = useMemo(
    () => getOverdueEvents(events || [], todayStr, 7),
    [events, todayStr]
  );

  const remainingCount = useMemo(
    () => todayTasks.filter((t) => !isEventCompletedOnDate(t, todayStr)).length + overdueTasks.length,
    [todayTasks, overdueTasks, todayStr]
  );

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddEvent(trimmed, todayStr, newTime || '09:00', newCategory, 'none');
    setNewTitle('');
  };

  const startEdit = (task: PlannerEvent) => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditTime(task.startTime || '09:00');
  };

  const saveEdit = (taskId: string) => {
    const trimmed = editTitle.trim();
    if (trimmed) {
      onUpdateEvent(taskId, { title: trimmed, startTime: editTime || '09:00' });
    }
    setEditingId(null);
  };

  const handleTogglePin = async () => {
    const next = await toggleWidgetPinNative();
    setIsPinned(next);
  };

  const handleToggleAutoStart = async () => {
    const next = await setAutoStartNative(!autoStart);
    setAutoStart(next);
  };

  return (
    <div
      dir="rtl"
      className="h-screen w-screen flex flex-col bg-[#0d111a]/95 text-[#e6edf3] border border-white/15 rounded-2xl overflow-hidden shadow-2xl select-none font-sans"
    >
      {/* Draggable Header */}
      <header
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
        className="flex items-center justify-between px-3.5 py-2.5 bg-[#131926]/95 border-b border-white/10 shrink-0 cursor-move"
      >
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-cyan-500/15 text-cyan-400">
            <CheckSquare className="w-4 h-4" />
          </div>
          <span className="text-xs font-bold tracking-tight">تسک‌های امروز</span>
          <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-full bg-cyan-500/20 text-cyan-300">
            {remainingCount}
          </span>
        </div>

        <div
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          className="flex items-center gap-1"
        >
          <button
            type="button"
            onClick={handleToggleAutoStart}
            title={autoStart ? 'لغو اجرای خودکار ویجت با سیستم' : 'اجرای خودکار ویجت هنگام روشن شدن سیستم'}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              autoStart
                ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                : 'text-slate-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleTogglePin}
            title={isPinned ? 'برداشتن سنجاق از روی پنجره‌ها' : 'سنجاق روی همه پنجره‌ها'}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isPinned
                ? 'bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30'
                : 'text-slate-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            {isPinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => openMainAppNative()}
            title="باز کردن پنجره اصلی پنسیو"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => closeTaskWidgetNative()}
            title="بستن ویجت"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-500/20 hover:text-rose-400 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Quick Add Form */}
      <form
        onSubmit={handleQuickAdd}
        className="p-3 border-b border-white/10 bg-[#101521]/80 space-y-2 shrink-0"
      >
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="تسک جدید برای امروز..."
            className="flex-1 bg-[#181f2e] border border-white/10 focus:border-cyan-500/60 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none"
          />
          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="p-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white transition-colors cursor-pointer"
            title="افزودن تسک"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1">
            {(Object.keys(CATEGORY_LABELS) as Array<'work' | 'personal' | 'health' | 'learning'>).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewCategory(cat)}
                  className={`px-2 py-0.5 rounded-lg border transition-colors cursor-pointer flex items-center gap-1 ${
                    newCategory === cat
                      ? 'bg-white/15 border-white/25 text-white'
                      : 'bg-transparent border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${CATEGORY_LABELS[cat].dot}`} />
                  <span>{CATEGORY_LABELS[cat].label}</span>
                </button>
              )
            )}
          </div>
          <input
            type="time"
            value={newTime}
            onChange={(e) => setNewTime(e.target.value)}
            className="bg-[#181f2e] border border-white/10 rounded-lg px-1.5 py-0.5 text-[11px] font-mono text-slate-300 outline-none"
          />
        </div>
      </form>

      {/* Task List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {todayTasks.length === 0 && overdueTasks.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 py-8 px-4">
            <CheckSquare className="w-8 h-8 mb-2 opacity-30" />
            <p className="text-xs">هیچ تسکی برای امروز ثبت نشده.</p>
            <p className="text-[11px] text-slate-600 mt-1">از کادر بالا سریع اضافه کن!</p>
          </div>
        ) : (
          <>
            {todayTasks.map((task) => {
            const done = isEventCompletedOnDate(task, todayStr);
            const catMeta = CATEGORY_LABELS[task.category || 'work'] || CATEGORY_LABELS.work;
            const isEditing = editingId === task.id;

            return (
              <div
                key={task.id}
                className={`group flex items-center gap-2 p-2.5 rounded-xl border transition-all ${
                  done
                    ? 'bg-white/[0.02] border-white/5 opacity-60'
                    : 'bg-[#151b28]/90 border-white/10 hover:border-cyan-500/30'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onToggleEvent(task.id, todayStr)}
                  className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    done
                      ? 'bg-emerald-500 border-emerald-500 text-white'
                      : 'border-slate-500 hover:border-cyan-400'
                  }`}
                >
                  {done && <Check className="w-3 h-3 stroke-[3]" />}
                </button>

                {isEditing ? (
                  <div className="flex-1 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveEdit(task.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      autoFocus
                      className="flex-1 bg-[#0d111a] border border-cyan-500/50 rounded-lg px-2 py-1 text-xs text-white outline-none"
                    />
                    <input
                      type="time"
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      className="bg-[#0d111a] border border-white/15 rounded-lg px-1.5 py-1 text-[10px] font-mono text-slate-300 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => saveEdit(task.id)}
                      className="p-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer"
                      title="ذخیره"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex-1 min-w-0">
                      <div
                        className={`text-xs font-medium truncate ${
                          done ? 'line-through text-slate-500' : 'text-slate-100'
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <span className={`w-1.5 h-1.5 rounded-full ${catMeta.dot}`} />
                          {catMeta.label}
                        </span>
                        {task.startTime && (
                          <span className="flex items-center gap-0.5 font-mono">
                            <Clock className="w-2.5 h-2.5" />
                            {task.startTime}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(task)}
                        className="p-1 rounded-lg text-slate-400 hover:bg-white/10 hover:text-cyan-300 cursor-pointer"
                        title="ویرایش"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(task.id)}
                        className="p-1 rounded-lg text-slate-400 hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                        title="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}

            {overdueTasks.length > 0 && (
              <div className="pt-2 mt-1 border-t border-rose-500/20 space-y-1.5">
                <div className="flex items-center justify-between px-1 text-[11px] font-bold text-rose-400">
                  <span className="flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    تسک‌های معوقه
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500/15 text-[10px] font-mono">
                    {overdueTasks.length}
                  </span>
                </div>
                {overdueTasks.map((task) => {
                  const catMeta = CATEGORY_LABELS[task.category || 'work'] || CATEGORY_LABELS.work;
                  return (
                    <div
                      key={`${task.id}_${task.date}`}
                      className="group flex items-center gap-2 p-2.5 rounded-xl border bg-rose-950/20 border-rose-500/25 hover:border-rose-400/50 transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleEvent(task.id, task.date)}
                        className="w-4 h-4 rounded-md border border-rose-400/70 hover:border-emerald-400 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        title="علامت به عنوان انجام‌شده"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium truncate text-slate-100">
                          {task.title}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] text-rose-300/80">
                          <span className="flex items-center gap-1">
                            <span className={`w-1.5 h-1.5 rounded-full ${catMeta.dot}`} />
                            {catMeta.label}
                          </span>
                          <span className="font-mono">{convertToPersianDate(task.date)}</span>
                          {task.startTime && (
                            <span className="flex items-center gap-0.5 font-mono">
                              <Clock className="w-2.5 h-2.5" />
                              {task.startTime}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer */}
      <footer className="px-3.5 py-2 border-t border-white/10 bg-[#0b0e16]/90 flex items-center justify-between text-[10px] text-slate-500 shrink-0">
        <span>همگام‌سازی زنده با Pensiv</span>
        <span className="font-mono">
          {todayTasks.filter((t) => isEventCompletedOnDate(t, todayStr)).length}/{todayTasks.length} انجام‌شده
        </span>
      </footer>
    </div>
  );
}
