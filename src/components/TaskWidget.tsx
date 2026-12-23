/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  ChevronUp,
  Clock,
  Edit3,
  Maximize2,
  Music,
  Pause,
  Pin,
  PinOff,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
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
  getDockConfigNative,
  getLiveStatusNative,
  openMainAppNative,
  sendPlayerControlNative,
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

function getPersianWeekdayAndDay(): string {
  try {
    const formatted = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return formatted.replace(/،/g, ' ').replace(/\s+/g, ' ').trim();
  } catch {
    return convertToPersianDate(getTodayStr());
  }
}

function getCurrentClockTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/** Cute white circle AgentHead with blinking dark eyes */
function AgentHead({ size = 26, active = false }: { size?: number; active?: boolean }) {
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setBlinking(true);
      window.setTimeout(() => setBlinking(false), 130);
    }, 3800);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-full bg-[#f8fafc] flex items-center justify-center relative shrink-0 transition-all duration-200 ${
        active ? 'ring-2 ring-amber-400/70' : ''
      }`}
    >
      <div className="flex items-center gap-[3.5px]">
        <span
          className={`w-[3.5px] rounded-full bg-[#0d0e11] transition-all duration-100 ${
            blinking ? 'h-[1.5px]' : 'h-[7px]'
          }`}
        />
        <span
          className={`w-[3.5px] rounded-full bg-[#0d0e11] transition-all duration-100 ${
            blinking ? 'h-[1.5px]' : 'h-[7px]'
          }`}
        />
      </div>
    </div>
  );
}

/** Tiny animated equalizer shown when music is playing in Pensiv */
function MiniEqualizer() {
  return (
    <div className="flex items-center gap-[2.5px] h-4 px-0.5 shrink-0" aria-label="در حال پخش موسیقی">
      <span className="w-[2.5px] bg-emerald-400 rounded-full animate-[pulse_0.65s_ease-in-out_infinite] h-2" />
      <span className="w-[2.5px] bg-emerald-300 rounded-full animate-[pulse_0.45s_ease-in-out_infinite_0.15s] h-3.5" />
      <span className="w-[2.5px] bg-emerald-400 rounded-full animate-[pulse_0.75s_ease-in-out_infinite_0.3s] h-1.5" />
      <span className="w-[2.5px] bg-emerald-300 rounded-full animate-[pulse_0.55s_ease-in-out_infinite_0.2s] h-3" />
    </div>
  );
}

/** Concave top-edge flare that blends the notch smoothly into the top bezel */
function TopNotchFlare({ side }: { side: 'left' | 'right' }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      className={`pointer-events-none shrink-0 ${side === 'left' ? 'rotate-0' : '-scale-x-100'}`}
    >
      <path d="M14 0H0C7.732 0 14 6.268 14 14V0Z" fill="#0d0e11" />
    </svg>
  );
}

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
  const persianHeaderDate = useMemo(() => getPersianWeekdayAndDay(), [todayStr]);

  const [isExpanded, setIsExpanded] = useState(false);
  const [showExpandedContent, setShowExpandedContent] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('tasks');
  const [clockTime, setClockTime] = useState(() => getCurrentClockTime());
  const [liveStatus, setLiveStatus] = useState<{ isPlaying: boolean; trackTitle: string }>({
    isPlaying: false,
    trackTitle: '',
  });

  const closeTimerRef = useRef<number | null>(null);
  const quickTaskInputRef = useRef<HTMLInputElement | null>(null);
  const quickNoteInputRef = useRef<HTMLTextAreaElement | null>(null);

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
      const exp = Boolean(cfg.expanded);
      setIsExpanded(exp);
      setShowExpandedContent(exp);
    });
    getLiveStatusNative().then(setLiveStatus);
    const unsub = window.pensivSecure?.onLiveStatus?.((payload) => {
      setLiveStatus(payload);
    });
    const clockId = window.setInterval(() => setClockTime(getCurrentClockTime()), 15000);
    return () => {
      if (typeof unsub === 'function') unsub();
      window.clearInterval(clockId);
    };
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

  const openNotch = useCallback(async (focusTarget?: 'task' | 'note') => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsExpanded(true);
    setShowExpandedContent(false);
    await setDockExpandedNative(true);
    setShowExpandedContent(true);
    if (focusTarget === 'task') {
      setActiveTab('tasks');
      window.setTimeout(() => quickTaskInputRef.current?.focus(), 180);
    } else if (focusTarget === 'note') {
      setActiveTab('notes');
      window.setTimeout(() => quickNoteInputRef.current?.focus(), 180);
    }
  }, []);

  const closeNotch = useCallback(() => {
    setShowExpandedContent(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(async () => {
      closeTimerRef.current = null;
      await setDockExpandedNative(false);
      setIsExpanded(false);
    }, 130);
  }, []);

  useEffect(() => {
    const handleWindowBlur = () => {
      if (isExpanded && !isPinned) {
        closeNotch();
      }
    };
    window.addEventListener('blur', handleWindowBlur);
    return () => window.removeEventListener('blur', handleWindowBlur);
  }, [isExpanded, isPinned, closeNotch]);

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
    const title = noteTitle.trim() || 'یادداشت سریع ناچ';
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

  // SINGLE PERSISTENT NOTCH SHELL (Never unmounts or disappears — resizes smoothly with window)
  return (
    <div
      className="w-screen h-screen bg-transparent flex items-start justify-center select-none overflow-hidden"
      dir="ltr"
    >
      <div className="w-full h-full flex items-start justify-center">
        <TopNotchFlare side="left" />

        <div
          dir="rtl"
          onClick={!isExpanded ? () => openNotch() : undefined}
          className={`relative flex-1 h-full bg-[#0d0e11] text-[#e6edf3] overflow-hidden flex flex-col transition-[border-radius] duration-200 ${
            isExpanded
              ? 'rounded-b-[28px] border border-t-0 border-[#262b36]'
              : 'rounded-b-[20px] cursor-pointer hover:bg-[#14161d]'
          }`}
        >
          {/* COLLAPSED BAR CONTENT (visible when closed, fades out smoothly when expanded) */}
          <div
            className={`absolute inset-0 px-3.5 flex items-center justify-between gap-2 transition-opacity duration-150 ${
              showExpandedContent ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
            title="کلیک برای باز کردن ناچ پنسیو"
          >
            <AgentHead size={24} active={focusRunning} />

            {liveStatus.isPlaying ? (
              <div className="flex items-center gap-2.5 leading-none shrink-0">
                <span className="text-[12px] font-mono font-bold text-white tracking-wide leading-none flex items-center">
                  {focusRunning ? formatTimer(focusSecondsLeft) : clockTime}
                </span>
                <MiniEqualizer />
              </div>
            ) : focusRunning ? (
              <span className="text-[12px] font-mono font-black text-white tracking-wider leading-none shrink-0 flex items-center">
                {formatTimer(focusSecondsLeft)}
              </span>
            ) : (
              <span className="text-[11px] font-bold text-white leading-none truncate">
                {persianHeaderDate}
              </span>
            )}
          </div>

          {/* EXPANDED CONTENT (fades in smoothly after window expands, fades out before window shrinks) */}
          <div
            className={`flex flex-col w-full h-full min-h-0 transition-opacity duration-150 ${
              showExpandedContent ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
          {/* Top Header */}
          <div className="px-4 py-2.5 bg-[#13151b] border-b border-[#232834] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <AgentHead size={30} active={focusRunning} />
              <div className="min-w-0">
                <div className="text-xs font-black text-white truncate flex items-center gap-2">
                  <span>پنسیو</span>
                  {focusRunning && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-mono">
                      {formatTimer(focusSecondsLeft)}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-[#8b949e] truncate">
                  {persianHeaderDate}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsPinned((p) => !p)}
                title={isPinned ? 'برداشتن پین' : 'پین کردن ناچ'}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  isPinned
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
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
                  closeNotch();
                }}
                title="بستن ناچ"
                className="p-1.5 rounded-lg text-[#8b949e] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* MUSIC PLAYER CONTROL BAR ABOVE TASKS & TABS */}
          <div className="px-3.5 py-2 bg-[#101319] border-b border-[#1d222d] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#191e28] border border-[#283040] flex items-center justify-center shrink-0">
                {liveStatus.isPlaying ? (
                  <MiniEqualizer />
                ) : (
                  <Music className="w-3.5 h-3.5 text-[#8b949e]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#f0f3f6] truncate">
                  {liveStatus.trackTitle || 'پلیر موسیقی پنسیو'}
                </div>
                <div className="text-[9.5px] text-[#8b949e]">
                  {liveStatus.isPlaying ? 'در حال پخش' : 'متوقف'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0" dir="ltr">
              <button
                type="button"
                onClick={() => sendPlayerControlNative('prev')}
                title="آهنگ قبلی"
                className="p-1.5 rounded-lg text-[#9ca3af] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => sendPlayerControlNative('toggle')}
                title={liveStatus.isPlaying ? 'توقف' : 'پخش'}
                className="p-1.5 rounded-lg bg-white text-[#0d0e11] hover:bg-slate-200 transition-colors cursor-pointer"
              >
                {liveStatus.isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => sendPlayerControlNative('next')}
                title="آهنگ بعدی"
                className="p-1.5 rounded-lg text-[#9ca3af] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 3-Tab Switcher */}
          <div className="px-3 pt-2 pb-2 border-b border-[#1d222d] bg-[#101217] grid grid-cols-3 gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('tasks')}
              className={`py-1.5 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'tasks'
                  ? 'bg-white/10 text-white border border-white/15'
                  : 'text-[#8b949e] hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>تسک‌ها</span>
              {remainingCount > 0 && (
                <span className="px-1.5 rounded-full bg-white/15 text-[10px] text-white">
                  {remainingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('notes')}
              className={`py-1.5 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'notes'
                  ? 'bg-white/10 text-white border border-white/15'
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
                  ? 'bg-white/10 text-white border border-white/15'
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
                className="p-3 bg-[#11141a] border-b border-[#1d222d] space-y-2 shrink-0"
              >
                <div className="flex items-center gap-1.5">
                  <input
                    ref={quickTaskInputRef}
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="افزودن سریع تسک برای امروز..."
                    className="flex-1 bg-[#171b23] border border-[#2a313f] focus:border-amber-400/70 rounded-xl px-3 py-1.5 text-xs text-white placeholder-[#6b7280] outline-none"
                  />
                  <button
                    type="submit"
                    className="p-2 bg-white text-[#0d0e11] hover:bg-slate-200 rounded-xl transition-colors cursor-pointer shrink-0"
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
                            ? 'bg-[#1f2531] border-white/25 text-white'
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
                    className="bg-[#171b23] border border-[#2a313f] rounded-lg px-2 py-0.5 text-[11px] font-mono text-[#c9d1d9] outline-none"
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
                            ? 'bg-[#11141a]/60 border-[#1b2029] opacity-65'
                            : 'bg-[#151820] border-[#252a36] hover:border-[#3b4252]'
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
                              className="w-full bg-[#0d0e11] border border-white/30 rounded-lg px-2.5 py-1 text-xs text-white outline-none"
                            />
                            <div className="flex items-center justify-between gap-2">
                              <input
                                type="time"
                                value={editTime}
                                onChange={(e) => setEditTime(e.target.value)}
                                className="bg-[#0d0e11] border border-[#2a313f] rounded-lg px-2 py-0.5 text-[11px] font-mono text-[#c9d1d9]"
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
                                  : 'border-[#4b5563] hover:border-white'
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
                                className="p-1 rounded text-[#8b949e] hover:text-white cursor-pointer"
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
                className="p-3 bg-[#11141a] border-b border-[#1d222d] space-y-2 shrink-0"
              >
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="عنوان یادداشت (اختیاری)..."
                  className="w-full bg-[#171b23] border border-[#2a313f] focus:border-amber-400/70 rounded-xl px-3 py-1.5 text-xs text-white placeholder-[#6b7280] outline-none"
                />
                <textarea
                  ref={quickNoteInputRef}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  rows={3}
                  placeholder="ایده، نکته یا یادداشت سریع خود را بنویسید..."
                  className="w-full bg-[#171b23] border border-[#2a313f] focus:border-amber-400/70 rounded-xl px-3 py-2 text-xs text-white placeholder-[#6b7280] outline-none resize-none"
                />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-emerald-400 font-bold">
                    {noteSavedFlash ? '✓ در نوت‌های پنسیو ذخیره شد' : ''}
                  </span>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 bg-white text-[#0d0e11] hover:bg-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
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
                      className="p-2.5 rounded-xl bg-[#151820] border border-[#252a36] space-y-1"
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
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                        : 'bg-[#151820] border-[#252a36] text-[#8b949e] hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#1f232c"
                    strokeWidth="8"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 52}
                    strokeDashoffset={(2 * Math.PI * 52) * (1 - focusProgress / 100)}
                    className="transition-all duration-500"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-black font-mono tracking-wider text-amber-200">
                    {formatTimer(focusSecondsLeft)}
                  </span>
                  <span className="text-[11px] text-[#8b949e] mt-1">
                    {focusRunning ? 'در حال تمرکز...' : focusSecondsLeft === 0 ? 'پایان جلسه!' : 'آماده شروع'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 w-full justify-center pb-1">
                <button
                  type="button"
                  onClick={() => {
                    if (focusSecondsLeft === 0) setFocusSecondsLeft(focusPresetSeconds);
                    setFocusRunning((r) => !r);
                  }}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0d0e11] text-xs font-black flex items-center gap-1.5 cursor-pointer"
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
                  className="p-2 rounded-xl bg-[#151820] border border-[#252a36] text-[#9ca3af] hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
          </div>
        </div>

        <TopNotchFlare side="right" />
      </div>
    </div>
  );
}
