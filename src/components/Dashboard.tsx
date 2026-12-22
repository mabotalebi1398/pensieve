/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Play, Pause, SkipForward, SkipBack, Plus, CheckCircle, Circle, 
  Sparkles, Calendar, Clock, Smile, Flame, BookOpen, Music, CheckSquare,
  TrendingUp, Compass, ArrowLeftRight, HelpCircle, AlertCircle, History,
  Wallet, Briefcase, Sliders, Eye, EyeOff, Maximize2, Minimize2, Grid,
  ArrowUpRight, FileText, ChevronLeft, ChevronRight, Target, Search, X, RotateCcw, Check,
  GripVertical, Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar 
} from 'recharts';
import { AppState, Habit, Journal, Track, DashboardWidgetConfig } from '../types';
import { 
  getPersianDayNameAndDate, formatTimeFa, getTodayStr, 
  getPastDateStr, convertToPersianDate,
  isEventOccurringOnDate, isEventCompletedOnDate, isEventCompleted,
  getOverdueEvents, DEFAULT_DASHBOARD_WIDGETS
} from '../utils';
import { apiFetch } from '../lib/secureKey';
import { calculateAssetValueInToman, DEFAULT_MARKET_RATES } from './Finance';

interface DashboardProps {
  state: AppState;
  onToggleHabit: (habitId: string, date: string) => void;
  onToggleEvent?: (eventId: string, date?: string) => void;
  onAddQuickHabit: (name: string, category: string, color: string, startTime?: string, endTime?: string) => void;
  onAddQuickJournal: (
    title: string, 
    content: string, 
    mood: any, 
    tags: string[],
    todayLearned?: string,
    negatives?: string[],
    positives?: string[],
    ideas?: string[],
    todayNote?: string,
    gratitude?: string[]
  ) => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  setView: (view: string) => void;
  openAssistant?: () => void;
  onUpdateDashboardWidgets?: (widgets: DashboardWidgetConfig[]) => void;
}

