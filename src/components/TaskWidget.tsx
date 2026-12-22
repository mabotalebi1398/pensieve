/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  GripHorizontal,
  Maximize2,
  Pause,
  Pin,
  PinOff,
  Play,
  Plus,
  RotateCcw,
  StickyNote,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { Note, PlannerEvent } from '../types';
import {
  convertToPersianDate,
  getOverdueEvents,
  getTodayStr,
  isEventCompletedOnDate,
  isEventOccurringOnDate,
} from '../utils';
import {
  dragDockEndNative,
  dragDockMoveNative,
  getDockConfigNative,
  openMainAppNative,
  setDockExpandedNative,
} from '../lib/secureKey';

export interface TaskWidgetProps {
  events: PlannerEvent[];
  notes: Note[];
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
  onAddNote: (note: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>) => void;
}

type DockTab = 'tasks' | 'notes' | 'focus';

const CATEGORY_LABELS: Record<'work' | 'personal' | 'health' | 'learning', { label: string; dot: string }> = {
  work: { label: 'کار', dot: 'bg-sky-400' },
  personal: { label: 'شخصی', dot: 'bg-violet-400' },
  health: { label: 'سلامتی', dot: 'bg-emerald-400' },
  learning: { label: 'یادگیری', dot: 'bg-amber-400' },
};

const FOCUS_PRESETS = [
  { id: '25', label: '۲۵ دقیقه', seconds: 25 * 60 },
  { id: '15', label: '۱۵ دقیقه', seconds: 15 * 60 },
  { id: '5', label: '۵ استراحت', seconds: 5 * 60 },
] as const;

