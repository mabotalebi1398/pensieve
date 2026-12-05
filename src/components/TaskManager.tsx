/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  CheckSquare, Plus, Search, Filter, Calendar, Clock, 
  Target, AlertTriangle, CheckCircle2, Circle, ArrowLeft, ArrowRight,
  Trash2, ChevronDown, Flag, Layers, Flame, Tag, CheckCheck,
  Briefcase, User, Heart, BookOpen, LayoutGrid, Repeat, ExternalLink
} from 'lucide-react';
import { openTaskWidgetNative } from '../lib/secureKey';
import { AppState, PlannerEvent, Goal } from '../types';
import { getTodayStr, isEventOccurringOnDate, isEventCompletedOnDate, isEventCompleted, convertToPersianDate } from '../utils';

interface TaskManagerProps {
  state: AppState;
  onToggleEvent: (eventId: string, onDate?: string) => void;
  onAddEvent: (event: Omit<PlannerEvent, 'id'>) => void;
  onDeleteEvent?: (eventId: string) => void;
  onToggleGoalMilestone?: (goalId: string, milestoneId: string) => void;
}

export default function TaskManager({
  state,
  onToggleEvent,
  onAddEvent,
  onDeleteEvent,
  onToggleGoalMilestone
}: TaskManagerProps) {
  const todayStr = getTodayStr();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);

  // New task form state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDate, setNewTaskDate] = useState(todayStr);
  const [newTaskTime, setNewTaskTime] = useState('09:00');
  const [newTaskCategory, setNewTaskCategory] = useState<'work' | 'personal' | 'health' | 'learning'>('work');
  const [newTaskRecurring, setNewTaskRecurring] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none');

  // Categorize Tasks into 4 dynamic Kanban lanes
  const lanes = useMemo(() => {
    const events = state.events || [];
    const goals = state.goals || [];

    // Filter by search & category
    const filterFn = (itemTitle: string, itemCategory: string) => {
      const matchSearch = itemTitle.toLowerCase().includes(searchQuery.toLowerCase());
      const matchCat = selectedCategory === 'all' || itemCategory === selectedCategory;
      return matchSearch && matchCat;
    };

    // 1. Overdue: Single (non-recurring) events where date < todayStr and not completed
    const overdueEvents = events.filter(e => {
      const isRecurring = Boolean(e.recurring && e.recurring !== 'none');
      if (isRecurring) return false; // Recurring tasks are scheduled routines, not overdue debt
      if (e.date >= todayStr) return false;
      const done = isEventCompletedOnDate(e, e.date) || e.completed;
      return !done && filterFn(e.title, e.category);
    });

    // 2. Today: Scheduled for today and not completed
    const todayEvents = events.filter(e => {
      const occursToday = isEventOccurringOnDate(e, todayStr);
      const done = isEventCompletedOnDate(e, todayStr);
      return occursToday && !done && filterFn(e.title, e.category);
    });

    // 3. In Progress / Goal Milestones & Future:
    // Future planner tasks (date > todayStr) OR active goal milestones
    const futureEvents = events.filter(e => {
      const isRecurring = Boolean(e.recurring && e.recurring !== 'none');
      if (isRecurring) {
        return e.date > todayStr && filterFn(e.title, e.category);
      }
      return e.date > todayStr && !isEventCompleted(e, e.date) && filterFn(e.title, e.category);
    });

    const activeMilestones: {
      id: string;
      title: string;
      goalId: string;
      goalTitle: string;
      completed: boolean;
      category: string;
    }[] = [];

    goals.forEach(g => {
      if (g.status !== 'completed' && g.milestones) {
        g.milestones.forEach(m => {
          if (!m.completed && filterFn(m.title, g.category)) {
            activeMilestones.push({
              id: m.id,
              title: m.title,
              goalId: g.id,
              goalTitle: g.title,
              completed: m.completed,
              category: g.category
            });
          }
        });
      }
    });

    // 4. Completed: Completed today (for recurring & today's events) or completed non-recurring
    const completedEvents = events.filter(e => {
      const isRecurring = Boolean(e.recurring && e.recurring !== 'none');
      if (isRecurring) {
        return isEventOccurringOnDate(e, todayStr) && isEventCompletedOnDate(e, todayStr) && filterFn(e.title, e.category);
      }
      const done = isEventCompleted(e, e.date);
      return done && filterFn(e.title, e.category);
    });

    return {
      overdue: overdueEvents,
      today: todayEvents,
      inProgress: { futureEvents, activeMilestones },
      completed: completedEvents
    };
  }, [state.events, state.goals, todayStr, searchQuery, selectedCategory]);

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;

    onAddEvent({
      title: newTaskTitle.trim(),
      date: newTaskDate || todayStr,
      startTime: newTaskTime || '09:00',
      category: newTaskCategory,
      completed: false,
      recurring: newTaskRecurring,
      color: newTaskCategory === 'work' ? '#6366f1' : newTaskCategory === 'health' ? '#10b981' : '#f59e0b'
    });

    setNewTaskTitle('');
    setIsAddTaskOpen(false);
  };

  const totalTasksCount = (state.events?.length || 0);
  const overdueCount = lanes.overdue.length;
  const todayCount = lanes.today.length;
  const completedCount = lanes.completed.length;

  return (
    <div className="space-y-6 pb-12 animate-fade-in" id="task-manager-dashboard">
      {/* HEADER WITH STATS */}
      <div className="glass-card p-6 rounded-2xl border border-stone-200/60 dark:border-white/10">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-stone-200/60 dark:border-white/10">
          <div>
            <h1 className="text-xl md:text-2xl font-black text-stone-900 dark:text-stone-100 flex items-center gap-2.5">
              <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl">
                <CheckSquare className="w-5 h-5" />
              </div>
              داشبورد مدیریت تسک‌ها و وظایف
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
              هماهنگ و یکپارچه با تقویم پلنر روزانه، ماتریس وظایف و گام‌های اهداف
            </p>
          </div>

          <div className="flex items-center gap-2">
            {typeof window !== 'undefined' && window.pensivSecure?.openTaskWidget && (
              <button
                onClick={() => openTaskWidgetNative()}
                className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-white/10 dark:hover:bg-white/15 text-stone-700 dark:text-stone-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                title="باز کردن ویجت شناور تسک‌ها روی دسکتاپ"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>ویجت دسکتاپ</span>
              </button>
            )}
            <button
              onClick={() => setIsAddTaskOpen(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>تسک جدید</span>
            </button>
          </div>
        </div>

        {/* 4 Summary Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6">
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
            <div className="text-xs font-medium text-rose-600 dark:text-rose-400">معوقه و نیازمند اقدام</div>
            <div className="text-xl font-mono font-bold text-rose-600 dark:text-rose-400 mt-1">
              {overdueCount} <span className="text-xs font-sans">تسک</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
            <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">تسک‌های امروز</div>
            <div className="text-xl font-mono font-bold text-indigo-600 dark:text-indigo-400 mt-1">
              {todayCount} <span className="text-xs font-sans">تسک</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
            <div className="text-xs font-medium text-amber-600 dark:text-amber-400">گام‌های اهداف و آینده</div>
            <div className="text-xl font-mono font-bold text-amber-600 dark:text-amber-400 mt-1">
              {lanes.inProgress.futureEvents.length + lanes.inProgress.activeMilestones.length} <span className="text-xs font-sans">مورد</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
            <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">انجام‌شده‌ها</div>
            <div className="text-xl font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {completedCount} <span className="text-xs font-sans">تسک</span>
            </div>
          </div>
        </div>
      </div>

      {/* FILTER & SEARCH BAR */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'همه دسته‌ها', icon: LayoutGrid },
            { id: 'work', label: 'کاری', icon: Briefcase },
            { id: 'personal', label: 'شخصی', icon: User },
            { id: 'health', label: 'سلامتی', icon: Heart },
            { id: 'learning', label: 'یادگیری', icon: BookOpen }
          ].map(cat => {
            const IconComponent = cat.icon;
            const isSelected = selectedCategory === cat.id;

            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'bg-white shadow-xs font-black'
                    : 'bg-stone-200/50 dark:bg-stone-900/50 text-stone-600 dark:text-stone-300 hover:bg-stone-200'
                }`}
                style={isSelected ? { color: '#132E35', backgroundColor: '#FFFFFF' } : undefined}
              >
                <IconComponent className="w-3.5 h-3.5" style={isSelected ? { color: '#132E35' } : undefined} />
                <span style={isSelected ? { color: '#132E35' } : undefined}>{cat.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی تسک یا هدف..."
            className="w-full pr-9 pl-3 py-1.5 text-xs rounded-xl glass-input bg-white/50 dark:bg-stone-900/50 border border-stone-200/70 dark:border-white/10 text-stone-850 dark:text-stone-100 focus:outline-none"
          />
        </div>
      </div>

      {/* 4 KANBAN LANES */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
        {/* LANE 1: OVERDUE */}
        <div className="flex flex-col rounded-2xl glass-card border border-rose-500/20 p-3 min-h-[460px]">
          <div className="flex items-center justify-between pb-3 mb-2 border-b border-stone-200/50 dark:border-white/5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              <span className="text-xs font-bold text-rose-600 dark:text-rose-400">معوقه و انجام‌نشده</span>
            </div>
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-rose-500/15 text-rose-500 font-bold">
              {lanes.overdue.length}
            </span>
          </div>

          <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[600px] pr-0.5">
            {lanes.overdue.length === 0 ? (
              <div className="py-12 text-center text-[11px] text-stone-400 border border-dashed border-stone-300/40 dark:border-white/5 rounded-xl">
                هیچ تسک معوقه‌ای وجود ندارد 🎉
              </div>
            ) : (
              lanes.overdue.map(event => (
                <div
                  key={event.id}
                  className="p-3 rounded-xl bg-white/80 dark:bg-stone-900/80 border border-rose-500/30 hover:border-rose-500/50 transition-all shadow-xs group"
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      onClick={() => onToggleEvent(event.id, event.date)}
                      className="mt-0.5 text-stone-400 hover:text-emerald-500 transition-colors shrink-0 cursor-pointer"
                      title="علامت به عنوان انجام‌شده"
                    >
                      <Circle className="w-4 h-4" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-stone-900 dark:text-stone-100 line-clamp-2">
                        {event.title}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 text-[10px] text-stone-500 dark:text-stone-400 font-mono">
                        <span className="text-rose-500 font-bold">تاریخ: {convertToPersianDate(event.date)}</span>
                        <span>•</span>
                        <span>ساعت: {event.startTime}</span>
                      </div>
                    </div>
                  </div>
                  {onDeleteEvent && (
                    <div className="mt-2 pt-2 border-t border-stone-200/40 dark:border-white/5 flex justify-end">
                      <button
                        onClick={() => onDeleteEvent(event.id)}
                        className="text-stone-400 hover:text-rose-500 p-1"
                        title="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* LANE 2: TODAY */}
        <div className="flex flex-col rounded-2xl glass-card border border-indigo-500/20 p-3 min-h-[460px]">
          <div className="flex items-center justify-between pb-3 mb-2 border-b border-stone-200/50 dark:border-white/5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">برنامه امروز</span>
            </div>
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-500 font-bold">
              {lanes.today.length}
            </span>
          </div>

          <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[600px] pr-0.5">
            {lanes.today.length === 0 ? (
              <div className="py-12 text-center text-[11px] text-stone-400 border border-dashed border-stone-300/40 dark:border-white/5 rounded-xl">
                برنامه‌ای برای امروز باقی نمانده است
              </div>
            ) : (
              lanes.today.map(event => (
                <div
                  key={event.id}
                  className="p-3 rounded-xl bg-white/80 dark:bg-stone-900/80 border border-stone-200/70 dark:border-white/10 hover:border-indigo-500/40 transition-all shadow-xs group"
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      onClick={() => onToggleEvent(event.id, todayStr)}
                      className="mt-0.5 text-stone-400 hover:text-emerald-500 transition-colors shrink-0 cursor-pointer"
                      title="علامت به عنوان انجام‌شده"
                    >
                      <Circle className="w-4 h-4" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-stone-900 dark:text-stone-100 line-clamp-2">
                        {event.title}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 text-[10px] text-stone-500 dark:text-stone-400 font-mono">
                        <span>ساعت: {event.startTime}</span>
                        {event.recurring && event.recurring !== 'none' && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-500 font-bold text-[10px] flex items-center gap-1">
                            <Repeat className="w-3 h-3" />
                            {event.recurring === 'daily' && 'تکرار روزانه'}
                            {event.recurring === 'weekly' && 'تکرار هفتگی'}
                            {event.recurring === 'monthly' && 'تکرار ماهانه'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* LANE 3: IN PROGRESS / GOAL MILESTONES & FUTURE */}
        <div className="flex flex-col rounded-2xl glass-card border border-amber-500/20 p-3 min-h-[460px]">
          <div className="flex items-center justify-between pb-3 mb-2 border-b border-stone-200/50 dark:border-white/5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">گام‌های اهداف و آینده</span>
            </div>
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-500 font-bold">
              {lanes.inProgress.futureEvents.length + lanes.inProgress.activeMilestones.length}
            </span>
          </div>

          <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[600px] pr-0.5">
            {/* Active Goal Milestones */}
            {lanes.inProgress.activeMilestones.map(m => (
              <div
                key={m.id}
                className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/25 hover:border-amber-500/40 transition-all shadow-xs"
              >
                <div className="flex items-start gap-2.5">
                  <button
                    onClick={() => onToggleGoalMilestone && onToggleGoalMilestone(m.goalId, m.id)}
                    className="mt-0.5 text-amber-500 hover:text-emerald-500 transition-colors shrink-0 cursor-pointer"
                    title="تکمیل این گام از هدف"
                  >
                    <Circle className="w-4 h-4" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                      <Target className="w-3 h-3" />
                      <span className="truncate">{m.goalTitle}</span>
                    </div>
                    <div className="text-xs font-bold text-stone-900 dark:text-stone-100 mt-1">
                      {m.title}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {/* Future Events */}
            {lanes.inProgress.futureEvents.map(event => (
              <div
                key={event.id}
                className="p-3 rounded-xl bg-white/80 dark:bg-stone-900/80 border border-stone-200/70 dark:border-white/10 hover:border-amber-500/40 transition-all shadow-xs"
              >
                <div className="flex items-start gap-2.5">
                  <button
                    onClick={() => onToggleEvent(event.id, event.date)}
                    className="mt-0.5 text-stone-400 hover:text-emerald-500 transition-colors shrink-0 cursor-pointer"
                    title="تکمیل زودهنگام"
                  >
                    <Circle className="w-4 h-4" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-stone-900 dark:text-stone-100 line-clamp-2">
                      {event.title}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-[10px] text-stone-500 dark:text-stone-400 font-mono">
                      <span>{convertToPersianDate(event.date)}</span>
                      <span>ساعت: {event.startTime}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {lanes.inProgress.activeMilestones.length === 0 && lanes.inProgress.futureEvents.length === 0 && (
              <div className="py-12 text-center text-[11px] text-stone-400 border border-dashed border-stone-300/40 dark:border-white/5 rounded-xl">
                تسک آتی یا گام فعالی ثبت نشده است
              </div>
            )}
          </div>
        </div>

        {/* LANE 4: COMPLETED */}
        <div className="flex flex-col rounded-2xl glass-card border border-emerald-500/20 p-3 min-h-[460px]">
          <div className="flex items-center justify-between pb-3 mb-2 border-b border-stone-200/50 dark:border-white/5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">انجام‌شده‌ها</span>
            </div>
            <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500 font-bold">
              {lanes.completed.length}
            </span>
          </div>

          <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[600px] pr-0.5">
            {lanes.completed.length === 0 ? (
              <div className="py-12 text-center text-[11px] text-stone-400 border border-dashed border-stone-300/40 dark:border-white/5 rounded-xl">
                هنوز تسکی تکمیل نشده است
              </div>
            ) : (
              lanes.completed.map(event => {
                const isRecurring = Boolean(event.recurring && event.recurring !== 'none');
                return (
                  <div
                    key={event.id}
                    className="p-3 rounded-xl bg-white/40 dark:bg-white/5 border border-stone-200/50 dark:border-white/5 opacity-70 hover:opacity-100 transition-opacity"
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        onClick={() => onToggleEvent(event.id, isRecurring ? todayStr : event.date)}
                        className="mt-0.5 text-emerald-500 hover:text-stone-400 transition-colors shrink-0 cursor-pointer"
                        title="بازگردانی به حالت انجام نشده"
                      >
                        <CheckCircle2 className="w-4 h-4 fill-emerald-500/20" />
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-stone-500 line-through">
                          {event.title}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[10px] text-stone-400 font-mono">
                          <span>انجام‌شده</span>
                          <span>•</span>
                          <span>{isRecurring ? 'امروز' : convertToPersianDate(event.date)}</span>
                          {isRecurring && (
                            <span className="text-emerald-500 font-bold">
                              ({event.recurring === 'daily' ? 'روزانه' : event.recurring === 'weekly' ? 'هفتگی' : 'ماهانه'})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* MODAL: ADD TASK */}
      {isAddTaskOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="modal-card rounded-2xl max-w-md w-full p-6 animate-scale-in">
            <h3 className="text-base font-bold pb-3 border-b border-stone-200 dark:border-stone-800">
              ثبت تسک و وظیفه جدید در تقویم
            </h3>

            <form onSubmit={handleCreateTask} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-bold mb-1">عنوان وظیفه *</label>
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={e => setNewTaskTitle(e.target.value)}
                  placeholder="مثال: پیگیری فاکتور شرکت پایا"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">تاریخ انجام</label>
                  <input
                    type="date"
                    required
                    value={newTaskDate}
                    onChange={e => setNewTaskDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">ساعت شروع</label>
                  <input
                    type="time"
                    value={newTaskTime}
                    onChange={e => setNewTaskTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">دسته‌بندی</label>
                  <select
                    value={newTaskCategory}
                    onChange={e => setNewTaskCategory(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  >
                    <option value="work">کاری</option>
                    <option value="personal">شخصی</option>
                    <option value="health">سلامتی</option>
                    <option value="learning">یادگیری</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">دوره تکرار</label>
                  <select
                    value={newTaskRecurring}
                    onChange={e => setNewTaskRecurring(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  >
                    <option value="none">بدون تکرار</option>
                    <option value="daily">روزانه</option>
                    <option value="weekly">هفتگی</option>
                    <option value="monthly">ماهانه</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsAddTaskOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 shadow-md"
                >
                  ثبت در تقویم و پلنر
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