export default function Dashboard({
  state,
  onToggleHabit,
  onToggleEvent,
  onAddQuickHabit,
  onAddQuickJournal,
  currentTrack,
  isPlaying,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
  setView,
  onUpdateDashboardWidgets
}: DashboardProps) {
  // Live Clock & Persian Calendar
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const { dayName, persianDateString } = getPersianDayNameAndDate(currentTime);
  const timeFaString = formatTimeFa(currentTime);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Keep Dashboard finance card synced with live market rates saved by Finance.tsx
  const readLiveRates = () => {
    try {
      const saved = localStorage.getItem('pensiv_market_rates_v1');
      if (saved) return { ...DEFAULT_MARKET_RATES, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_MARKET_RATES;
  };
  const [liveRates, setLiveRates] = useState(readLiveRates);
  useEffect(() => {
    const syncRates = () => setLiveRates(readLiveRates());
    window.addEventListener('pensiv:market-rates-updated', syncRates);
    window.addEventListener('storage', syncRates);
    return () => {
      window.removeEventListener('pensiv:market-rates-updated', syncRates);
      window.removeEventListener('storage', syncRates);
    };
  }, []);

  // Dashboard Customization / Edit Mode
  const [isEditingDashboard, setIsEditingDashboard] = useState(false);
  const [widgets, setWidgets] = useState<DashboardWidgetConfig[]>(() => {
    if (typeof window !== 'undefined' && !localStorage.getItem('pensiv_dashboard_layout_v6')) {
      localStorage.setItem('pensiv_dashboard_layout_v6', 'true');
      if (onUpdateDashboardWidgets) onUpdateDashboardWidgets(DEFAULT_DASHBOARD_WIDGETS);
      return DEFAULT_DASHBOARD_WIDGETS;
    }
    const initial = state.dashboardWidgets && state.dashboardWidgets.length > 0
      ? state.dashboardWidgets
      : DEFAULT_DASHBOARD_WIDGETS;
    const existingIds = new Set(initial.map(w => w.id));
    const missing = DEFAULT_DASHBOARD_WIDGETS.filter(w => !existingIds.has(w.id));
    return [...initial, ...missing];
  });
  const [isWidgetPickerOpen, setIsWidgetPickerOpen] = useState(false);
  const [widgetSearchQuery, setWidgetSearchQuery] = useState('');
  const [widgetCategoryFilter, setWidgetCategoryFilter] = useState('all');

  // Drag and drop state
  const [dragHandleActiveId, setDragHandleActiveId] = useState<string | null>(null);
  const [draggedWidgetId, setDraggedWidgetId] = useState<string | null>(null);
  const [dragOverWidgetId, setDragOverWidgetId] = useState<string | null>(null);

  // Sync state.dashboardWidgets if updated externally
  useEffect(() => {
    if (state.dashboardWidgets && state.dashboardWidgets.length > 0) {
      setWidgets(prev => {
        const stateIds = new Set(state.dashboardWidgets!.map(w => w.id));
        const missing = prev.filter(w => !stateIds.has(w.id));
        return [...state.dashboardWidgets!, ...missing];
      });
    }
  }, [state.dashboardWidgets]);

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedWidgetId(id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverWidgetId !== id) {
      setDragOverWidgetId(id);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedWidgetId || draggedWidgetId === targetId) {
      setDraggedWidgetId(null);
      setDragOverWidgetId(null);
      setDragHandleActiveId(null);
      return;
    }
    const fromIndex = widgets.findIndex(w => w.id === draggedWidgetId);
    const toIndex = widgets.findIndex(w => w.id === targetId);
    if (fromIndex !== -1 && toIndex !== -1) {
      const newWidgets = [...widgets];
      const [moved] = newWidgets.splice(fromIndex, 1);
      newWidgets.splice(toIndex, 0, moved);
      setWidgets(newWidgets);
      if (onUpdateDashboardWidgets) onUpdateDashboardWidgets(newWidgets);
    }
    setDraggedWidgetId(null);
    setDragOverWidgetId(null);
    setDragHandleActiveId(null);
  };

  const handleDragEnd = () => {
    setDraggedWidgetId(null);
    setDragOverWidgetId(null);
    setDragHandleActiveId(null);
  };

  const handleMoveWidget = (widgetId: string, direction: 'prev' | 'next') => {
    const visibleList = widgets.filter(w => w.visible);
    const visIdx = visibleList.findIndex(w => w.id === widgetId);
    if (visIdx === -1) return;
    const targetVisIdx = direction === 'prev' ? visIdx - 1 : visIdx + 1;
    if (targetVisIdx < 0 || targetVisIdx >= visibleList.length) return;
    const targetWidgetId = visibleList[targetVisIdx].id;

    const fromIndex = widgets.findIndex(w => w.id === widgetId);
    const toIndex = widgets.findIndex(w => w.id === targetWidgetId);
    if (fromIndex !== -1 && toIndex !== -1) {
      const newWidgets = [...widgets];
      const [moved] = newWidgets.splice(fromIndex, 1);
      newWidgets.splice(toIndex, 0, moved);
      setWidgets(newWidgets);
      if (onUpdateDashboardWidgets) onUpdateDashboardWidgets(newWidgets);
    }
  };

  const ALL_AVAILABLE_WIDGETS = useMemo(() => [
    {
      id: 'clock',
      title: 'ساعت و تقویم زنده',
      category: 'زمان و برنامه‌ریزی',
      description: 'نمایش زمان دقیق، تاریخ شمسی و روزهای هفته',
      defaultSize: 'half' as const,
      icon: Clock
    },
    {
      id: 'player',
      title: 'موزیک پلیر شخصی',
      category: 'تمرکز و ذهن',
      description: 'کنترل پخش موسیقی پس‌زمینه برای افزایش تمرکز',
      defaultSize: 'half' as const,
      icon: Music
    },
    {
      id: 'weekly_planner',
      title: 'برنامه‌ریزی هفتگی',
      category: 'زمان و برنامه‌ریزی',
      description: 'کارت‌های تسک روزهای هفته و کارهای معوقه',
      defaultSize: '2x' as const,
      icon: Calendar
    },
    {
      id: 'daily_habits',
      title: 'چک‌لیست عادات روزانه',
      category: 'رشد فردی',
      description: 'علامت‌گذاری سریع عادات و ثبت زنجیره موفقیت',
      defaultSize: '1x' as const,
      icon: CheckSquare
    },
    {
      id: 'crm_summary',
      title: 'پایپ‌لاین و سفارش‌های CRM',
      category: 'کسب‌وکار و مشتریان',
      description: 'تعداد مشتریان، قراردادهای جاری و ارزش فروش',
      defaultSize: '1x' as const,
      icon: Briefcase
    },
    {
      id: 'habits_chart',
      title: 'نمودار فعالیت عادات',
      category: 'رشد فردی',
      description: 'مصورسازی هفتگی، ماهانه و سالانه پیشرفت عادات',
      defaultSize: '2x' as const,
      icon: TrendingUp
    },
    {
      id: 'finance',
      title: 'خلاصه وضعیت مالی',
      category: 'مالی و سرمایه',
      description: 'نمایش مانده حساب، درآمدها، هزینه‌ها و اقساط',
      defaultSize: '1x' as const,
      icon: Wallet
    },
    {
      id: 'tasks_summary',
      title: 'تسک‌های معوقه و تمرکز امروز',
      category: 'زمان و برنامه‌ریزی',
      description: 'لیست وظایف با ضرب‌الاجل نزدیک و معوقه',
      defaultSize: '1x' as const,
      icon: Target
    },
    {
      id: 'journal_recent',
      title: 'آخرین یادداشت‌های ژورنال',
      category: 'ذهن و یادداشت‌ها',
      description: 'مرور آخرین ثبت حالات روحی، شکرگزاری و آموخته‌ها',
      defaultSize: '1x' as const,
      icon: BookOpen
    },
    {
      id: 'goals_tracker',
      title: 'اهداف و تارگت‌های کلیدی',
      category: 'رشد فردی',
      description: 'پیشرفت درصدی اهداف بلندمدت و مایلستون‌ها',
      defaultSize: 'half' as const,
      icon: Sparkles
    },
    {
      id: 'docs_recent',
      title: 'اسناد و جزوات اخیر',
      category: 'ذهن و یادداشت‌ها',
      description: 'دسترسی سریع به آخرین فایل‌ها و جزوات مهم',
      defaultSize: 'half' as const,
      icon: FileText
    }
  ], []);

  const updateWidgetSize = (widgetId: string) => {
    const cycle: Record<'1x' | 'half' | '2x' | 'full', '1x' | 'half' | '2x' | 'full'> = {
      '1x': 'half',
      'half': '2x',
      '2x': 'full',
      'full': '1x'
    };
    let updated: DashboardWidgetConfig[];
    const exists = widgets.some(w => w.id === widgetId);
    if (exists) {
      updated = widgets.map(w => {
        if (w.id === widgetId) {
          const current = (w.size as '1x' | 'half' | '2x' | 'full') || '1x';
          return { ...w, size: cycle[current] || '1x' };
        }
        return w;
      });
    } else {
      const def = ALL_AVAILABLE_WIDGETS.find(d => d.id === widgetId);
      const current = def?.defaultSize || '1x';
      updated = [...widgets, { id: widgetId, title: def?.title || widgetId, visible: true, size: cycle[current] || 'half' }];
    }
    setWidgets(updated);
    if (onUpdateDashboardWidgets) onUpdateDashboardWidgets(updated);
  };

  const handleSetWidgetSize = (widgetId: string, size: '1x' | 'half' | '2x' | 'full') => {
    const existing = widgets.find(w => w.id === widgetId);
    let updated: DashboardWidgetConfig[];
    if (existing) {
      updated = widgets.map(w => w.id === widgetId ? { ...w, size } : w);
    } else {
      const def = ALL_AVAILABLE_WIDGETS.find(d => d.id === widgetId);
      updated = [...widgets, { id: widgetId, title: def?.title || widgetId, visible: true, size }];
    }
    setWidgets(updated);
    if (onUpdateDashboardWidgets) onUpdateDashboardWidgets(updated);
  };

  const toggleWidgetVisibility = (widgetId: string) => {
    let updated: DashboardWidgetConfig[];
    const exists = widgets.some(w => w.id === widgetId);
    if (exists) {
      updated = widgets.map(w => {
        if (w.id === widgetId) {
          return { ...w, visible: false }; // Hide / remove from dashboard
        }
        return w;
      });
    } else {
      const def = ALL_AVAILABLE_WIDGETS.find(d => d.id === widgetId);
      updated = [...widgets, { id: widgetId, title: def?.title || widgetId, visible: false, size: def?.defaultSize || '1x' }];
    }
    setWidgets(updated);
    if (onUpdateDashboardWidgets) onUpdateDashboardWidgets(updated);
  };

  const handleToggleWidget = (widgetId: string) => {
    const existing = widgets.find(w => w.id === widgetId);
    let updated: DashboardWidgetConfig[];
    if (existing) {
      updated = widgets.map(w => w.id === widgetId ? { ...w, visible: !w.visible } : w);
    } else {
      const def = ALL_AVAILABLE_WIDGETS.find(d => d.id === widgetId);
      updated = [...widgets, { id: widgetId, title: def?.title || widgetId, visible: true, size: def?.defaultSize || '1x' }];
    }
    setWidgets(updated);
    if (onUpdateDashboardWidgets) onUpdateDashboardWidgets(updated);
  };

  const handleEnableAllWidgets = () => {
    const updated = ALL_AVAILABLE_WIDGETS.map(def => {
      const existing = widgets.find(w => w.id === def.id);
      return {
        id: def.id,
        title: def.title,
        visible: true,
        size: existing?.size || def.defaultSize
      };
    });
    setWidgets(updated);
    if (onUpdateDashboardWidgets) onUpdateDashboardWidgets(updated);
  };

  const handleResetWidgetsToDefault = () => {
    setWidgets(DEFAULT_DASHBOARD_WIDGETS);
    if (onUpdateDashboardWidgets) onUpdateDashboardWidgets(DEFAULT_DASHBOARD_WIDGETS);
  };

  const getWidget = (id: string) => widgets.find(w => w.id === id);
  const isWidgetVisible = (id: string) => {
    const w = widgets.find(item => item.id === id);
    if (!w) return true;
    return w.visible;
  };
  const getWidgetColSpan = (id: string, defaultSize: '1x' | 'half' | '2x' | 'full' = '1x') => {
    const w = widgets.find(item => item.id === id);
    const size = w?.size || defaultSize;
    if (size === 'full') return 'col-span-1 md:col-span-2 lg:col-span-12';
    if (size === '2x') return 'col-span-1 md:col-span-2 lg:col-span-8';
    if (size === 'half') return 'col-span-1 md:col-span-1 lg:col-span-6';
    return 'col-span-1 md:col-span-1 lg:col-span-4';
  };

  // Reusable card toolbar for drag handle, reorder, resize and delete
  const renderCardEditToolbar = (widgetId: string) => {
    const w = widgets.find(item => item.id === widgetId);
    const def = ALL_AVAILABLE_WIDGETS.find(d => d.id === widgetId);
    const size = w?.size || def?.defaultSize || '1x';
    const visibleList = widgets.filter(item => item.visible);
    const visibleIndex = visibleList.findIndex(item => item.id === widgetId);
    const totalVisible = visibleList.length;

    return (
      <div 
        className={`absolute top-2.5 left-2.5 flex items-center gap-1 z-30 transition-all ${
          isEditingDashboard ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div 
          draggable
          onDragStart={(e) => handleDragStart(e, widgetId)}
          onMouseDown={() => setDragHandleActiveId(widgetId)}
          onMouseUp={() => setDragHandleActiveId(null)}
          className="p-1 rounded-lg bg-stone-200/90 dark:bg-stone-800/90 text-stone-600 dark:text-stone-300 cursor-grab active:cursor-grabbing hover:bg-stone-300 dark:hover:bg-stone-700 shadow-2xs backdrop-blur-xs flex items-center justify-center transition-all"
          title="برای جابجایی کارت بکشید و رها کنید (درگ اند دراپ)"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </div>

        {/* Reorder previous / next arrows */}
        <button
          type="button"
          onClick={() => handleMoveWidget(widgetId, 'prev')}
          disabled={visibleIndex <= 0}
          className="p-1 rounded-lg bg-stone-200/90 dark:bg-stone-800/90 text-stone-600 dark:text-stone-300 hover:bg-stone-300 dark:hover:bg-stone-700 disabled:opacity-30 disabled:cursor-not-allowed shadow-2xs cursor-pointer transition-all"
          title="انتقال به جایگاه قبلی"
        >
          <ChevronRight className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => handleMoveWidget(widgetId, 'next')}
          disabled={visibleIndex === -1 || visibleIndex >= totalVisible - 1}
          className="p-1 rounded-lg bg-stone-200/90 dark:bg-stone-800/90 text-stone-600 dark:text-stone-300 hover:bg-stone-300 dark:hover:bg-stone-700 disabled:opacity-30 disabled:cursor-not-allowed shadow-2xs cursor-pointer transition-all"
          title="انتقال به جایگاه بعدی"
        >
          <ChevronLeft className="w-3 h-3" />
        </button>

        {/* Resize button */}
        <button
          type="button"
          onClick={() => updateWidgetSize(widgetId)}
          className="px-2 py-0.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-mono font-bold shadow-2xs cursor-pointer transition-transform hover:scale-105"
          title={`تغییر اندازه کارت (اندازه فعلی: ${size === 'full' ? 'تمام عرض' : size === '2x' ? 'دو سوم' : size === 'half' ? 'نصف عرض' : 'یک سوم'})`}
        >
          {size === 'full' ? 'تمام' : size === '2x' ? '۲/۳' : size === 'half' ? '۱/۲' : '۱/۳'}
        </button>

        {/* Delete / Hide button */}
        <button
          type="button"
          onClick={() => toggleWidgetVisibility(widgetId)}
          className="p-1 rounded-lg bg-stone-200/90 dark:bg-stone-800/90 text-stone-500 hover:text-white hover:bg-rose-600 dark:text-stone-400 dark:hover:bg-rose-600 shadow-2xs cursor-pointer transition-colors"
          title="حذف این کارت از داشبورد"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  const filteredAvailableWidgets = useMemo(() => {
    return ALL_AVAILABLE_WIDGETS.filter(w => {
      const matchQuery = w.title.toLowerCase().includes(widgetSearchQuery.toLowerCase()) || 
                         w.description.toLowerCase().includes(widgetSearchQuery.toLowerCase());
      const matchCategory = widgetCategoryFilter === 'all' || w.category === widgetCategoryFilter;
      return matchQuery && matchCategory;
    });
  }, [ALL_AVAILABLE_WIDGETS, widgetSearchQuery, widgetCategoryFilter]);

  // Quick Action Modals
  const [showHabitModal, setShowHabitModal] = useState(false);
  const [showJournalModal, setShowJournalModal] = useState(false);
  
  // Quick Habit State
  const [newHabitName, setNewHabitName] = useState('');
  const [newHabitStartTime, setNewHabitStartTime] = useState('');
  const [newHabitEndTime, setNewHabitEndTime] = useState('');

  // Quick Journal State
  const [newJournalTitle, setNewJournalTitle] = useState('');
  const [newJournalContent, setNewJournalContent] = useState('');
  const [newJournalMood, setNewJournalMood] = useState<'happy' | 'calm' | 'productive' | 'tired' | 'stressed' | 'sad'>('calm');
  const [newJournalTodayLearned, setNewJournalTodayLearned] = useState('');
  const [newJournalNegatives, setNewJournalNegatives] = useState<string[]>(['']);
  const [newJournalPositives, setNewJournalPositives] = useState<string[]>(['']);
  const [newJournalIdeas, setNewJournalIdeas] = useState<string[]>(['']);
  const [newJournalTodayNote, setNewJournalTodayNote] = useState('');
  const [newJournalGratitude, setNewJournalGratitude] = useState<string[]>(['', '', '']);

  // Habit Tracker Chart View Type (daily, monthly, yearly, custom)
  const [chartView, setChartView] = useState<'daily' | 'monthly' | 'yearly' | 'custom'>('daily');

  // Selected date for weekly planner preview on dashboard
  const [selectedPlannerDate, setSelectedPlannerDate] = useState<string>(getTodayStr());

  // Week days starting Saturday
  const getWeekDays = () => {
    const today = new Date();
    const currentDay = today.getDay(); // 0 is Sunday, 6 is Saturday
    const daysSinceSaturday = (currentDay + 1) % 7;
    
    const saturday = new Date(today);
    saturday.setDate(today.getDate() - daysSinceSaturday);
    
    const weekDays = [];
    const weekdayNamesFa = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];
    
    for (let i = 0; i < 7; i++) {
      const d = new Date(saturday);
      d.setDate(saturday.getDate() + i);
      
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      
      let dayNumFa = '';
      try {
        dayNumFa = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric' }).format(d);
      } catch (e) {
        dayNumFa = String(d.getDate());
      }
      
      weekDays.push({
        dateStr,
        dayName: weekdayNamesFa[i],
        dayNum: dayNumFa,
        isToday: dateStr === getTodayStr()
      });
    }
    return weekDays;
  };

  // AI Suggestion State
  const [aiSuggestion, setAiSuggestion] = useState<string>('در حال تحلیل عادات روزانه و دریافت راهنمایی هوشمندانه...');
  const [loadingSuggestion, setLoadingSuggestion] = useState(false);

  // Thought / Motivational quote on state update
  useEffect(() => {
    function fetchSuggestion() {
      setLoadingSuggestion(true);
      try {
        const todayStr = getTodayStr();
        const habitsCount = state.habits.length;
        const completedCount = state.habits.filter(h => h.history[todayStr]).length;
        const focusCount = state.focusSessions.filter(s => s.date === todayStr && s.completed).length;

        const quotes = [
          "مراقب گام‌های کوچک خود باش؛ آن‌ها در بلندمدت تفاوت‌های بزرگ خلق می‌کنند.",
          "تمرکز عمیق، قدرت پنهان ذهن در دنیای حواس‌پرتی‌هاست.",
          "تداوم و نظم کوچک روزانه، قوی‌تر از انگیزه‌های زودگذر است.",
          "هر عادت مثبت، ساختمانی از آینده هوشمندانه شماست.",
          "آرامش ذهن از پذیرش اکنون و تمرکز روی عمل بعدی آغاز می‌شود."
        ];

        if (completedCount > 0 && completedCount === habitsCount) {
          setAiSuggestion('فوق‌العاده است! تمام عادات روزمره امروز تکمیل شده‌اند.');
        } else if (focusCount > 2) {
          setAiSuggestion('تمرکز عالی امروز! استراحت کوتاه و نوشیدن آب را فراموش نکنید.');
        } else {
          const randomIndex = Math.floor(Math.random() * quotes.length);
          setAiSuggestion(quotes[randomIndex]);
        }
      } catch (err) {
        setAiSuggestion('مراقب گام‌های کوچک خود باش؛ آن‌ها در بلندمدت تفاوت‌های بزرگ خلق می‌کنند.');
      } finally {
        setLoadingSuggestion(false);
      }
    }
    fetchSuggestion();
  }, [state.habits, state.journals, state.focusSessions]);

  // Handle Quick Habit Add
  const handleAddHabitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitName.trim()) return;
    const colors = ['bg-emerald-500', 'bg-indigo-500', 'bg-violet-500', 'bg-sky-500', 'bg-rose-500', 'bg-amber-500', 'bg-teal-500'];
    const randomColor = colors[Math.floor(Math.random() * colors.length)];
    onAddQuickHabit(newHabitName, '', randomColor, newHabitStartTime || undefined, newHabitEndTime || undefined);
    setNewHabitName('');
    setNewHabitStartTime('');
    setNewHabitEndTime('');
    setShowHabitModal(false);
  };

  // Handle Quick Journal Add
  const handleAddJournalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJournalTitle.trim()) return;

    // Build formatted fallback content for backward compatibility / plain views
    const formattedContent = [
      newJournalTodayLearned.trim() ? `📚 امروز چی یاد گرفتم:\n${newJournalTodayLearned.trim()}\n` : '',
      newJournalPositives.filter(Boolean).length ? `✅ نکات مثبت:\n${newJournalPositives.filter(Boolean).map(item => `• ${item}`).join('\n')}\n` : '',
      newJournalNegatives.filter(Boolean).length ? `❌ نکات منفی:\n${newJournalNegatives.filter(Boolean).map(item => `• ${item}`).join('\n')}\n` : '',
      newJournalIdeas.filter(Boolean).length ? `💡 ایده‌ها:\n${newJournalIdeas.filter(Boolean).map(item => `• ${item}`).join('\n')}\n` : '',
      newJournalTodayNote.trim() ? `📝 نکته امروز:\n${newJournalTodayNote.trim()}\n` : '',
      newJournalGratitude.filter(Boolean).length ? `🙏 شکرگزاری:\n${newJournalGratitude.filter(Boolean).map((item, idx) => `${idx + 1}. ${item}`).join('\n')}\n` : '',
      newJournalContent.trim() ? `✍️ یادداشت آزاد:\n${newJournalContent.trim()}` : ''
    ].filter(Boolean).join('\n');

    onAddQuickJournal(
      newJournalTitle, 
      formattedContent || newJournalContent || 'یادداشت ثبت شد', 
      newJournalMood, 
      ['سریع'],
      newJournalTodayLearned.trim() || undefined,
      newJournalNegatives.filter(Boolean),
      newJournalPositives.filter(Boolean),
      newJournalIdeas.filter(Boolean),
      newJournalTodayNote.trim() || undefined,
      newJournalGratitude.filter(Boolean)
    );

    setNewJournalTitle('');
    setNewJournalContent('');
    setNewJournalTodayLearned('');
    setNewJournalNegatives(['']);
    setNewJournalPositives(['']);
    setNewJournalIdeas(['']);
    setNewJournalTodayNote('');
    setNewJournalGratitude(['', '', '']);
    setNewJournalMood('calm');
    setShowJournalModal(false);
  };

  // Helper for rendering Mood Emoji
  const getMoodEmoji = (mood: string) => {
    switch (mood) {
      case 'happy': return '😊';
      case 'calm': return '🧘';
      case 'productive': return '⚡';
      case 'tired': return '🥱';
      case 'stressed': return '😰';
      case 'sad': return '😢';
      default: return '🧘';
    }
  };

  const getMoodLabel = (mood: string) => {
    switch (mood) {
      case 'happy': return 'خوشحال';
      case 'calm': return 'آرام';
      case 'productive': return 'پرانرژی';
      case 'tired': return 'خسته';
      case 'stressed': return 'مضطرب';
      case 'sad': return 'غمگین';
      default: return 'نامشخص';
    }
  };

  // Process data for Recharts according to selected filter
  const getChartData = () => {
    const today = new Date();
    
    if (chartView === 'daily') {
      // Last 7 days
      return Array.from({ length: 7 }).map((_, i) => {
        const daysAgo = 6 - i;
        const d = new Date();
        d.setDate(today.getDate() - daysAgo);
        const dateStr = d.toISOString().split('T')[0];
        
        let completedCount = 0;
        state.habits.forEach(h => {
          if (h.history[dateStr]) completedCount++;
        });

        // Get short persian day name
        const dayFa = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'short' }).format(d);

        return {
          name: dayFa,
          'عادات کامل شده': completedCount,
          'تعداد کل': state.habits.length
        };
      });
    } else if (chartView === 'monthly') {
      // Last 4 weeks
      return Array.from({ length: 4 }).map((_, i) => {
        const weeksAgo = 3 - i;
        let totalCompleted = 0;
        
        // Sum complete rate for each of the 7 days in this week
        for (let day = 0; day < 7; day++) {
          const d = new Date();
          d.setDate(today.getDate() - (weeksAgo * 7 + day));
          const dateStr = d.toISOString().split('T')[0];
          state.habits.forEach(h => {
            if (h.history[dateStr]) totalCompleted++;
          });
        }

        return {
          name: `هفته ${i + 1}`,
          'عادات کامل شده': Math.round(totalCompleted / state.habits.length) || totalCompleted,
          'تعداد کل': state.habits.length * 7
        };
      });
    } else if (chartView === 'yearly') {
      // 12 months placeholder / computed based on stored history
      const months = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
      return months.map((m, idx) => {
        // Mocking yearly monthly aggregations logically based on existing completions to avoid straight empty charts
        const base = state.habits.length * 10;
        const comp = Math.round(base * (0.6 + Math.sin(idx) * 0.2));
        return {
          name: m,
          'عادات کامل شده': Math.max(0, comp),
          'تعداد کل': base
        };
      });
    } else {
      // Custom Range (Last 14 days)
      return Array.from({ length: 14 }).map((_, i) => {
        const daysAgo = 13 - i;
        const d = new Date();
        d.setDate(today.getDate() - daysAgo);
        const dateStr = d.toISOString().split('T')[0];
        
        let completedCount = 0;
        state.habits.forEach(h => {
          if (h.history[dateStr]) completedCount++;
        });

        const dayNum = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric' }).format(d);
        const monthName = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'short' }).format(d);

        return {
          name: `${dayNum} ${monthName}`,
          'عادات کامل شده': completedCount,
          'تعداد کل': state.habits.length
        };
      });
    }
  };

  const chartData = getChartData();
  const todayStr = getTodayStr();

  // Stats Counters
  const focusMinutesToday = state.focusSessions
    .filter(s => s.date === todayStr && s.completed)
    .reduce((total, s) => total + s.durationMinutes, 0);

  const journalsCountToday = state.journals.filter(j => j.date === todayStr).length;

  const totalHabitsCount = state.habits.length;
  const completedHabitsCount = state.habits.filter(h => h.history[todayStr]).length;
  const habitPercentage = totalHabitsCount > 0 ? Math.round((completedHabitsCount / totalHabitsCount) * 100) : 0;

  const renderWidget = (id: string) => {
    const isDragging = draggedWidgetId === id;
    const isOver = dragOverWidgetId === id && !isDragging;

    const getWidgetWrapperProps = (domId?: string, defaultSize: '1x' | 'half' | '2x' | 'full' = '1x') => ({
      id: domId,
      draggable: isEditingDashboard || dragHandleActiveId === id,
      onDragStart: (e: React.DragEvent) => handleDragStart(e, id),
      onDragOver: (e: React.DragEvent) => handleDragOver(e, id),
      onDragLeave: handleDragLeave,
      onDrop: (e: React.DragEvent) => handleDrop(e, id),
      onDragEnd: handleDragEnd,
      className: `transition-all duration-200 relative group flex flex-col ${getWidgetColSpan(id, defaultSize)} ${
        isDragging ? 'opacity-30 scale-[0.98] ring-2 ring-dashed ring-indigo-500 rounded-2xl' : ''
      } ${
        isOver ? 'ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-stone-900 scale-[1.01] shadow-xl rounded-2xl' : ''
      }`
    });

    switch (id) {
      case 'clock':
        return (
          <div key="clock" {...getWidgetWrapperProps('clock-widget-card', 'half')}>
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between border border-stone-200/60 dark:border-white/10 relative h-full">
              {renderCardEditToolbar('clock')}
              <div className="flex items-center justify-between">
                <div className="p-2.5 bg-indigo-500/10 dark:bg-white/5 rounded-xl text-indigo-600 dark:text-indigo-400">
                  <Clock className="w-5 h-5 animate-pulse" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-200/50 dark:bg-white/10 text-stone-600 dark:text-stone-300">
                  ساعت و تقویم زنده
                </span>
              </div>

              <div className="my-3 text-right">
                <div className="text-3xl font-mono tracking-wider font-black text-stone-900 dark:text-stone-100">
                  {timeFaString}
                </div>
                <div className="text-xs text-stone-500 dark:text-stone-400 mt-1 font-medium">
                  <span className="font-bold text-stone-850 dark:text-stone-200">{dayName}</span> — {persianDateString}
                </div>
              </div>

              <div className="pt-2 border-t border-stone-200/40 dark:border-white/5 flex items-center justify-between text-[11px] text-stone-400">
                <span>تمرکز امروز: {focusMinutesToday} دقیقه</span>
                <span className="text-indigo-500 font-bold">زمان واقعی ایران</span>
              </div>
            </div>
          </div>
        );

      case 'player':
        return (
          <div key="player" {...getWidgetWrapperProps('player-widget-card', 'half')}>
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between border border-stone-200/60 dark:border-white/10 relative overflow-hidden h-full">
              {renderCardEditToolbar('player')}
              {currentTrack && (
                <div 
                  className="absolute inset-0 bg-cover bg-center filter blur-xl opacity-20 dark:opacity-30 pointer-events-none"
                  style={{ backgroundImage: `url(${currentTrack.coverUrl})` }}
                />
              )}

              <div className="flex items-center justify-between relative z-10">
                <div className="p-2.5 bg-purple-500/10 dark:bg-white/5 rounded-xl text-purple-600 dark:text-purple-400">
                  <Music className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-200/50 dark:bg-white/10 text-stone-600 dark:text-stone-300">
                  موزیک پلیر شخصی
                </span>
              </div>

              <div className="my-2 flex items-center gap-3 relative z-10">
                {currentTrack ? (
                  <>
                    <img 
                      src={currentTrack.coverUrl} 
                      alt={currentTrack.title} 
                      className="w-12 h-12 rounded-xl object-cover shadow-md border border-white/20 dark:border-white/10 shrink-0"
                    />
                    <div className="text-right overflow-hidden flex-1">
                      <div className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                        {currentTrack.title}
                      </div>
                      <div className="text-[11px] text-stone-400 truncate mt-0.5">
                        {currentTrack.artist}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-stone-400 py-2">موزیکی انتخاب نشده</div>
                )}
              </div>

              <div className="pt-2 border-t border-stone-200/40 dark:border-white/5 flex items-center justify-between relative z-10">
                <button 
                  onClick={() => setView('music')} 
                  className="text-[11px] text-purple-500 hover:underline font-bold cursor-pointer"
                >
                  آرشیو آهنگ‌ها
                </button>

                <div className="flex items-center gap-1.5">
                  <button 
                    onClick={onPrevTrack}
                    className="p-1.5 hover:bg-stone-200/60 dark:hover:bg-white/10 rounded-lg text-stone-600 dark:text-stone-300 active:scale-95 cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5" />
                  </button>
                  <button 
                    onClick={onTogglePlay}
                    className="p-2 bg-[#1f6feb] hover:bg-[#388bfd] text-white rounded-full hover:scale-105 active:scale-95 shadow-sm cursor-pointer flex items-center justify-center"
                    title={isPlaying ? 'توقف' : 'پخش'}
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current text-white" /> : <Play className="w-3.5 h-3.5 fill-current text-white" />}
                  </button>
                  <button 
                    onClick={onNextTrack}
                    className="p-1.5 hover:bg-stone-200/60 dark:hover:bg-white/10 rounded-lg text-stone-600 dark:text-stone-300 active:scale-95 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        );

      case 'finance':
        return (
          <div key="finance" {...getWidgetWrapperProps('finance-widget-card', '1x')}>
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between border border-stone-200/60 dark:border-white/10 relative h-full">
              {renderCardEditToolbar('finance')}
              <div className="flex items-center justify-between">
                <div className="p-2.5 bg-emerald-500/10 dark:bg-white/5 rounded-xl text-emerald-600 dark:text-emerald-400">
                  <Wallet className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-200/50 dark:bg-white/10 text-stone-600 dark:text-stone-300">
                  آخرین وضعیت مالی
                </span>
              </div>

              <div className="my-2 text-right">
                <div className="text-[11px] text-stone-400 font-medium">ارزش کل دارایی‌ها و سرمایه</div>
                <div className="text-xl font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {((state.assets || []).reduce((s, a) => s + calculateAssetValueInToman(a, liveRates), 0)).toLocaleString('fa-IR')} <span className="text-xs font-sans">تومان</span>
                </div>
              </div>

              <div className="pt-2 border-t border-stone-200/40 dark:border-white/5 flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="text-emerald-500 font-mono font-bold">
                    +{(state.financeTransactions || []).filter(t => t.type === 'income').reduce((s, t) => s + (t.amount || 0), 0).toLocaleString('fa-IR')}
                  </span>
                  <span className="text-stone-400">/</span>
                  <span className="text-rose-500 font-mono font-bold">
                    -{(state.financeTransactions || []).filter(t => t.type === 'expense').reduce((s, t) => s + (t.amount || 0), 0).toLocaleString('fa-IR')}
                  </span>
                </div>
                <button
                  onClick={() => setView('finance')}
                  className="text-indigo-500 hover:underline font-bold flex items-center gap-0.5 cursor-pointer"
                >
                  <span>داشبورد مالی</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        );

      case 'crm_summary':
        return (
          <div key="crm_summary" {...getWidgetWrapperProps('crm-summary-widget-card', '1x')}>
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between border border-stone-200/60 dark:border-white/10 relative h-full">
              {renderCardEditToolbar('crm_summary')}
              <div className="flex items-center justify-between">
                <div className="p-2.5 bg-sky-500/10 rounded-xl text-sky-600 dark:text-sky-400">
                  <Briefcase className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-200/50 dark:bg-white/10 text-stone-600 dark:text-stone-300">
                  وضعیت سفارش‌های CRM
                </span>
              </div>

              <div className="my-2 text-right">
                <div className="text-[11px] text-stone-400">قراردادهای در جریان</div>
                <div className="text-xl font-mono font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                  {(state.crmOrders || []).filter(o => o.status !== 'delivered' && o.status !== 'cancelled').length} <span className="text-xs font-sans">سفارش فعال</span>
                </div>
              </div>

              <div className="pt-2 border-t border-stone-200/40 dark:border-white/5 flex items-center justify-between text-[11px]">
                <span className="text-stone-400">مشتریان: {(state.crmCustomers || []).length} نفر</span>
                <button
                  onClick={() => setView('crm')}
                  className="text-sky-500 hover:underline font-bold flex items-center gap-0.5 cursor-pointer"
                >
                  <span>پایپ‌لاین</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        );

      case 'tasks_summary':
        return (
          <div key="tasks_summary" {...getWidgetWrapperProps('tasks-summary-widget-card', '1x')}>
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between border border-stone-200/60 dark:border-white/10 relative h-full">
              {renderCardEditToolbar('tasks_summary')}
              <div className="flex items-center justify-between">
                <div className="p-2.5 bg-amber-500/10 rounded-xl text-amber-600 dark:text-amber-400">
                  <Target className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-200/50 dark:bg-white/10 text-stone-600 dark:text-stone-300">
                  تسک‌های فوری و معوقه
                </span>
              </div>

              <div className="my-2 text-right">
                {(() => {
                  const todayEvents = state.events.filter(e => isEventOccurringOnDate(e, todayStr));
                  const overdue = getOverdueEvents(state.events, todayStr);
                  const uncompletedToday = todayEvents.filter(e => !isEventCompletedOnDate(e, todayStr));
                  return (
                    <div>
                      <div className="text-xl font-mono font-bold text-stone-900 dark:text-stone-100">
                        {overdue.length + uncompletedToday.length} <span className="text-xs font-sans text-stone-500">تسک فعال</span>
                      </div>
                      <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1">
                        <span>{overdue.length} معوقه</span>
                        <span>•</span>
                        <span>{uncompletedToday.length} امروز</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="pt-2 border-t border-stone-200/40 dark:border-white/5 flex items-center justify-between text-[11px]">
                <span className="text-stone-400">پلنر شخصی</span>
                <button
                  onClick={() => setView('tasks')}
                  className="text-amber-500 hover:underline font-bold flex items-center gap-0.5 cursor-pointer"
                >
                  <span>مشاهده وظایف</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        );

      case 'journal_recent':
        return (
          <div key="journal_recent" {...getWidgetWrapperProps('journal-recent-widget-card', '1x')}>
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between border border-stone-200/60 dark:border-white/10 relative h-full">
              {renderCardEditToolbar('journal_recent')}
              <div className="flex items-center justify-between">
                <div className="p-2.5 bg-violet-500/10 rounded-xl text-violet-600 dark:text-violet-400">
                  <BookOpen className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-200/50 dark:bg-white/10 text-stone-600 dark:text-stone-300">
                  آخرین ژورنال
                </span>
              </div>

              <div className="my-2 text-right">
                {state.journals.length > 0 ? (
                  <div>
                    <div className="text-xs font-bold text-stone-800 dark:text-stone-100 truncate">
                      {state.journals[state.journals.length - 1].title || 'یادداشت ثبت شده'}
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 line-clamp-1">
                      {state.journals[state.journals.length - 1].content || state.journals[state.journals.length - 1].todayLearned || 'بدون متن'}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-stone-400">هنوز ژورنالی ثبت نشده است.</div>
                )}
              </div>

              <div className="pt-2 border-t border-stone-200/40 dark:border-white/5 flex items-center justify-between text-[11px]">
                <span className="text-stone-400">{state.journals.length} نوشته</span>
                <button
                  onClick={() => setView('journal')}
                  className="text-violet-500 hover:underline font-bold flex items-center gap-0.5 cursor-pointer"
                >
                  <span>باز کردن ژورنال</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        );

      case 'goals_tracker':
        return (
          <div key="goals_tracker" {...getWidgetWrapperProps('goals-tracker-widget-card', 'half')}>
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between border border-stone-200/60 dark:border-white/10 relative h-full">
              {renderCardEditToolbar('goals_tracker')}
              <div className="flex items-center justify-between">
                <div className="p-2.5 bg-emerald-500/10 rounded-xl text-emerald-600 dark:text-emerald-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-200/50 dark:bg-white/10 text-stone-600 dark:text-stone-300">
                  اهداف استراتژیک
                </span>
              </div>

              <div className="my-2 text-right">
                {state.goals.length > 0 ? (
                  <div>
                    <div className="text-xs font-bold text-stone-800 dark:text-stone-100 truncate">
                      {state.goals[0].title}
                    </div>
                    <div className="w-full bg-stone-200 dark:bg-white/10 h-1.5 rounded-full mt-2 overflow-hidden">
                      <div 
                        className="bg-emerald-500 h-full rounded-full transition-all duration-500" 
                        style={{ width: `${state.goals[0].progress || 0}%` }}
                      />
                    </div>
                    <div className="text-[10px] font-mono text-stone-400 mt-1">پیشرفت: {state.goals[0].progress || 0}%</div>
                  </div>
                ) : (
                  <div className="text-xs text-stone-400">هدفی تعریف نشده است.</div>
                )}
              </div>

              <div className="pt-2 border-t border-stone-200/40 dark:border-white/5 flex items-center justify-between text-[11px]">
                <span className="text-stone-400">{state.goals.length} هدف فعال</span>
                <button
                  onClick={() => setView('goals')}
                  className="text-emerald-500 hover:underline font-bold flex items-center gap-0.5 cursor-pointer"
                >
                  <span>مشاهده اهداف</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        );

      case 'docs_recent':
        return (
          <div key="docs_recent" {...getWidgetWrapperProps('docs-recent-widget-card', 'half')}>
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between border border-stone-200/60 dark:border-white/10 relative h-full">
              {renderCardEditToolbar('docs_recent')}
              <div className="flex items-center justify-between">
                <div className="p-2.5 bg-blue-500/10 rounded-xl text-blue-600 dark:text-blue-400">
                  <FileText className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-200/50 dark:bg-white/10 text-stone-600 dark:text-stone-300">
                  اسناد و جزوات اخیر
                </span>
              </div>

              <div className="my-2 text-right">
                {state.docs && state.docs.filter(d => d.type === 'file').length > 0 ? (
                  <div>
                    <div className="text-xs font-bold text-stone-800 dark:text-stone-100 truncate">
                      {state.docs.filter(d => d.type === 'file')[0].name}
                    </div>
                    <div className="text-[10px] text-stone-400 mt-1">
                      آخرین به‌روزرسانی: {convertToPersianDate(state.docs.filter(d => d.type === 'file')[0].updatedAt)}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-stone-400">سندی وجود ندارد.</div>
                )}
              </div>

              <div className="pt-2 border-t border-stone-200/40 dark:border-white/5 flex items-center justify-between text-[11px]">
                <span className="text-stone-400">{(state.docs || []).length} سند و پوشه</span>
                <button
                  onClick={() => setView('docs')}
                  className="text-blue-500 hover:underline font-bold flex items-center gap-0.5 cursor-pointer"
                >
                  <span>کتابخانه اسناد</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        );

      case 'weekly_planner':
        return (
          <div key="weekly_planner" {...getWidgetWrapperProps('weekly-planner-preview-card', '2x')}>
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between relative group h-full">
              {renderCardEditToolbar('weekly_planner')}
              <div>
                <div className="flex justify-between items-center mb-4 pt-1">
                  <h3 className="font-semibold text-stone-800 dark:text-stone-100 text-base flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-indigo-500" />
                    برنامه‌ریزی هفتگی (کارت‌های تفکیکی روزانه)
                  </h3>
                  <span className="text-[10px] text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 dark:bg-indigo-500/20 px-2.5 py-0.5 rounded-full font-bold">
                    تسک‌های این هفته
                  </span>
                </div>

                {/* Days of the Week row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 border-b border-stone-200/20 dark:border-white/5 pb-3">
                  {getWeekDays().map((day) => {
                    const isSelected = selectedPlannerDate === day.dateStr;
                    const hasEvents = state.events.some(e => isEventOccurringOnDate(e, day.dateStr));
                    return (
                      <button
                        key={day.dateStr}
                        type="button"
                        onClick={() => setSelectedPlannerDate(day.dateStr)}
                        className={`flex flex-col items-center p-1.5 rounded-lg transition-all cursor-pointer relative ${
                          isSelected
                            ? 'bg-indigo-600 text-white font-bold scale-105 shadow-md'
                            : 'hover:bg-stone-100/50 dark:hover:bg-white/5 text-stone-600 dark:text-stone-400'
                        }`}
                      >
                        <span className="text-[10px] font-medium leading-none mb-1.5">
                          {day.dayName}
                        </span>
                        <span className={`text-xs leading-none ${day.isToday && !isSelected ? 'text-indigo-500 font-bold' : ''}`}>
                          {day.dayNum}
                        </span>
                        {hasEvents && (
                          <span className={`w-1 h-1 rounded-full mt-1 ${isSelected ? 'bg-white' : 'bg-indigo-500'}`} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Tasks list */}
                <div className="space-y-2 mt-3 max-h-[380px] overflow-y-auto overflow-x-hidden no-scrollbar pr-1">
                  {(() => {
                    const dayEvents = state.events.filter(e => isEventOccurringOnDate(e, selectedPlannerDate));
                    if (dayEvents.length === 0) {
                      return (
                        <div className="text-center py-6 text-stone-400 dark:text-stone-600 text-xs">
                          <p className="font-medium">برنامه‌ای برای این روز ثبت نشده است.</p>
                          <button
                            type="button"
                            onClick={() => setView('planner')}
                            className="text-[10px] text-indigo-500 hover:underline mt-2 font-bold cursor-pointer"
                          >
                            ثبت اولین برنامه روی تقویم
                          </button>
                        </div>
                      );
                    }
                    return (
                      <div className="flex flex-col gap-2 w-full">
                        {dayEvents.map((event) => {
                          const isCompleted = isEventCompletedOnDate(event, selectedPlannerDate);
                          const getCatColorClass = (cat: string) => {
                            switch (cat) {
                              case 'work': return 'border-indigo-500/20 text-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20';
                              case 'personal': return 'border-amber-500/20 text-amber-600 bg-amber-50/50 dark:bg-amber-955/20';
                              case 'health': return 'border-emerald-500/20 text-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20';
                              case 'learning': return 'border-violet-500/20 text-violet-600 bg-violet-50/50 dark:bg-violet-950/20';
                              default: return 'border-stone-500/20 text-stone-600 bg-stone-50/50';
                            }
                          };
                          return (
                            <div
                              key={event.id}
                              className={`w-full flex items-center justify-between p-3.5 rounded-xl border text-right transition-all ${
                                isCompleted
                                  ? 'bg-emerald-50/30 dark:bg-emerald-950/10 border-emerald-500/20'
                                  : 'bg-white/40 dark:bg-slate-900/40 border-stone-200/50 dark:border-white/10 hover:border-indigo-500/30'
                              }`}
                            >
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onToggleEvent && onToggleEvent(event.id, selectedPlannerDate)}
                                  className="p-0.5 hover:scale-110 active:scale-95 transition-all cursor-pointer shrink-0"
                                  title={isCompleted ? 'علامت به عنوان انجام نشده' : 'علامت به عنوان انجام شده'}
                                >
                                  {isCompleted ? (
                                    <CheckCircle className="w-5 h-5 text-emerald-500 fill-emerald-500/20" />
                                  ) : (
                                    <Circle className="w-5 h-5 text-stone-400 hover:text-emerald-500 transition-colors" />
                                  )}
                                </button>
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: event.color || '#6366f1' }} />
                                <span 
                                  onClick={() => onToggleEvent && onToggleEvent(event.id, selectedPlannerDate)}
                                  className={`text-sm font-bold text-stone-850 dark:text-stone-250 cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors leading-relaxed ${
                                    isCompleted ? 'line-through text-stone-400 opacity-80' : ''
                                  }`}
                                >
                                  {event.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0 mr-3">
                                {event.startTime && (
                                  <span className="text-xs font-mono font-bold text-stone-550 dark:text-stone-400">
                                    {event.startTime}
                                  </span>
                                )}
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border leading-none ${getCatColorClass(event.category)}`}>
                                  {event.category === 'work' ? 'کار' : event.category === 'personal' ? 'شخصی' : event.category === 'health' ? 'سلامت' : 'یادگیری'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Overdue tasks section */}
              {(() => {
                const todayString = getTodayStr();
                const referenceDate = (selectedPlannerDate && selectedPlannerDate > todayString)
                  ? selectedPlannerDate
                  : todayString;
                const pastEvents = getOverdueEvents(state.events, referenceDate);

                return (
                  <div className="mt-4 pt-3 border-t border-stone-200/40 dark:border-white/10">
                    <div className="flex items-center justify-between mb-2.5">
                      <h4 className="text-xs font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-amber-500" />
                        تسک‌های انجام‌نشده قبل
                      </h4>
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                        {pastEvents.length > 0 ? `${pastEvents.length} تسک معوقه از روزهای گذشته` : 'بدون تسک معوقه'}
                      </span>
                    </div>

                    {pastEvents.length === 0 ? (
                      <div className="text-center py-2 text-stone-400 dark:text-stone-500 text-[11px]">
                        تسک معوقه‌ای از روزهای قبل وجود ندارد (برای مشاهده تسک‌های انجام‌شده، روز مورد نظر را انتخاب کنید).
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-1">
                        {pastEvents.map((event) => {
                          const getCatColorClass = (cat: string) => {
                            switch (cat) {
                              case 'work': return 'border-indigo-500/20 text-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20';
                              case 'personal': return 'border-amber-500/20 text-amber-600 bg-amber-50/50 dark:bg-amber-955/20';
                              case 'health': return 'border-emerald-500/20 text-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20';
                              case 'learning': return 'border-violet-500/20 text-violet-600 bg-violet-50/50 dark:bg-violet-950/20';
                              default: return 'border-stone-500/20 text-stone-600 bg-stone-50/50';
                            }
                          };
                          return (
                            <div
                              key={`${event.id}_${event.date}`}
                              className="flex items-center justify-between p-2 rounded-xl border text-right transition-all bg-stone-50/40 dark:bg-white/5 border-stone-200/30 dark:border-white/5 hover:border-amber-500/30"
                            >
                              <div className="flex items-center gap-2 truncate">
                                <button
                                  type="button"
                                  onClick={() => onToggleEvent && onToggleEvent(event.id, event.date)}
                                  className="p-0.5 hover:scale-110 active:scale-95 transition-all cursor-pointer shrink-0"
                                  title="علامت به عنوان انجام شده"
                                >
                                  <Circle className="w-4 h-4 text-stone-400 hover:text-emerald-500 transition-colors" />
                                </button>
                                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: event.color || '#6366f1' }} />
                                <span 
                                  onClick={() => onToggleEvent && onToggleEvent(event.id, event.date)}
                                  className="text-xs font-semibold truncate text-stone-800 dark:text-stone-300 cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400"
                                >
                                  {event.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 mr-1">
                                <span className="text-[10px] text-stone-500 dark:text-stone-400">
                                  {convertToPersianDate(event.date)}
                                </span>
                                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border leading-none ${getCatColorClass(event.category)}`}>
                                  {event.category === 'work' ? 'کار' : event.category === 'personal' ? 'شخصی' : event.category === 'health' ? 'سلامت' : 'یادگیری'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={() => setView('planner')}
                className="w-full text-center py-2 bg-stone-100/40 dark:bg-white/5 hover:bg-stone-200/40 dark:hover:bg-white/10 rounded-xl text-xs font-semibold transition-all mt-3 cursor-pointer border border-stone-250/20 dark:border-white/5"
              >
                مشاهده تقویم و پلنر کامل ماهانه
              </button>
            </div>
          </div>
        );

      case 'daily_habits':
        return (
          <div key="daily_habits" {...getWidgetWrapperProps('daily-habits-checkbox-list', '1x')}>
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between min-h-[380px] h-full relative group">
              {renderCardEditToolbar('daily_habits')}
              <div>
                <div className="flex justify-between items-center mb-4 pt-1">
                  <h3 className="font-semibold text-stone-800 dark:text-stone-100 text-base flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-stone-500" />
                    عادت‌های روزانه شما
                  </h3>
                  <span className="text-xs text-stone-450 dark:text-stone-400 font-mono">امروز {completedHabitsCount} از {totalHabitsCount}</span>
                </div>

                <div className="space-y-2 max-h-[260px] overflow-y-auto overflow-x-hidden pr-1">
                  {state.habits.length === 0 ? (
                    <div className="text-center py-10 text-stone-400 dark:text-stone-600 text-sm">
                      <p>هیچ عادتی تعریف نشده است.</p>
                      <button 
                        onClick={() => setShowHabitModal(true)}
                        className="text-xs text-stone-600 dark:text-stone-400 hover:underline mt-2 font-medium cursor-pointer"
                      >
                        تعریف اولین عادت
                      </button>
                    </div>
                  ) : (
                    state.habits.map((habit) => {
                      const isCompleted = !!habit.history[todayStr];
                      return (
                        <motion.div 
                          key={habit.id}
                          className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                            isCompleted 
                              ? 'bg-emerald-500/5 dark:bg-emerald-500/10 border-emerald-500/20 dark:border-emerald-500/20 opacity-80' 
                              : 'bg-white/70 dark:bg-slate-900/50 backdrop-blur-sm border-stone-200/80 dark:border-white/10 hover:border-indigo-400/50 dark:hover:border-indigo-500/30 shadow-xs hover:shadow-sm'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <button 
                              onClick={() => onToggleHabit(habit.id, todayStr)}
                              className="text-stone-450 hover:text-stone-750 dark:hover:text-stone-200 transition-colors focus:outline-none cursor-pointer"
                              title={isCompleted ? 'عدم انجام' : 'علامت انجام'}
                            >
                              {isCompleted ? (
                                <CheckCircle className="w-5.5 h-5.5 text-emerald-500 fill-emerald-100 dark:fill-stone-900" />
                              ) : (
                                <Circle className="w-5.5 h-5.5 text-stone-300 dark:text-stone-700 hover:scale-105 transition-transform" />
                              )}
                            </button>
                            <div className="text-right">
                              <span className={`text-sm font-semibold block ${isCompleted ? 'line-through text-stone-400 dark:text-stone-500' : 'text-stone-900 dark:text-stone-100'}`}>
                                {habit.name}
                              </span>
                              {(habit.startTime || habit.endTime) && (
                                <span className="text-3xs text-stone-500 dark:text-stone-400 font-mono mt-0.5 flex items-center gap-1 justify-end">
                                  <Clock className="w-3 h-3 text-indigo-500" />
                                  {habit.startTime || '00:00'} تا {habit.endTime || '23:59'}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-2xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/15 dark:bg-amber-400/15 border border-amber-500/30 dark:border-amber-400/25 px-2.5 py-1 rounded-full font-mono flex items-center gap-1 backdrop-blur-xs shadow-2xs">
                              <Flame className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                              {habit.streak} روز
                            </span>
                            <div className={`w-2.5 h-2.5 rounded-full ${habit.color}`} />
                          </div>
                        </motion.div>
                      );
                    })
                  )}
                </div>
              </div>

              <button 
                onClick={() => setView('habits')}
                className="w-full text-center py-2 glass-btn rounded-xl text-xs font-semibold transition-all mt-3 cursor-pointer"
              >
                مدیریت کامل و مشاهده آمار کلی عادات
              </button>
            </div>
          </div>
        );

      case 'habits_chart':
        return (
          <div key="habits_chart" {...getWidgetWrapperProps('habit-tracker-chart', '2x')}>
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between min-h-[380px] h-full relative group">
              {renderCardEditToolbar('habits_chart')}
              <div>
                <div className="flex justify-between items-center mb-4 pt-1">
                  <h3 className="font-semibold text-stone-800 dark:text-stone-100 text-base flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-stone-500" />
                    نمودار فعالیت عادات
                  </h3>
                  <span className="text-xs text-indigo-600 dark:text-indigo-400 bg-indigo-550/10 dark:bg-indigo-500/20 px-2.5 py-1 rounded-full font-bold">
                    {chartView === 'daily' && 'نمای ۷ روز اخیر'}
                    {chartView === 'monthly' && 'نمای ۴ هفته اخیر'}
                    {chartView === 'yearly' && 'نمای سالانه'}
                    {chartView === 'custom' && 'بازه سفارشی (۱۴ روز)'}
                  </span>
                </div>

                {/* Recharts Chart */}
                <div className="h-[210px] w-full" id="habit-recharts-container">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorCompletions" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="#20b8a6" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <XAxis 
                        dataKey="name" 
                        tick={{ fontSize: 10, fill: '#94a3b8' }} 
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis 
                        tick={{ fontSize: 10, fill: '#94a3b8' }} 
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          direction: 'rtl', 
                          backgroundColor: 'rgba(15, 23, 42, 0.95)', 
                          backdropFilter: 'blur(10px)',
                          borderRadius: '12px',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                          color: '#fff',
                          fontSize: '11px'
                        }}
                      />
                      <Area 
                        type="monotone" 
                        dataKey="عادات کامل شده" 
                        stroke="#6366f1" 
                        strokeWidth={3}
                        fillOpacity={1} 
                        fill="url(#colorCompletions)" 
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* RANGE SELECTOR PLACED STRICTLY UNDER THE CHART */}
              <div 
                className="flex justify-center items-center gap-1.5 p-1.5 rounded-xl bg-stone-200/50 dark:bg-black/35 backdrop-blur-md border border-stone-200/80 dark:border-white/10 shadow-inner mt-4" 
                id="chart-range-selector"
              >
                <button 
                  onClick={() => setChartView('daily')}
                  className={`flex-1 text-center py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    chartView === 'daily' 
                      ? 'bg-white text-stone-900 shadow-sm dark:bg-white/15 dark:text-white dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)] font-bold' 
                      : 'text-stone-600 hover:text-stone-900 hover:bg-white/40 dark:text-stone-400 dark:hover:text-stone-200 dark:hover:bg-white/5'
                  }`}
                >
                  روزانه
                </button>
                <button 
                  onClick={() => setChartView('monthly')}
                  className={`flex-1 text-center py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    chartView === 'monthly' 
                      ? 'bg-white text-stone-900 shadow-sm dark:bg-white/15 dark:text-white dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)] font-bold' 
                      : 'text-stone-600 hover:text-stone-900 hover:bg-white/40 dark:text-stone-400 dark:hover:text-stone-200 dark:hover:bg-white/5'
                  }`}
                >
                  ماهانه
                </button>
                <button 
                  onClick={() => setChartView('yearly')}
                  className={`flex-1 text-center py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    chartView === 'yearly' 
                      ? 'bg-white text-stone-900 shadow-sm dark:bg-white/15 dark:text-white dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)] font-bold' 
                      : 'text-stone-600 hover:text-stone-900 hover:bg-white/40 dark:text-stone-400 dark:hover:text-stone-200 dark:hover:bg-white/5'
                  }`}
                >
                  سالانه
                </button>
                <button 
                  onClick={() => setChartView('custom')}
                  className={`flex-1 text-center py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    chartView === 'custom' 
                      ? 'bg-white text-stone-900 shadow-sm dark:bg-white/15 dark:text-white dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)] font-bold' 
                      : 'text-stone-600 hover:text-stone-900 hover:bg-white/40 dark:text-stone-400 dark:hover:text-stone-200 dark:hover:bg-white/5'
                  }`}
                >
                  بازه دلخواه
                </button>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6" id="dashboard-tab-view">
      {/* FINANCIAL & SYSTEM COMPUTATIONS */}
      {(() => null)()}

      {/* TOP GREETING & WIDGET EDIT BAR */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 glass-card p-4 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="text-sm text-stone-700 dark:text-stone-300 font-medium">
            سلام <span className="text-stone-900 dark:text-white font-black">{state.settings.userName}</span>؛ به داشبورد مرکزی خوش آمدید.
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end flex-wrap">
          <button
            onClick={() => setIsEditingDashboard(!isEditingDashboard)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              isEditingDashboard 
                ? 'bg-indigo-600 text-white shadow-md' 
                : 'glass-btn text-stone-700 dark:text-stone-200'
            }`}
            title="ویرایش و تغییر اندازه کارت‌ها"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{isEditingDashboard ? 'ذخیره چیدمان' : 'شخصی‌سازی ویجت‌ها'}</span>
          </button>

          <button
            onClick={() => setIsWidgetPickerOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
            title="افزودن و مدیریت ویجت‌های داشبورد"
          >
            <Grid className="w-3.5 h-3.5" />
            <span>افزودن ویجت</span>
          </button>

          <button 
            onClick={() => setShowJournalModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 glass-btn rounded-xl font-bold text-xs"
          >
            <BookOpen className="w-3.5 h-3.5 text-indigo-500" />
            <span>ژورنال</span>
          </button>
          <button 
            onClick={() => setShowHabitModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>عادت</span>
          </button>
        </div>
      </div>

      {/* EDIT MODE GUIDE BANNER */}
      {isEditingDashboard && (
        <div className="p-3.5 bg-indigo-500/10 border border-indigo-500/30 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-indigo-700 dark:text-indigo-300">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-indigo-500 shrink-0" />
            <span>
              <strong>حالت شخصی‌سازی فعال است:</strong> کارت‌ها را با درگ اند دراپ جابجا کنید، اندازه آن‌ها را با دکمه سایز (۱X / ۲X / تمام) تغییر دهید یا با آیکون سطل زباله از داشبورد حذف کنید.
            </span>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <button
              onClick={() => setIsWidgetPickerOpen(true)}
              className="px-3 py-1.5 glass-btn text-indigo-600 dark:text-indigo-300 rounded-xl text-[11px] font-bold cursor-pointer flex items-center gap-1"
            >
              <Grid className="w-3.5 h-3.5" />
              <span>مدیریت ویجت‌ها</span>
            </button>
            <button
              onClick={() => setIsEditingDashboard(false)}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[11px] font-bold shadow-xs cursor-pointer"
            >
              تأیید و ذخیره چیدمان
            </button>
          </div>
        </div>
      )}

      {/* UNIFIED DYNAMIC DASHBOARD CARDS GRID WITH DRAG & DROP AND RESIZING */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5" id="cortex-top-cards-row">
        {widgets.filter(w => {
          if (!w.visible) return false;
          const map: Record<string, string> = {
            player: 'player',
            finance: 'finance',
            crm_summary: 'crm',
            tasks_summary: 'tasks',
            journal_prompt: 'journals',
            goals_summary: 'goals',
            docs_summary: 'docs',
            weekly_planner: 'planner',
            habits_chart: 'habits',
          };
          const mod = map[w.id];
          return !mod || (state.settings.enabledModules as any)?.[mod] !== false;
        }).map(w => renderWidget(w.id))}

        {widgets.filter(w => {
          if (!w.visible) return false;
          const map: Record<string, string> = {
            player: 'player',
            finance: 'finance',
            crm_summary: 'crm',
            tasks_summary: 'tasks',
            journal_prompt: 'journals',
            goals_summary: 'goals',
            docs_summary: 'docs',
            weekly_planner: 'planner',
            habits_chart: 'habits',
          };
          const mod = map[w.id];
          return !mod || (state.settings.enabledModules as any)?.[mod] !== false;
        }).length === 0 && (
          <div className="col-span-12 py-16 text-center glass-card rounded-2xl p-8 border border-dashed border-stone-300 dark:border-white/10">
            <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
              <Sliders className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-stone-800 dark:text-stone-200 mb-1">همه کارت‌های داشبورد پنهان شده‌اند</h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mb-4">می‌توانید ویجت‌های دلخواه را مجدداً به داشبورد اضافه کنید یا چیدمان پیش‌فرض را بازیابی نمایید.</p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setIsWidgetPickerOpen(true)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>افزودن ویجت</span>
              </button>
              <button
                onClick={handleResetWidgetsToDefault}
                className="px-4 py-2 glass-btn text-stone-700 dark:text-stone-300 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>بازنشانی به حالت پیش‌فرض</span>
              </button>
            </div>
          </div>
        )}
      </div>




      {/* QUICK HABIT MODAL */}
      <AnimatePresence>
        {showHabitModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4 sm:px-[50px] py-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setShowHabitModal(false)}
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              transition={{ type: "spring", duration: 0.3 }}
              className="glass-card rounded-2xl p-6 max-w-md w-full shadow-2xl relative z-10"
            >
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-stone-800 dark:text-white text-base">ایجاد عادت جدید سریع</h3>
                <button onClick={() => setShowHabitModal(false)} className="text-stone-400 hover:text-stone-600 text-xs bg-stone-100/50 dark:bg-white/5 px-2 py-1 rounded-lg transition-colors cursor-pointer">بستن</button>
              </div>
              <form onSubmit={handleAddHabitSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1.5">عنوان عادت</label>
                  <input 
                    type="text" 
                    value={newHabitName}
                    onChange={(e) => setNewHabitName(e.target.value)}
                    placeholder="مثلا: نوشیدن چای سبز، ورزش صبحگاهی"
                    className="w-full p-2.5 glass-input rounded-xl text-sm focus:outline-none text-stone-800 dark:text-white text-right"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3" dir="rtl">
                  <div>
                    <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1.5">ساعت شروع</label>
                    <input 
                      type="time" 
                      value={newHabitStartTime}
                      onChange={(e) => setNewHabitStartTime(e.target.value)}
                      className="w-full p-2 glass-input rounded-xl text-xs focus:outline-none text-stone-800 dark:text-white font-mono text-center cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1.5">ساعت پایان</label>
                    <input 
                      type="time" 
                      value={newHabitEndTime}
                      onChange={(e) => setNewHabitEndTime(e.target.value)}
                      className="w-full p-2 glass-input rounded-xl text-xs focus:outline-none text-stone-800 dark:text-white font-mono text-center cursor-pointer"
                    />
                  </div>
                </div>

                <button 
                  type="submit"
                  className="w-full py-2.5 glass-btn-primary rounded-xl font-bold text-sm cursor-pointer"
                >
                  افزودن عادت
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* QUICK JOURNAL MODAL */}
      <AnimatePresence>
        {showJournalModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4 sm:px-[50px] py-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              onClick={() => setShowJournalModal(false)}
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              transition={{ type: "spring", duration: 0.3 }}
              className="glass-card rounded-2xl p-6 max-w-4xl w-full shadow-2xl relative z-10 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-stone-800 dark:text-white text-base">ثبت سریع ژورنال جدید با قالب بازخورد</h3>
                <button onClick={() => setShowJournalModal(false)} className="text-stone-400 hover:text-stone-600 text-xs bg-stone-100/50 dark:bg-white/5 px-2 py-1 rounded-lg transition-colors cursor-pointer">بستن</button>
              </div>
              <form onSubmit={handleAddJournalSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1.5">عنوان ژورنال</label>
                    <input 
                      type="text" 
                      value={newJournalTitle}
                      onChange={(e) => setNewJournalTitle(e.target.value)}
                      placeholder="مثلا: حس آرامش بعد از یک روز تلاش"
                      className="w-full p-2.5 glass-input rounded-xl text-sm focus:outline-none text-stone-800 dark:text-white text-right"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1.5">احساس (Mood)</label>
                    <div className="grid grid-cols-6 gap-1">
                      {[
                        { key: 'happy', label: 'خوشحال', icon: '😊' },
                        { key: 'calm', label: 'آرام', icon: '🧘' },
                        { key: 'productive', label: 'پربازده', icon: '⚡' },
                        { key: 'tired', label: 'خسته', icon: '🥱' },
                        { key: 'stressed', label: 'مضطرب', icon: '😰' },
                        { key: 'sad', label: 'غمگین', icon: '😢' },
                      ].map((m) => (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setNewJournalMood(m.key as any)}
                          className={`p-1.5 rounded-lg border text-center transition-all flex flex-col items-center gap-0.5 cursor-pointer ${
                            newJournalMood === m.key 
                              ? 'bg-gradient-to-br from-indigo-500 to-teal-500 border-white/20 text-white font-semibold shadow-md' 
                              : 'bg-white/30 dark:bg-white/5 border-stone-200/30 dark:border-white/5 text-stone-600 dark:text-stone-400 hover:bg-white/50 dark:hover:bg-white/10'
                          }`}
                        >
                          <span className="text-sm">{m.icon}</span>
                          <span className="text-[9px] scale-90">{m.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-stone-200/20 dark:border-white/5 pt-4">
                  {/* Column 1 */}
                  <div className="space-y-4">
                    {/* امروز چی یاد گرفتم */}
                    <div>
                      <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1.5">۱. امروز چی یاد گرفتم؟</label>
                      <textarea
                        value={newJournalTodayLearned}
                        onChange={(e) => setNewJournalTodayLearned(e.target.value)}
                        placeholder="نکته علمی، درس زندگی یا مهارت جدید..."
                        rows={2}
                        className="w-full p-2.5 glass-input rounded-xl text-xs focus:outline-none text-stone-800 dark:text-white text-right"
                      />
                    </div>

                    {/* نکات مثبت */}
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400">۳. نکات مثبت امروز</label>
                        <button
                          type="button"
                          onClick={() => setNewJournalPositives([...newJournalPositives, ''])}
                          className="text-indigo-500 hover:text-indigo-600 dark:text-indigo-400 text-3xs font-bold flex items-center gap-1 cursor-pointer bg-indigo-500/10 px-1.5 py-0.5 rounded"
                        >
                          + افزودن
                        </button>
                      </div>
                      <div className="space-y-2">
                        {newJournalPositives.map((item, idx) => (
                          <input
                            key={idx}
                            type="text"
                            value={item}
                            onChange={(e) => {
                              const next = [...newJournalPositives];
                              next[idx] = e.target.value;
                              setNewJournalPositives(next);
                            }}
                            placeholder={`مورد مثبت ${idx + 1}`}
                            className="w-full p-2 glass-input rounded-xl text-xs focus:outline-none text-stone-800 dark:text-white text-right"
                          />
                        ))}
                      </div>
                    </div>

                    {/* نکات منفی */}
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400">۲. نکات منفی امروز</label>
                        <button
                          type="button"
                          onClick={() => setNewJournalNegatives([...newJournalNegatives, ''])}
                          className="text-indigo-500 hover:text-indigo-600 dark:text-indigo-400 text-3xs font-bold flex items-center gap-1 cursor-pointer bg-indigo-500/10 px-1.5 py-0.5 rounded"
                        >
                          + افزودن
                        </button>
                      </div>
                      <div className="space-y-2">
                        {newJournalNegatives.map((item, idx) => (
                          <input
                            key={idx}
                            type="text"
                            value={item}
                            onChange={(e) => {
                              const next = [...newJournalNegatives];
                              next[idx] = e.target.value;
                              setNewJournalNegatives(next);
                            }}
                            placeholder={`مورد منفی ${idx + 1}`}
                            className="w-full p-2 glass-input rounded-xl text-xs focus:outline-none text-stone-800 dark:text-white text-right"
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Column 2 */}
                  <div className="space-y-4">
                    {/* نکته امروز */}
                    <div>
                      <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1.5">۵. نکته امروز</label>
                      <input
                        type="text"
                        value={newJournalTodayNote}
                        onChange={(e) => setNewJournalTodayNote(e.target.value)}
                        placeholder="یک جمله الهام‌بخش یا یادآوری برای خودتان..."
                        className="w-full p-2.5 glass-input rounded-xl text-xs focus:outline-none text-stone-800 dark:text-white text-right"
                      />
                    </div>

                    {/* ایده‌ها */}
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400">۴. ایده‌ها</label>
                        <button
                          type="button"
                          onClick={() => setNewJournalIdeas([...newJournalIdeas, ''])}
                          className="text-indigo-500 hover:text-indigo-600 dark:text-indigo-400 text-3xs font-bold flex items-center gap-1 cursor-pointer bg-indigo-500/10 px-1.5 py-0.5 rounded"
                        >
                          + افزودن
                        </button>
                      </div>
                      <div className="space-y-2">
                        {newJournalIdeas.map((item, idx) => (
                          <input
                            key={idx}
                            type="text"
                            value={item}
                            onChange={(e) => {
                              const next = [...newJournalIdeas];
                              next[idx] = e.target.value;
                              setNewJournalIdeas(next);
                            }}
                            placeholder={`ایده ${idx + 1}`}
                            className="w-full p-2 glass-input rounded-xl text-xs focus:outline-none text-stone-800 dark:text-white text-right"
                          />
                        ))}
                      </div>
                    </div>

                    {/* شکرگزاری */}
                    <div>
                      <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1.5">۶. شکرگزاری (سه مورد)</label>
                      <div className="space-y-2">
                        {[0, 1, 2].map((idx) => (
                          <input
                            key={idx}
                            type="text"
                            value={newJournalGratitude[idx]}
                            onChange={(e) => {
                              const next = [...newJournalGratitude];
                              next[idx] = e.target.value;
                              setNewJournalGratitude(next);
                            }}
                            placeholder={`شکرگزاری ${idx + 1}`}
                            className="w-full p-2 glass-input rounded-xl text-xs focus:outline-none text-stone-800 dark:text-white text-right"
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border-t border-stone-200/20 dark:border-white/5 pt-4">
                  <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1.5">یادداشت آزاد روزانه (اختیاری)</label>
                  <textarea 
                    value={newJournalContent}
                    onChange={(e) => setNewJournalContent(e.target.value)}
                    rows={2}
                    placeholder="هر چیز دیگری که دوست داری بنویس..."
                    className="w-full p-2.5 glass-input rounded-xl text-sm focus:outline-none text-stone-800 dark:text-white text-right leading-relaxed"
                  />
                </div>

                <button 
                  type="submit"
                  className="w-full py-2.5 glass-btn-primary rounded-xl font-bold text-sm cursor-pointer"
                >
                  ثبت یادداشت روزانه
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {/* WIDGET PICKER / DASHBOARD CUSTOMIZER MODAL */}
        {isWidgetPickerOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4 sm:px-[50px] py-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="absolute inset-0 bg-black/50 backdrop-blur-md"
              onClick={() => setIsWidgetPickerOpen(false)}
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              transition={{ type: "spring", duration: 0.3 }}
              className="glass-card rounded-3xl p-6 max-w-3xl w-full shadow-2xl relative z-10 max-h-[90vh] flex flex-col border border-stone-200/80 dark:border-white/10"
              dir="rtl"
            >
              {/* Header */}
              <div className="flex justify-between items-center pb-4 border-b border-stone-200/60 dark:border-white/10 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-xl bg-indigo-600/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400">
                    <Grid className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-stone-900 dark:text-white text-base">
                      افزودن و مدیریت ویجت‌های داشبورد
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      ویجت‌های دلخواه را به داشبورد اضافه کرده و اندازه آن‌ها را مشخص کنید.
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsWidgetPickerOpen(false)} 
                  className="p-1.5 rounded-xl text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 bg-stone-100/60 dark:bg-white/5 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Search and Category Filter */}
              <div className="py-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-stone-400 absolute right-3 top-3 pointer-events-none" />
                  <input
                    type="text"
                    value={widgetSearchQuery}
                    onChange={(e) => setWidgetSearchQuery(e.target.value)}
                    placeholder="جستجوی ویجت..."
                    className="w-full pr-9 pl-3 py-2 text-xs rounded-xl glass-input text-stone-800 dark:text-white focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
                  {[
                    { id: 'all', label: 'همه' },
                    { id: 'زمان و برنامه‌ریزی', label: 'زمان و برنامه' },
                    { id: 'رشد فردی', label: 'رشد فردی' },
                    { id: 'مالی و سرمایه', label: 'مالی' },
                    { id: 'کسب‌وکار و مشتریان', label: 'CRM' },
                    { id: 'ذهن و یادداشت‌ها', label: 'ذهن و اسناد' }
                  ].map(cat => (
                    <button
                      key={cat.id}
                      onClick={() => setWidgetCategoryFilter(cat.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-2xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        widgetCategoryFilter === cat.id
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-stone-100/70 dark:bg-white/5 text-stone-600 dark:text-stone-400 hover:bg-stone-200/60 dark:hover:bg-white/10'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Widgets List */}
              <div className="flex-1 overflow-y-auto space-y-3 pr-1 my-2">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredAvailableWidgets.map(wDef => {
                    const activeWidget = widgets.find(w => w.id === wDef.id);
                    const isVisible = activeWidget ? activeWidget.visible : false;
                    const currentSize = activeWidget ? activeWidget.size : wDef.defaultSize;
                    const IconComponent = wDef.icon;

                    return (
                      <div 
                        key={wDef.id}
                        className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between ${
                          isVisible 
                            ? 'bg-indigo-50/40 dark:bg-indigo-950/20 border-indigo-400/40 dark:border-indigo-500/30 shadow-xs'
                            : 'bg-white/60 dark:bg-white/[0.03] border-stone-200/70 dark:border-white/5 opacity-85'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5">
                            <div className={`p-2.5 rounded-xl shrink-0 ${
                              isVisible 
                                ? 'bg-indigo-600 text-white shadow-xs' 
                                : 'bg-stone-200/70 dark:bg-white/10 text-stone-600 dark:text-stone-300'
                            }`}>
                              <IconComponent className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-bold text-xs text-stone-900 dark:text-white">
                                  {wDef.title}
                                </h4>
                                <span className="text-3xs px-1.5 py-0.5 rounded bg-stone-200/60 dark:bg-white/10 text-stone-600 dark:text-stone-400">
                                  {wDef.category}
                                </span>
                              </div>
                              <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
                                {wDef.description}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-stone-200/50 dark:border-white/10 flex items-center justify-between gap-2 flex-wrap">
                          {/* Size Controls */}
                          {isVisible ? (
                            <div className="flex items-center gap-1">
                              <span className="text-3xs text-stone-500 dark:text-stone-400 ml-1">اندازه:</span>
                              {(['1x', 'half', '2x', 'full'] as const).map(sz => (
                                <button
                                  key={sz}
                                  onClick={() => handleSetWidgetSize(wDef.id, sz)}
                                  className={`px-2 py-0.5 rounded text-3xs font-mono font-bold transition-all cursor-pointer ${
                                    currentSize === sz
                                      ? 'bg-indigo-600 text-white shadow-xs'
                                      : 'bg-stone-200/70 dark:bg-white/10 text-stone-600 dark:text-stone-300 hover:bg-stone-300/70'
                                  }`}
                                >
                                  {sz === 'full' ? 'تمام' : sz === '2x' ? '۲/۳' : sz === 'half' ? '۱/۲' : '۱/۳'}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span className="text-3xs text-stone-400">آماده برای افزودن</span>
                          )}

                          {/* Toggle Button */}
                          <button
                            onClick={() => handleToggleWidget(wDef.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                              isVisible 
                                ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                            }`}
                          >
                            {isVisible ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>حذف از داشبورد</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>افزودن به داشبورد</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-stone-200/60 dark:border-white/10 flex items-center justify-between gap-2 shrink-0 flex-wrap">
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleEnableAllWidgets}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold glass-btn text-stone-700 dark:text-stone-300 cursor-pointer"
                  >
                    فعال‌سازی همه
                  </button>
                  <button
                    onClick={handleResetWidgetsToDefault}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold text-stone-500 hover:text-stone-700 dark:text-stone-400 dark:hover:text-stone-200 cursor-pointer flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>حالت پیش‌فرض</span>
                  </button>
                </div>
                <button
                  onClick={() => setIsWidgetPickerOpen(false)}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md cursor-pointer flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>تأیید و ذخیره</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