export default function TaskWidget({
  events,
  notes,
  onToggleEvent,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  onAddNote,
}: TaskWidgetProps) {
  const todayStr = getTodayStr();
  const [side, setSide] = useState<'left' | 'right'>('right');
  const [isExpanded, setIsExpanded] = useState(false);
  const [isMorphedOpen, setIsMorphedOpen] = useState(false);
  const [pillTopOffset, setPillTopOffset] = useState(15);
  const [isPinned, setIsPinned] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('tasks');
  const [isDragging, setIsDragging] = useState(false);

  const quickTaskInputRef = useRef<HTMLInputElement | null>(null);
  const quickNoteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeAnimTimerRef = useRef<number | null>(null);

  // Tasks state
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('09:00');
  const [newCategory, setNewCategory] = useState<'work' | 'personal' | 'health' | 'learning'>('work');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTime, setEditTime] = useState('09:00');

  // Quick Note state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteSavedFlash, setNoteSavedFlash] = useState(false);

  // Focus Timer state
  const [focusPresetSeconds, setFocusPresetSeconds] = useState(25 * 60);
  const [focusSecondsLeft, setFocusSecondsLeft] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  useEffect(() => {
    getDockConfigNative().then((cfg) => {
      setSide(cfg.side);
      if (typeof cfg.pillTopOffset === 'number') setPillTopOffset(cfg.pillTopOffset);
      const exp = Boolean(cfg.expanded);
      setIsExpanded(exp);
      setIsMorphedOpen(exp);
    });
  }, []);

  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      setFocusSecondsLeft((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning]);

  const expandDock = useCallback(
    async (focusTarget?: 'task' | 'note') => {
      if (closeAnimTimerRef.current !== null) {
        window.clearTimeout(closeAnimTimerRef.current);
        closeAnimTimerRef.current = null;
      }
      if (!isExpanded) {
        setIsExpanded(true);
        setIsMorphedOpen(false);
        const res = await setDockExpandedNative(true);
        setSide(res.side);
        if (typeof res.pillTopOffset === 'number') setPillTopOffset(res.pillTopOffset);
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => setIsMorphedOpen(true));
        });
      } else {
        setIsMorphedOpen(true);
      }
      if (focusTarget === 'task') {
        setActiveTab('tasks');
        window.setTimeout(() => quickTaskInputRef.current?.focus(), 260);
      } else if (focusTarget === 'note') {
        setActiveTab('notes');
        window.setTimeout(() => quickNoteInputRef.current?.focus(), 260);
      }
    },
    [isExpanded]
  );

  const collapseDock = useCallback(async () => {
    if (!isExpanded) return;
    setIsMorphedOpen(false);
    if (closeAnimTimerRef.current !== null) {
      window.clearTimeout(closeAnimTimerRef.current);
    }
    closeAnimTimerRef.current = window.setTimeout(async () => {
      closeAnimTimerRef.current = null;
      setIsExpanded(false);
      const res = await setDockExpandedNative(false);
      setSide(res.side);
    }, 300);
  }, [isExpanded]);

  useEffect(() => {
    const handleWindowBlur = () => {
      if (isExpanded && !isPinned && !isDragging) {
        collapseDock();
      }
    };
    window.addEventListener('blur', handleWindowBlur);
    return () => window.removeEventListener('blur', handleWindowBlur);
  }, [isExpanded, isPinned, isDragging, collapseDock]);

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    const offsetY = e.clientY;

    const onPointerMove = (ev: PointerEvent) => {
      dragDockMoveNative({
        screenX: ev.screenX,
        screenY: ev.screenY,
        offsetY,
      });
    };

    const onPointerUp = async (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      const res = await dragDockEndNative({
        screenX: ev.screenX,
        screenY: ev.screenY,
        offsetY,
      });
      setSide(res.side);
      setIsDragging(false);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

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

  const recentNotes = useMemo(() => (notes || []).slice(0, 6), [notes]);

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddEvent(trimmed, todayStr, newTime || '09:00', newCategory, 'none');
    setNewTitle('');
  };

  const handleQuickAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const body = noteContent.trim();
    const title = noteTitle.trim() || 'یادداشت سریع داک';
    if (!body) return;
    onAddNote({
      title,
      content: body,
      category: 'سریع',
      tags: ['داک'],
      pinned: false,
    });
    setNoteTitle('');
    setNoteContent('');
    setNoteSavedFlash(true);
    window.setTimeout(() => setNoteSavedFlash(false), 1800);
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

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const focusProgress = focusPresetSeconds > 0
    ? Math.round(((focusPresetSeconds - focusSecondsLeft) / focusPresetSeconds) * 100)
    : 0;

  // COLLAPSED EDGE DOCK (OpenBot-inspired edge pill + curved handle)
  if (!isExpanded) {
    const isRight = side === 'right';
    return (
      <div
        className={`w-screen h-screen bg-transparent flex flex-col justify-center select-none overflow-hidden ${
          isRight ? 'items-end' : 'items-start'
        }`}
        dir="ltr"
      >
        <div
          className={`flex flex-col ${isRight ? 'items-end' : 'items-start'}`}
        >
          {/* Main Edge Pill */}
          <div
            className={`relative bg-[#0b0d12] border border-white/15 px-2 py-2.5 flex flex-col items-center gap-2.5 transition-all duration-200 ease-out ${
              isRight
                ? 'rounded-l-[22px] border-r-0 pr-2.5 pl-2'
                : 'rounded-r-[22px] border-l-0 pl-2.5 pr-2'
            }`}
          >
            {/* Purple Glowing Pensiv Icon */}
            <button
              type="button"
              onClick={() => expandDock()}
              title="باز کردن داک پنسیو"
              className="relative w-10 h-10 rounded-full bg-gradient-to-br from-[#8b5cf6] via-[#7c3aed] to-[#6d28d9] flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            >
              <Brain className="w-5 h-5" />
              {remainingCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#161b22] border border-[#8b5cf6]/60 text-[10px] font-bold text-[#e9d5ff] flex items-center justify-center">
                  {remainingCount > 9 ? '9+' : remainingCount}
                </span>
              )}
              {focusRunning && (
                <span className="absolute -bottom-0.5 -left-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0b0d12] animate-pulse" />
              )}
            </button>

            {/* Quick Add (+) Button */}
            <button
              type="button"
              onClick={() => expandDock(activeTab === 'notes' ? 'note' : 'task')}
              title="افزودن سریع تسک یا یادداشت"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#94a3b8] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Curved Drag Handle underneath */}
          <div
            onPointerDown={startDrag}
            title="بکشید تا داک را جابجا کنید یا به لبه چپ/راست بچسبانید"
            className="mt-1 py-1 cursor-grab active:cursor-grabbing group flex items-center justify-center"
          >
            <svg
              width="34"
              height="18"
              viewBox="0 0 34 18"
              fill="none"
              className={`transition-transform duration-150 group-hover:scale-110 ${
                isRight ? '' : '-scale-x-100'
              }`}
            >
              <path
                d="M4 3C18 3 27 8 31 15"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinecap="round"
                className="text-[#0b0d12] group-hover:text-[#8b5cf6] transition-colors"
              />
            </svg>
          </div>
        </div>
      </div>
    );
  }

  // EXPANDED COMBINED DOCK PANEL (Morphs smoothly with spring curve from exact pill Y position)
  const isRight = side === 'right';
  return (
    <div
      className="relative w-screen h-screen bg-transparent select-none overflow-hidden"
      dir="ltr"
    >
      <div
        ref={panelRef}
        dir="rtl"
        style={{
          top: isMorphedOpen ? 6 : pillTopOffset,
          width: isMorphedOpen ? 412 : 58,
          height: isMorphedOpen ? 'calc(100vh - 12px)' : 106,
          right: isRight ? 0 : 'auto',
          left: isRight ? 'auto' : 0,
          transition:
            'top 320ms cubic-bezier(0.34, 1.35, 0.64, 1), width 320ms cubic-bezier(0.34, 1.35, 0.64, 1), height 320ms cubic-bezier(0.34, 1.35, 0.64, 1), border-radius 280ms ease-out',
        }}
        className={`absolute bg-[#0d1117] border border-[#2a3140] flex flex-col overflow-hidden text-[#e6edf3] ${
          isRight ? 'border-r-0' : 'border-l-0'
        } ${
          isMorphedOpen
            ? isRight ? 'rounded-l-3xl rounded-r-none' : 'rounded-r-3xl rounded-l-none'
            : isRight ? 'rounded-l-[22px] rounded-r-none' : 'rounded-r-[22px] rounded-l-none'
        }`}
      >
        {/* Collapsed Pill Ghost Overlay during Morph */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center gap-2.5 pointer-events-none transition-opacity duration-150 ${
            isMorphedOpen ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#8b5cf6] via-[#7c3aed] to-[#6d28d9] flex items-center justify-center text-white">
            <Brain className="w-5 h-5" />
          </div>
          <div className="w-8 h-8 rounded-full flex items-center justify-center text-[#94a3b8]">
            <Plus className="w-4 h-4" />
          </div>
        </div>

        {/* Expanded Panel Content */}
        <div
          className={`flex flex-col w-[412px] shrink-0 h-full min-h-0 transition-opacity duration-150 ${
            isMorphedOpen ? 'opacity-100 delay-100' : 'opacity-0 pointer-events-none'
          }`}
        >
        {/* Top Header */}
        <div className="px-3.5 py-3 bg-[#131823]/95 border-b border-[#232a38] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#8b5cf6] to-[#6d28d9] flex items-center justify-center text-white shadow-[0_0_12px_rgba(124,58,237,0.45)] shrink-0">
              <Brain className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-black text-white truncate flex items-center gap-1.5">
                <span>داک پنسیو</span>
                {focusRunning && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono">
                    {formatTimer(focusSecondsLeft)}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-[#8b949e] truncate">
                {convertToPersianDate(todayStr)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Drag Handle inside header */}
            <button
              type="button"
              onPointerDown={startDrag}
              title="کشیدن برای جابجایی و اسنپ به لبه چپ یا راست"
              className="p-1.5 rounded-lg text-[#8b949e] hover:text-[#a78bfa] hover:bg-white/5 cursor-grab active:cursor-grabbing transition-colors"
            >
              <GripHorizontal className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsPinned((p) => !p)}
              title={isPinned ? 'برداشتن پین (جمع شدن خودکار با خروج موس)' : 'پین کردن پنل (باز ماندن)'}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                isPinned
                  ? 'bg-[#7c3aed]/25 text-[#c4b5fd] border border-[#8b5cf6]/40'
                  : 'text-[#8b949e] hover:text-white hover:bg-white/5'
              }`}
            >
              {isPinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => openMainAppNative()}
              title="باز کردن پنجره اصلی پنسیو"
              className="p-1.5 rounded-lg text-[#8b949e] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPinned(false);
                collapseDock();
              }}
              title="جمع کردن داک"
              className="p-1.5 rounded-lg text-[#8b949e] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              {isRight ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* 3-Tab Switcher */}
        <div className="px-3 pt-2.5 pb-2 border-b border-[#1d2330] bg-[#10141d] grid grid-cols-3 gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('tasks')}
            className={`py-1.5 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'tasks'
                ? 'bg-[#7c3aed]/20 text-[#d8b4fe] border border-[#8b5cf6]/40'
                : 'text-[#8b949e] hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>تسک‌ها</span>
            {remainingCount > 0 && (
              <span className="px-1.5 rounded-full bg-[#8b5cf6]/30 text-[10px] text-white">
                {remainingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notes')}
            className={`py-1.5 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'notes'
                ? 'bg-[#7c3aed]/20 text-[#d8b4fe] border border-[#8b5cf6]/40'
                : 'text-[#8b949e] hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>یادداشت</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('focus')}
            className={`py-1.5 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'focus'
                ? 'bg-[#7c3aed]/20 text-[#d8b4fe] border border-[#8b5cf6]/40'
                : 'text-[#8b949e] hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            <span>فوکوس</span>
          </button>
        </div>

        {/* TAB 1: TASKS */}
        {activeTab === 'tasks' && (
          <>
            <form
              onSubmit={handleQuickAddTask}
              className="p-3 bg-[#111620] border-b border-[#1d2330] space-y-2 shrink-0"
            >
              <div className="flex items-center gap-1.5">
                <input
                  ref={quickTaskInputRef}
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="افزودن سریع تسک برای امروز..."
                  className="flex-1 bg-[#171d2a] border border-[#2a3244] focus:border-[#8b5cf6] rounded-xl px-3 py-1.5 text-xs text-white placeholder-[#6b7280] outline-none"
                />
                <button
                  type="submit"
                  className="p-2 bg-[#7c3aed] hover:bg-[#6d28d9] text-white rounded-xl transition-colors cursor-pointer shrink-0"
                  title="افزودن"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1 flex-wrap">
                  {(Object.keys(CATEGORY_LABELS) as Array<keyof typeof CATEGORY_LABELS>).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setNewCategory(cat)}
                      className={`px-2 py-0.5 rounded-lg flex items-center gap-1 border cursor-pointer transition-colors ${
                        newCategory === cat
                          ? 'bg-[#1f2636] border-[#8b5cf6] text-white'
                          : 'border-transparent text-[#8b949e] hover:text-white'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${CATEGORY_LABELS[cat].dot}`} />
                      {CATEGORY_LABELS[cat].label}
                    </button>
                  ))}
                </div>
                <input
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="bg-[#171d2a] border border-[#2a3244] rounded-lg px-2 py-0.5 text-[11px] font-mono text-[#c9d1d9] outline-none"
                />
              </div>
            </form>

            <div className="flex-1 overflow-y-auto p-3 space-y-2 no-scrollbar">
              {overdueTasks.length > 0 && (
                <div className="space-y-1.5 mb-2.5">
                  <div className="text-[11px] font-bold text-amber-400 flex items-center gap-1.5 px-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    تسک‌های معوق ({overdueTasks.length})
                  </div>
                  {overdueTasks.map((task) => (
                    <div
                      key={`ov-${task.id}-${task.date}`}
                      className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 group"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleEvent(task.id, task.date)}
                        className="w-4 h-4 rounded border border-amber-400/70 hover:bg-amber-400/20 flex items-center justify-center shrink-0 cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-medium text-white truncate">{task.title}</div>
                        <div className="text-[10px] text-amber-300/80">
                          {convertToPersianDate(task.date)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {todayTasks.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#6b7280] space-y-1.5">
                  <CheckSquare className="w-7 h-7 mx-auto text-[#30363d]" />
                  <div>برای امروز تسکی ثبت نشده</div>
                </div>
              ) : (
                todayTasks.map((task) => {
                  const done = isEventCompletedOnDate(task, todayStr);
                  const isEditing = editingId === task.id;
                  const catInfo = CATEGORY_LABELS[task.category || 'work'] || CATEGORY_LABELS.work;

                  return (
                    <div
                      key={task.id}
                      className={`p-2.5 rounded-xl border transition-all group ${
                        done
                          ? 'bg-[#11151d]/60 border-[#1b212d] opacity-65'
                          : 'bg-[#151a24] border-[#252c3b] hover:border-[#3b465c]'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveEdit(task.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            className="w-full bg-[#0d1117] border border-[#8b5cf6] rounded-lg px-2.5 py-1 text-xs text-white outline-none"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="time"
                              value={editTime}
                              onChange={(e) => setEditTime(e.target.value)}
                              className="bg-[#0d1117] border border-[#2a3244] rounded-lg px-2 py-0.5 text-[11px] font-mono text-[#c9d1d9]"
                            />
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => saveEdit(task.id)}
                                className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md text-[11px] cursor-pointer"
                              >
                                ذخیره
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="p-1 text-[#8b949e] hover:text-white cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => onToggleEvent(task.id, todayStr)}
                            className={`w-4 h-4 rounded flex items-center justify-center border transition-colors shrink-0 cursor-pointer ${
                              done
                                ? 'bg-emerald-600 border-emerald-500 text-white'
                                : 'border-[#4b5563] hover:border-[#8b5cf6]'
                            }`}
                          >
                            {done && <Check className="w-3 h-3" />}
                          </button>

                          <div className="flex-1 min-w-0">
                            <div
                              className={`text-xs font-medium truncate ${
                                done ? 'line-through text-[#6b7280]' : 'text-[#f0f3f6]'
                              }`}
                            >
                              {task.title}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 text-[10px] text-[#8b949e]">
                              <span className="flex items-center gap-1">
                                <span className={`w-1.5 h-1.5 rounded-full ${catInfo.dot}`} />
                                {catInfo.label}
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
                              className="p-1 rounded text-[#8b949e] hover:text-[#a78bfa] cursor-pointer"
                              title="ویرایش"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteEvent(task.id)}
                              className="p-1 rounded text-[#8b949e] hover:text-rose-400 cursor-pointer"
                              title="حذف"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {/* TAB 2: QUICK NOTES */}
        {activeTab === 'notes' && (
          <div className="flex-1 flex flex-col min-h-0">
            <form
              onSubmit={handleQuickAddNote}
              className="p-3 bg-[#111620] border-b border-[#1d2330] space-y-2 shrink-0"
            >
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="عنوان یادداشت (اختیاری)..."
                className="w-full bg-[#171d2a] border border-[#2a3244] focus:border-[#8b5cf6] rounded-xl px-3 py-1.5 text-xs text-white placeholder-[#6b7280] outline-none"
              />
              <textarea
                ref={quickNoteInputRef}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                rows={3}
                placeholder="ایده، نکته یا یادداشت سریع خود را بنویسید..."
                className="w-full bg-[#171d2a] border border-[#2a3244] focus:border-[#8b5cf6] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6b7280] outline-none resize-none"
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-emerald-400 font-bold">
                  {noteSavedFlash ? '✓ در نوت‌های پنسیو ذخیره شد' : ''}
                </span>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-[#7c3aed] hover:bg-[#6d28d9] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  ذخیره یادداشت
                </button>
              </div>
            </form>

            <div className="flex-1 overflow-y-auto p-3 space-y-2 no-scrollbar">
              {recentNotes.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#6b7280] space-y-1.5">
                  <StickyNote className="w-7 h-7 mx-auto text-[#30363d]" />
                  <div>هنوز یادداشتی ثبت نشده است</div>
                </div>
              ) : (
                recentNotes.map((n) => (
                  <div
                    key={n.id}
                    className="p-2.5 rounded-xl bg-[#151a24] border border-[#252c3b] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#f0f3f6] truncate">{n.title}</span>
                      <span className="text-[10px] text-[#8b949e] shrink-0">{n.category}</span>
                    </div>
                    <p className="text-[11px] text-[#9ca3af] line-clamp-2 whitespace-pre-wrap">
                      {n.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 3: FOCUS TIMER */}
        {activeTab === 'focus' && (
          <div className="flex-1 p-4 flex flex-col items-center justify-between">
            <div className="flex items-center gap-1.5 w-full justify-center">
              {FOCUS_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setFocusRunning(false);
                    setFocusPresetSeconds(preset.seconds);
                    setFocusSecondsLeft(preset.seconds);
                  }}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                    focusPresetSeconds === preset.seconds
                      ? 'bg-[#7c3aed]/25 border-[#8b5cf6] text-[#e9d5ff]'
                      : 'bg-[#151a24] border-[#252c3b] text-[#8b949e] hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="relative w-44 h-44 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="#1f2633"
                  strokeWidth="8"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="#8b5cf6"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 52}
                  strokeDashoffset={(2 * Math.PI * 52) * (1 - focusProgress / 100)}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-black font-mono tracking-wider text-white">
                  {formatTimer(focusSecondsLeft)}
                </span>
                <span className="text-[11px] text-[#8b949e] mt-1">
                  {focusRunning ? 'در حال تمرکز...' : focusSecondsLeft === 0 ? 'پایان جلسه!' : 'آماده شروع'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 w-full justify-center pb-2">
              <button
                type="button"
                onClick={() => {
                  if (focusSecondsLeft === 0) setFocusSecondsLeft(focusPresetSeconds);
                  setFocusRunning((r) => !r);
                }}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#8b5cf6] to-[#6d28d9] hover:opacity-95 text-white text-xs font-bold flex items-center gap-1.5 shadow-[0_0_16px_rgba(124,58,237,0.45)] cursor-pointer"
              >
                {focusRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{focusRunning ? 'توقف' : 'شروع فوکوس'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFocusRunning(false);
                  setFocusSecondsLeft(focusPresetSeconds);
                }}
                title="ریست تایمر"
                className="p-2 rounded-xl bg-[#151a24] border border-[#252c3b] text-[#9ca3af] hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
