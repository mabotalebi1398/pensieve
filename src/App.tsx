/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, Flame, Calendar, Clock, Smile, BookOpen, Music, 
  Settings as SettingsIcon, Brain, LayoutDashboard, Menu, X, 
  Sun, Moon, ShieldAlert, ChevronLeft, ChevronRight, BookMarked,
  Target, StickyNote, Wallet, Bell, Lock, Briefcase, CheckSquare, FileText, Cpu
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  AppState, Habit, Journal, Track, PlannerEvent, FocusSession, 
  Settings, Book, Goal, Note, FinanceTransaction, AssetItem, BudgetLimit, LoanItem,
  CRMCustomer, CRMOrder, DocFileItem, DashboardWidgetConfig
} from './types';
import { loadSavedState, saveStateToStorage, DEFAULT_TRACKS, INITIAL_STATE, getTodayStr, migrateAndStripLegacyApiKey } from './utils';
import { restoreAllOfflineTrackUrls, removeAudioFromOfflineStorage } from './utils/audioStorage';
import { openTaskWidgetNative, sendLiveStatusNative } from './lib/secureKey';

// Subcomponents
import Dashboard from './components/Dashboard';
import Finance from './components/Finance';
import CRM from './components/CRM';
import TaskManager from './components/TaskManager';
import TaskWidget from './components/TaskWidget';
import DocsManager from './components/DocsManager';
import Habits from './components/Habits';
import JournalComponent from './components/Journal';
import FocusTimer from './components/FocusTimer';
import Planner from './components/Planner';
import PlayerManager from './components/PlayerManager';
import SettingsComponent from './components/Settings';
import MCPManager from './components/MCPManager';
import BooksComponent from './components/Books';
import GoalsComponent from './components/Goals';
import NotesComponent from './components/Notes';
import { 
  fetchLatestDirectoryBackup, 
  sendBackupOnExit, 
  saveBackupToDirectory 
} from './lib/directorySync';
import { getPersistentStateNative, setPersistentStateNative, onStateUpdatedNative } from './lib/secureKey';
import { AppModuleId, MCPServerConfig } from './types';

export default function App() {
  // Core state
  const [state, setState] = useState<AppState>(loadSavedState());
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  // Keep a reference to current state for exit / unmount backup handlers
  const stateRef = useRef(state);
  stateRef.current = state;

  // Toast notification state
  const [toastNotification, setToastNotification] = useState<{ id: number; title: string; body: string } | null>(null);

  const triggerToastNotification = (title: string, body: string) => {
    setToastNotification({ id: Date.now(), title, body });
    setTimeout(() => {
      setToastNotification(prev => (prev && prev.id === Date.now() ? null : prev));
    }, 5000);
  };
  const [currentTrack, setCurrentTrack] = useState<Track | null>(state.tracks[0] || null);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Restore offline tracks from IndexedDB on startup
  useEffect(() => {
    async function restoreOffline() {
      if (state.tracks && state.tracks.length > 0) {
        const restored = await restoreAllOfflineTrackUrls(state.tracks);
        // Check if any url changed
        const hasChanges = restored.some((t, i) => t.url !== state.tracks[i]?.url);
        if (hasChanges) {
          setState(prev => ({
            ...prev,
            tracks: restored
          }));
          if (currentTrack) {
            const updatedCurrent = restored.find(t => t.id === currentTrack.id);
            if (updatedCurrent) setCurrentTrack(updatedCurrent);
          }
        }
      }
    }
    restoreOffline();
  }, []);

  // Save state on changes (localStorage + persistent native store for cross-port continuity)
  useEffect(() => {
    saveStateToStorage(state);
    try {
      const safeState = state?.settings && 'customApiKey' in (state.settings as any)
        ? { ...state, settings: { ...state.settings, customApiKey: undefined } }
        : state;
      setPersistentStateNative(JSON.stringify(safeState));
    } catch {}
  }, [state]);

  // Synchronize state across ports / persistent storage on startup and live IPC updates
  useEffect(() => {
    let isMounted = true;
    async function syncAcrossPorts() {
      const diskStateStr = await getPersistentStateNative();
      if (diskStateStr && isMounted) {
        try {
          const parsed = JSON.parse(diskStateStr);
          if (parsed && typeof parsed === 'object') {
            const localSaved = localStorage.getItem('pensiv_app_state');
            // If local storage is fresh/empty or persistent file is available, import it
            if (!localSaved || localSaved.length < 50) {
              handleImportState(parsed);
              saveStateToStorage(parsed);
              return;
            }
          }
        } catch (e) {
          console.warn('Error reading persistent state:', e);
        }
      }
      const currentLocal = localStorage.getItem('pensiv_app_state');
      if (currentLocal) {
        setPersistentStateNative(currentLocal);
      }
    }
    syncAcrossPorts();

    const unsubscribe = onStateUpdatedNative(async () => {
      if (!isMounted) return;
      const diskStateStr = await getPersistentStateNative();
      if (!diskStateStr) return;
      try {
        const parsed = JSON.parse(diskStateStr);
        if (parsed && typeof parsed === 'object') {
          const currentLocal = localStorage.getItem('pensiv_app_state');
          if (currentLocal !== diskStateStr) {
            setState(prev => ({ ...prev, ...parsed }));
            saveStateToStorage(parsed);
          }
        }
      } catch {}
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  // Audio element initialization
  useEffect(() => {
    audioRef.current = new Audio();
    
    // Auto play next track when current ends
    const handleEnded = () => {
      handleNextTrack();
    };
    audioRef.current.addEventListener('ended', handleEnded);

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeEventListener('ended', handleEnded);
      }
    };
  }, [state.tracks, currentTrack]);

  // Audio synchronization play state
  useEffect(() => {
    if (!audioRef.current) return;
    if (currentTrack) {
      const resolvedTarget = currentTrack.url.startsWith('/') 
        ? window.location.origin + currentTrack.url 
        : currentTrack.url;
      if (audioRef.current.src !== resolvedTarget) {
        audioRef.current.src = resolvedTarget;
      }
      if (isPlaying) {
        audioRef.current.play().catch(e => {
          console.log('Audio playback waiting for user click/tap gesture interaction.');
          setIsPlaying(false);
        });
      } else {
        audioRef.current.pause();
      }
    } else {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  }, [currentTrack, isPlaying]);

  // Sync theme (dark / light / auto system) across the application
  useEffect(() => {
    const root = document.documentElement;
    const mode = state.settings?.theme || 'dark';
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark = mode === 'dark' || (mode === 'auto' && media.matches);
      root.classList.toggle('dark', isDark);
      root.classList.toggle('light', !isDark);
      root.dataset.theme = isDark ? 'dark' : 'light';
      root.style.colorScheme = isDark ? 'dark' : 'light';
    };

    applyTheme();
    if (mode === 'auto') {
      media.addEventListener('change', applyTheme);
      return () => media.removeEventListener('change', applyTheme);
    }
  }, [state.settings?.theme]);

  // State modification Handlers

  // Toggle habit check-off for specific date
  const handleToggleHabit = (habitId: string, date: string) => {
    setState(prev => {
      const updatedHabits = prev.habits.map(h => {
        if (h.id === habitId) {
          const newHistory = { ...h.history };
          const isCompletingNow = !newHistory[date];
          newHistory[date] = isCompletingNow;

          // Re-calculate streaks
          let currentStreak = h.streak;
          if (date === getTodayStr()) {
            currentStreak = isCompletingNow ? currentStreak + 1 : Math.max(0, currentStreak - 1);
          }
          const maxStreak = Math.max(h.maxStreak, currentStreak);

          return {
            ...h,
            history: newHistory,
            streak: currentStreak,
            maxStreak
          };
        }
        return h;
      });
      return { ...prev, habits: updatedHabits };
    });
  };

  // Add new habit (quick or detailed)
  const handleAddHabit = (name: string, description: string, category: string, color: string, startTime?: string, endTime?: string) => {
    const newHabit: Habit = {
      id: 'h_' + Date.now(),
      name,
      description,
      category,
      streak: 0,
      maxStreak: 0,
      history: {},
      color,
      createdAt: new Date().toISOString(),
      startTime,
      endTime
    };
    setState(prev => ({
      ...prev,
      habits: [newHabit, ...prev.habits]
    }));
  };

  const handleDeleteHabit = (habitId: string) => {
    setState(prev => ({
      ...prev,
      habits: prev.habits.filter(h => h.id !== habitId)
    }));
  };

  const handleUpdateHabit = (updatedHabit: Habit) => {
    setState(prev => ({
      ...prev,
      habits: prev.habits.map(h => h.id === updatedHabit.id ? updatedHabit : h)
    }));
  };

  // Add journal entry
  const handleAddJournal = (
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
  ) => {
    const newJournal: Journal = {
      id: 'j_' + Date.now(),
      title,
      content,
      mood,
      tags,
      date: getTodayStr(),
      createdAt: new Date().toISOString(),
      todayLearned,
      negatives,
      positives,
      ideas,
      todayNote,
      gratitude
    };
    setState(prev => ({
      ...prev,
      journals: [...prev.journals, newJournal]
    }));
  };

  const handleDeleteJournal = (journalId: string) => {
    setState(prev => ({
      ...prev,
      journals: prev.journals.filter(j => j.id !== journalId)
    }));
  };

  // Add focus session
  const handleAddFocusSession = (durationMinutes: number, mode: 'work' | 'short_break' | 'long_break') => {
    const newSession: FocusSession = {
      id: 's_' + Date.now(),
      durationMinutes,
      date: getTodayStr(),
      mode,
      completed: true,
      timestamp: new Date().toISOString()
    };
    setState(prev => ({
      ...prev,
      focusSessions: [newSession, ...prev.focusSessions]
    }));
  };

  // Helper to compute next recurring date
  const calculateNextRecurringDate = (
    dateStr: string,
    recurring?: 'none' | 'daily' | 'weekly' | 'monthly',
    recurringDaysOfWeek?: number[],
    recurringDayOfMonth?: number
  ): string => {
    if (!recurring || recurring === 'none') return dateStr;
    
    const current = new Date(dateStr + 'T00:00:00');
    
    if (recurring === 'daily') {
      current.setDate(current.getDate() + 1);
      return current.toISOString().slice(0, 10);
    }
    
    if (recurring === 'weekly') {
      if (recurringDaysOfWeek && recurringDaysOfWeek.length > 0) {
        // Find nearest next day matching one of the selected week days
        let next = new Date(current);
        for (let i = 1; i <= 14; i++) {
          next.setDate(next.getDate() + 1);
          if (recurringDaysOfWeek.includes(next.getDay())) {
            return next.toISOString().slice(0, 10);
          }
        }
      }
      current.setDate(current.getDate() + 7);
      return current.toISOString().slice(0, 10);
    }
    
    if (recurring === 'monthly') {
      if (recurringDayOfMonth && recurringDayOfMonth >= 1 && recurringDayOfMonth <= 31) {
        let targetYear = current.getFullYear();
        let targetMonth = current.getMonth() + 1;
        if (targetMonth > 11) {
          targetMonth = 0;
          targetYear++;
        }
        const maxDaysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
        const targetDay = Math.min(recurringDayOfMonth, maxDaysInTargetMonth);
        const nextDate = new Date(targetYear, targetMonth, targetDay);
        return nextDate.toISOString().slice(0, 10);
      }
      current.setMonth(current.getMonth() + 1);
      return current.toISOString().slice(0, 10);
    }
    
    return dateStr;
  };

  // Add planner event with recurring support
  const handleAddEvent = (
    title: string, 
    date: string, 
    startTime: string, 
    category: any, 
    color?: string, 
    recurring?: any,
    recurringDaysOfWeek?: number[],
    recurringDayOfMonth?: number
  ) => {
    const newEvent: PlannerEvent = {
      id: 'e_' + Date.now(),
      title,
      date,
      startTime,
      category,
      completed: false,
      color,
      recurring: recurring || 'none',
      recurringDaysOfWeek,
      recurringDayOfMonth
    };
    setState(prev => ({
      ...prev,
      events: [...prev.events, newEvent]
    }));
  };

  const handleToggleEvent = (eventId: string, onDate?: string) => {
    setState(prev => ({
      ...prev,
      events: prev.events.map(e => {
        if (e.id === eventId) {
          const isRecurring = Boolean(e.recurring && e.recurring !== 'none');
          const targetDate = onDate || (isRecurring ? getTodayStr() : (e.date || getTodayStr()));
          if (isRecurring) {
            const completedDates = e.completedDates || [];
            const isCompletedThisDate = completedDates.includes(targetDate) || (e.date === targetDate && e.completed);
            const nextCompletedDates = isCompletedThisDate
              ? completedDates.filter(d => d !== targetDate)
              : [...completedDates.filter(d => d !== targetDate), targetDate];
            return {
              ...e,
              completedDates: nextCompletedDates,
              completed: nextCompletedDates.includes(getTodayStr())
            };
          } else {
            const nextCompleted = !e.completed;
            const completedDates = e.completedDates || [];
            const nextCompletedDates = nextCompleted
              ? (completedDates.includes(e.date) ? completedDates : [...completedDates, e.date])
              : completedDates.filter(d => d !== e.date && d !== targetDate);
            return {
              ...e,
              completed: nextCompleted,
              completedDates: nextCompletedDates
            };
          }
        }
        return e;
      })
    }));
  };

  const handleUpdateEvent = (
    eventId: string,
    updates: Partial<Pick<PlannerEvent, 'title' | 'startTime' | 'category'>>
  ) => {
    setState(prev => ({
      ...prev,
      events: prev.events.map(e => (e.id === eventId ? { ...e, ...updates } : e))
    }));
  };

  const handleDeleteEvent = (eventId: string) => {
    setState(prev => ({
      ...prev,
      events: prev.events.filter(e => e.id !== eventId)
    }));
  };

  // Settings update
  const handleUpdateSettings = (updated: Partial<Settings>) => {
    setState(prev => ({
      ...prev,
      settings: { ...prev.settings, ...updated }
    }));
  };

  // Import whole Backup state
  const handleImportState = (rawState: any) => {
    try {
      const incoming =
        rawState?.state && typeof rawState.state === 'object'
          ? rawState.state
          : rawState?.data && typeof rawState.data === 'object'
          ? rawState.data
          : rawState;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        setToastNotification({ title: 'خطای بازیابی بکاپ', body: 'ساختار فایل JSON معتبر نیست.' });
        return;
      }

      const arr = <T,>(val: unknown, fallback: T[]): T[] => (Array.isArray(val) ? val : fallback);
      const mergedSettings = {
        ...INITIAL_STATE.settings,
        ...(incoming.settings && typeof incoming.settings === 'object' ? incoming.settings : {}),
        enabledModules: {
          ...INITIAL_STATE.settings.enabledModules,
          ...(incoming.settings?.enabledModules && typeof incoming.settings.enabledModules === 'object'
            ? incoming.settings.enabledModules
            : {}),
        },
      };

      const normalized: AppState = {
        ...INITIAL_STATE,
        ...incoming,
        habits: arr(incoming.habits, INITIAL_STATE.habits),
        journals: arr(incoming.journals, INITIAL_STATE.journals),
        plannerEvents: arr(incoming.plannerEvents, INITIAL_STATE.plannerEvents),
        focusSessions: arr(incoming.focusSessions, INITIAL_STATE.focusSessions),
        tracks: arr(incoming.tracks, DEFAULT_TRACKS),
        books: arr(incoming.books, INITIAL_STATE.books),
        goals: arr(incoming.goals, INITIAL_STATE.goals),
        notes: arr(incoming.notes, INITIAL_STATE.notes),
        financeTransactions: arr(incoming.financeTransactions, INITIAL_STATE.financeTransactions),
        assets: arr(incoming.assets, INITIAL_STATE.assets),
        budgets: arr(incoming.budgets, INITIAL_STATE.budgets),
        loans: arr(incoming.loans, INITIAL_STATE.loans || []),
        crmCustomers: arr(incoming.crmCustomers, INITIAL_STATE.crmCustomers),
        crmOrders: arr(incoming.crmOrders, INITIAL_STATE.crmOrders),
        docs: arr(incoming.docs, INITIAL_STATE.docs),
        mcpServers:
          Array.isArray(incoming.mcpServers) && incoming.mcpServers.length > 0
            ? incoming.mcpServers
            : INITIAL_STATE.mcpServers,
        dashboardWidgets:
          Array.isArray(incoming.dashboardWidgets) && incoming.dashboardWidgets.length > 0
            ? incoming.dashboardWidgets
            : INITIAL_STATE.dashboardWidgets,
        settings: mergedSettings,
      };

      const cleaned = migrateAndStripLegacyApiKey(normalized);
      setState(cleaned);
      saveStateToStorage(cleaned);
      if (cleaned.tracks && cleaned.tracks.length > 0) {
        setCurrentTrack(cleaned.tracks[0]);
      }
    } catch (err) {
      console.error('Failed to import backup state:', err);
      setToastNotification({ title: 'خطای بازیابی بکاپ', body: 'بازیابی فایل JSON ناموفق بود. فایل سالم انتخاب کنید.' });
    }
  };

  // Cross-OS Directory Auto-Load on startup
  useEffect(() => {
    let isMounted = true;
    async function autoLoadFromDirectory() {
      const autoLoad = state.settings.autoLoadOnStartup !== false;
      if (!autoLoad) return;

      try {
        const res = await fetchLatestDirectoryBackup(state.settings.syncDirectoryPath);
        if (res.ok && res.state && isMounted) {
          const backupTime = res.mtime || (res.metadata?.exportedAt ? new Date(res.metadata.exportedAt).getTime() : 0);
          const localLastSave = parseInt(localStorage.getItem('pensiv_last_local_save_time') || '0', 10);

          // If backup is newer than local or if local state was fresh
          if (backupTime > localLastSave || !localStorage.getItem('pensiv_last_local_save_time')) {
            handleImportState(res.state);
          }
        }
      } catch (err) {
        console.warn('Directory auto-load notice:', err);
      }
    }
    autoLoadFromDirectory();
    return () => { isMounted = false; };
  }, []);

  // Record local save timestamp on changes & sync JSON database in real time (debounced)
  const isFirstLiveSyncRef = useRef(true);
  useEffect(() => {
    localStorage.setItem('pensiv_last_local_save_time', Date.now().toString());
    if (isFirstLiveSyncRef.current) {
      isFirstLiveSyncRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      saveBackupToDirectory(
        stateRef.current,
        stateRef.current.settings.syncDirectoryPath,
        'live_sync'
      ).catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, [state]);

  // Cross-OS Directory Auto-Backup on Project Exit (beforeunload / pagehide)
  useEffect(() => {
    const handleExit = () => {
      if (stateRef.current.settings.autoBackupOnExit !== false) {
        sendBackupOnExit(stateRef.current, stateRef.current.settings.syncDirectoryPath);
      }
    };

    window.addEventListener('beforeunload', handleExit);
    window.addEventListener('pagehide', handleExit);

    return () => {
      window.removeEventListener('beforeunload', handleExit);
      window.removeEventListener('pagehide', handleExit);
    };
  }, []);

  // Periodic background auto-backup to directory every 5 minutes
  useEffect(() => {
    const interval = setInterval(() => {
      if (stateRef.current.settings.autoPeriodicBackup !== false) {
        saveBackupToDirectory(stateRef.current, stateRef.current.settings.syncDirectoryPath, 'auto_sync')
          .then(res => {
            if (res.ok) {
              setState(prev => ({
                ...prev,
                settings: {
                  ...prev.settings,
                  lastDirectorySyncTime: new Date().toLocaleTimeString('fa-IR')
                }
              }));
            }
          })
          .catch(() => {});
      }
    }, 5 * 60 * 1000);

    return () => clearInterval(interval);
  }, []);

  // Add custom player track
  const handleAddTrack = (title: string, artist: string, url: string, coverUrl: string, isOffline?: boolean, customId?: string) => {
    const newTrack: Track = {
      id: customId || ('t_' + Date.now()),
      title,
      artist,
      url,
      coverUrl,
      isOffline
    };
    setState(prev => ({
      ...prev,
      tracks: [...(prev.tracks || []).filter(t => t.id !== newTrack.id), newTrack]
    }));
  };

  const handleAddBatchTracks = (newTracks: Track[]) => {
    setState(prev => {
      const existingIds = new Set((prev.tracks || []).map(t => t.id));
      const existingUrls = new Set((prev.tracks || []).map(t => t.url));
      const toAdd = newTracks.filter(t => !existingIds.has(t.id) && !existingUrls.has(t.url));
      return {
        ...prev,
        tracks: [...(prev.tracks || []), ...toAdd]
      };
    });
  };

  const handleDeleteTrack = (trackId: string) => {
    // Stop if active track is being deleted
    if (currentTrack?.id === trackId) {
      setIsPlaying(false);
      setCurrentTrack(null);
    }
    setState(prev => ({
      ...prev,
      tracks: prev.tracks.filter(t => t.id !== trackId)
    }));
  };

  // Player controls
  const handleTogglePlay = () => {
    setIsPlaying(!isPlaying);
  };

  const handleNextTrack = () => {
    if (state.tracks.length === 0) return;
    const currentIndex = state.tracks.findIndex(t => t.id === currentTrack?.id);
    const nextIndex = (currentIndex + 1) % state.tracks.length;
    setCurrentTrack(state.tracks[nextIndex]);
    setIsPlaying(true);
  };

  const handlePrevTrack = () => {
    if (state.tracks.length === 0) return;
    const currentIndex = state.tracks.findIndex(t => t.id === currentTrack?.id);
    const prevIndex = currentIndex <= 0 ? state.tracks.length - 1 : currentIndex - 1;
    setCurrentTrack(state.tracks[prevIndex]);
    setIsPlaying(true);
  };

  // Books handlers
  const handleAddBook = (bookData: Omit<Book, 'id'>) => {
    const newBook: Book = { ...bookData, id: 'b_' + Date.now() };
    setState(prev => ({ ...prev, books: [newBook, ...(prev.books || [])] }));
  };

  const handleUpdateBook = (updatedBook: Book) => {
    setState(prev => ({
      ...prev,
      books: (prev.books || []).map(b => b.id === updatedBook.id ? updatedBook : b)
    }));
  };

  const handleDeleteBook = (id: string) => {
    setState(prev => ({
      ...prev,
      books: (prev.books || []).filter(b => b.id !== id)
    }));
  };

  // Goals handlers
  const handleAddGoal = (goalData: Omit<Goal, 'id'>) => {
    const newGoal: Goal = { ...goalData, id: 'g_' + Date.now() };
    setState(prev => ({ ...prev, goals: [newGoal, ...(prev.goals || [])] }));
  };

  const handleUpdateGoal = (updatedGoal: Goal) => {
    setState(prev => ({
      ...prev,
      goals: (prev.goals || []).map(g => g.id === updatedGoal.id ? updatedGoal : g)
    }));
  };

  const handleDeleteGoal = (id: string) => {
    setState(prev => ({
      ...prev,
      goals: (prev.goals || []).filter(g => g.id !== id)
    }));
  };

  const handleToggleGoalMilestone = (goalId: string, milestoneId: string) => {
    setState(prev => ({
      ...prev,
      goals: (prev.goals || []).map(g => {
        if (g.id !== goalId) return g;
        const updatedMilestones = (g.milestones || []).map(m => {
          if (m.id !== milestoneId) return m;
          return { ...m, completed: !m.completed };
        });
        const completedCount = updatedMilestones.filter(m => m.completed).length;
        const progress = updatedMilestones.length > 0 ? Math.round((completedCount / updatedMilestones.length) * 100) : g.progress;
        return {
          ...g,
          milestones: updatedMilestones,
          progress
        };
      })
    }));
  };

  // Notes handlers
  const handleAddNote = (noteData: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString().split('T')[0];
    const newNote: Note = {
      ...noteData,
      id: 'nt_' + Date.now(),
      createdAt: now,
      updatedAt: now
    };
    setState(prev => ({ ...prev, notes: [newNote, ...(prev.notes || [])] }));
  };

  const handleUpdateNote = (updatedNote: Note) => {
    setState(prev => ({
      ...prev,
      notes: (prev.notes || []).map(n => n.id === updatedNote.id ? updatedNote : n)
    }));
  };

  const handleDeleteNote = (id: string) => {
    setState(prev => ({
      ...prev,
      notes: (prev.notes || []).filter(n => n.id !== id)
    }));
  };

  // CRM Handlers
  const handleAddCrmCustomer = (custData: Omit<CRMCustomer, 'id' | 'createdAt'>) => {
    const newCust: CRMCustomer = {
      ...custData,
      id: 'cust_' + Date.now(),
      createdAt: new Date().toISOString()
    };
    setState(prev => ({ ...prev, crmCustomers: [newCust, ...(prev.crmCustomers || [])] }));
  };

  const handleUpdateCrmCustomer = (updatedCust: CRMCustomer) => {
    setState(prev => ({
      ...prev,
      crmCustomers: (prev.crmCustomers || []).map(c => c.id === updatedCust.id ? updatedCust : c)
    }));
  };

  const handleDeleteCrmCustomer = (id: string) => {
    setState(prev => ({
      ...prev,
      crmCustomers: (prev.crmCustomers || []).filter(c => c.id !== id),
      crmOrders: (prev.crmOrders || []).filter(o => o.customerId !== id)
    }));
  };

  const handleAddCrmOrder = (orderData: Omit<CRMOrder, 'id' | 'createdAt'>) => {
    const newOrder: CRMOrder = {
      ...orderData,
      id: 'ord_' + Date.now(),
      createdAt: new Date().toISOString()
    };
    setState(prev => ({ ...prev, crmOrders: [newOrder, ...(prev.crmOrders || [])] }));
  };

  const handleUpdateCrmOrder = (updatedOrder: CRMOrder) => {
    setState(prev => ({
      ...prev,
      crmOrders: (prev.crmOrders || []).map(o => o.id === updatedOrder.id ? updatedOrder : o)
    }));
  };

  const handleDeleteCrmOrder = (id: string) => {
    setState(prev => ({
      ...prev,
      crmOrders: (prev.crmOrders || []).filter(o => o.id !== id)
    }));
  };

  // Docs Handlers
  const handleAddDocItem = (itemData: Omit<DocFileItem, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const newItem: DocFileItem = {
      ...itemData,
      id: 'doc_' + Date.now(),
      createdAt: now,
      updatedAt: now
    };
    setState(prev => ({ ...prev, docs: [...(prev.docs || []), newItem] }));
  };

  const handleUpdateDocItem = (updatedItem: DocFileItem) => {
    setState(prev => ({
      ...prev,
      docs: (prev.docs || []).map(d => d.id === updatedItem.id ? { ...updatedItem, updatedAt: new Date().toISOString() } : d)
    }));
  };

  const handleDeleteDocItem = (id: string) => {
    setState(prev => {
      const idsToDelete = new Set<string>([id]);
      let changed = true;
      const allDocs = prev.docs || [];
      while (changed) {
        changed = false;
        allDocs.forEach(d => {
          if (d.parentId && idsToDelete.has(d.parentId) && !idsToDelete.has(d.id)) {
            idsToDelete.add(d.id);
            changed = true;
          }
        });
      }
      return {
        ...prev,
        docs: allDocs.filter(d => !idsToDelete.has(d.id))
      };
    });
  };

  // Finance Transactions Handlers
  const handleAddFinanceTx = (txData: Omit<FinanceTransaction, 'id' | 'createdAt'>) => {
    const newTx: FinanceTransaction = {
      ...txData,
      id: 'tx_' + Date.now(),
      createdAt: new Date().toISOString()
    };
    setState(prev => ({
      ...prev,
      financeTransactions: [newTx, ...(prev.financeTransactions || [])]
    }));
  };

  const handleUpdateFinanceTx = (updatedTx: FinanceTransaction) => {
    setState(prev => ({
      ...prev,
      financeTransactions: (prev.financeTransactions || []).map(t => t.id === updatedTx.id ? updatedTx : t)
    }));
  };

  const handleDeleteFinanceTx = (id: string) => {
    setState(prev => ({
      ...prev,
      financeTransactions: (prev.financeTransactions || []).filter(t => t.id !== id)
    }));
  };

  // Assets Handlers
  const handleAddAsset = (assetData: Omit<AssetItem, 'id' | 'updatedAt'>) => {
    const newAsset: AssetItem = {
      ...assetData,
      id: 'ast_' + Date.now(),
      updatedAt: getTodayStr()
    };
    setState(prev => ({
      ...prev,
      assets: [newAsset, ...(prev.assets || [])]
    }));
  };

  const handleUpdateAsset = (updatedAsset: AssetItem) => {
    setState(prev => ({
      ...prev,
      assets: (prev.assets || []).map(a => a.id === updatedAsset.id ? updatedAsset : a)
    }));
  };

  const handleDeleteAsset = (id: string) => {
    setState(prev => ({
      ...prev,
      assets: (prev.assets || []).filter(a => a.id !== id)
    }));
  };

  // Budgets Handlers
  const handleSaveBudget = (budget: BudgetLimit) => {
    setState(prev => {
      const existing = (prev.budgets || []).filter(b => b.category !== budget.category);
      return {
        ...prev,
        budgets: [...existing, budget]
      };
    });
  };

  const handleDeleteBudget = (id: string) => {
    setState(prev => ({
      ...prev,
      budgets: (prev.budgets || []).filter(b => b.id !== id)
    }));
  };

  // Loans Handlers
  const handleAddLoan = (loanData: Omit<LoanItem, 'id' | 'createdAt'>) => {
    const newLoan: LoanItem = {
      ...loanData,
      id: 'ln_' + Date.now(),
      createdAt: new Date().toISOString()
    };
    setState(prev => ({
      ...prev,
      loans: [newLoan, ...(prev.loans || [])]
    }));
  };

  const handleUpdateLoan = (updatedLoan: LoanItem) => {
    setState(prev => ({
      ...prev,
      loans: (prev.loans || []).map(l => l.id === updatedLoan.id ? updatedLoan : l)
    }));
  };

  const handleDeleteLoan = (id: string) => {
    setState(prev => ({
      ...prev,
      loans: (prev.loans || []).filter(l => l.id !== id)
    }));
  };

  const handlePayInstallment = (loanId: string) => {
    setState(prev => ({
      ...prev,
      loans: (prev.loans || []).map(l => {
        if (l.id === loanId && l.paidInstallments < l.totalInstallments) {
          return {
            ...l,
            paidInstallments: l.paidInstallments + 1
          };
        }
        return l;
      })
    }));
  };

  // Render core views helper
  const renderActiveView = () => {
    switch (activeTab) {
      case 'dashboard':
        return (
          <Dashboard 
            state={state}
            onToggleHabit={handleToggleHabit}
            onToggleEvent={handleToggleEvent}
            onAddQuickHabit={(name, category, color, startTime, endTime) => handleAddHabit(name, '', category, color, startTime, endTime)}
            onAddQuickJournal={handleAddJournal}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            onNextTrack={handleNextTrack}
            onPrevTrack={handlePrevTrack}
            setView={setActiveTab}
            onUpdateDashboardWidgets={(widgets) => setState(prev => ({ ...prev, dashboardWidgets: widgets }))}
          />
        );
      case 'finance':
        return (
          <Finance
            transactions={state.financeTransactions || []}
            assets={state.assets || []}
            budgets={state.budgets || []}
            loans={state.loans || []}
            onAddTransaction={handleAddFinanceTx}
            onUpdateTransaction={handleUpdateFinanceTx}
            onDeleteTransaction={handleDeleteFinanceTx}
            onAddAsset={handleAddAsset}
            onUpdateAsset={handleUpdateAsset}
            onDeleteAsset={handleDeleteAsset}
            onSaveBudget={handleSaveBudget}
            onDeleteBudget={handleDeleteBudget}
            onAddLoan={handleAddLoan}
            onUpdateLoan={handleUpdateLoan}
            onDeleteLoan={handleDeleteLoan}
            onPayInstallment={handlePayInstallment}
          />
        );
      case 'crm':
        return (
          <CRM
            customers={state.crmCustomers || []}
            orders={state.crmOrders || []}
            onAddCustomer={handleAddCrmCustomer}
            onUpdateCustomer={handleUpdateCrmCustomer}
            onDeleteCustomer={handleDeleteCrmCustomer}
            onAddOrder={handleAddCrmOrder}
            onUpdateOrder={handleUpdateCrmOrder}
            onDeleteOrder={handleDeleteCrmOrder}
          />
        );
      case 'tasks':
        return (
          <TaskManager
            state={state}
            onToggleEvent={handleToggleEvent}
            onAddEvent={(eventData) => handleAddEvent(
              eventData.title,
              eventData.date,
              eventData.startTime,
              eventData.category,
              eventData.color,
              eventData.recurring,
              eventData.recurringDaysOfWeek,
              eventData.recurringDayOfMonth
            )}
            onDeleteEvent={handleDeleteEvent}
            onToggleGoalMilestone={handleToggleGoalMilestone}
          />
        );
      case 'habits':
        return (
          <Habits 
            habits={state.habits}
            onToggleHabit={handleToggleHabit}
            onAddHabit={handleAddHabit}
            onDeleteHabit={handleDeleteHabit}
            onUpdateHabit={handleUpdateHabit}
          />
        );
      case 'journal':
        return (
          <JournalComponent 
            journals={state.journals}
            onAddJournal={handleAddJournal}
            onDeleteJournal={handleDeleteJournal}
          />
        );
      case 'focus':
        return (
          <FocusTimer 
            focusSessions={state.focusSessions}
            onAddFocusSession={handleAddFocusSession}
            tracks={state.tracks}
          />
        );
      case 'planner':
        return (
          <Planner 
            events={state.events}
            onAddEvent={handleAddEvent}
            onToggleEvent={handleToggleEvent}
            onDeleteEvent={handleDeleteEvent}
          />
        );
      case 'books':
        return (
          <BooksComponent
            books={state.books || []}
            onAddBook={handleAddBook}
            onUpdateBook={handleUpdateBook}
            onDeleteBook={handleDeleteBook}
          />
        );
      case 'goals':
        return (
          <GoalsComponent
            goals={state.goals || []}
            onAddGoal={handleAddGoal}
            onUpdateGoal={handleUpdateGoal}
            onDeleteGoal={handleDeleteGoal}
          />
        );
      case 'docs':
        return (
          <DocsManager
            docs={state.docs || []}
            onAddDocItem={handleAddDocItem}
            onUpdateDocItem={handleUpdateDocItem}
            onDeleteDocItem={handleDeleteDocItem}
          />
        );
      case 'notes':
        return (
          <NotesComponent
            notes={state.notes || []}
            onAddNote={handleAddNote}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
          />
        );
      case 'music':
        return (
          <PlayerManager 
            tracks={state.tracks}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            onSelectTrack={(track) => { setCurrentTrack(track); setIsPlaying(true); }}
            onTogglePlay={handleTogglePlay}
            onNextTrack={handleNextTrack}
            onPrevTrack={handlePrevTrack}
            onAddTrack={handleAddTrack}
            onAddBatchTracks={handleAddBatchTracks}
            onDeleteTrack={handleDeleteTrack}
          />
        );
      case 'mcp':
        return (
          <MCPManager
            servers={state.mcpServers || []}
            onUpdateServers={(servers) => setState(prev => ({ ...prev, mcpServers: servers }))}
          />
        );
      case 'settings':
        return (
          <SettingsComponent 
            settings={state.settings}
            onUpdateSettings={handleUpdateSettings}
            onImportState={handleImportState}
            currentState={state}
            onTestNotification={triggerToastNotification}
          />
        );
      default:
        return <div className="text-center py-12">نمای پیش‌فرض یافت نشد</div>;
    }
  };

  const allNavItems: { id: string; moduleId?: AppModuleId; label: string; icon: any }[] = [
    { id: 'dashboard', label: 'داشبورد اصلی', icon: LayoutDashboard },
    { id: 'finance', moduleId: 'finance', label: 'داشبورد مالی و سرمایه', icon: Wallet },
    { id: 'crm', moduleId: 'crm', label: 'مدیریت سفارش‌ها و CRM', icon: Briefcase },
    { id: 'tasks', moduleId: 'tasks', label: 'مدیریت تسک‌ها', icon: CheckSquare },
    { id: 'planner', moduleId: 'planner', label: 'پلنر و تقویم', icon: Calendar },
    { id: 'habits', moduleId: 'habits', label: 'عادات روزانه', icon: Flame },
    { id: 'journal', moduleId: 'journals', label: 'بازخورد ژورنال', icon: BookOpen },
    { id: 'books', moduleId: 'books', label: 'کتاب‌ها', icon: BookMarked },
    { id: 'goals', moduleId: 'goals', label: 'هدف‌ها', icon: Target },
    { id: 'notes', moduleId: 'notes', label: 'نوت‌ها', icon: StickyNote },
    { id: 'docs', moduleId: 'docs', label: 'جزوه‌نویسی و اسناد', icon: FileText },
    { id: 'focus', moduleId: 'focus', label: 'تایمر تمرکز', icon: Brain },
    { id: 'music', moduleId: 'player', label: 'آهنگ‌های من', icon: Music },
    { id: 'mcp', moduleId: 'mcp', label: 'سرورهای MCP', icon: Cpu },
    { id: 'settings', label: 'تنظیمات', icon: SettingsIcon },
  ];

  // Dynamic filtering based on enabled modules
  const navItems = allNavItems.filter(item => {
    if (!item.moduleId) return true;
    return state.settings.enabledModules?.[item.moduleId] !== false;
  });

  const isTaskWidgetMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('widget') === 'tasks';

  useEffect(() => {
    if (isTaskWidgetMode) return;
    sendLiveStatusNative({
      isPlaying,
      trackTitle: currentTrack?.title || '',
    });
  }, [isTaskWidgetMode, isPlaying, currentTrack?.title]);

  useEffect(() => {
    if (isTaskWidgetMode) return;
    const unsub = window.pensivSecure?.onPlayerCommand?.((action) => {
      if (action === 'toggle') {
        if (!currentTrack && state.tracks.length > 0) {
          setCurrentTrack(state.tracks[0]);
          setIsPlaying(true);
        } else {
          setIsPlaying((prev) => !prev);
        }
      } else if (action === 'next') {
        handleNextTrack();
      } else if (action === 'prev') {
        handlePrevTrack();
      }
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [isTaskWidgetMode, currentTrack, state.tracks]);

  const hasAutoLaunchedDockRef = useRef(false);
  useEffect(() => {
    if (isTaskWidgetMode || hasAutoLaunchedDockRef.current) return;
    hasAutoLaunchedDockRef.current = true;
    const timer = window.setTimeout(() => {
      if (state.settings.desktopDockEnabled !== false) {
        openTaskWidgetNative();
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [isTaskWidgetMode, state.settings.desktopDockEnabled]);

  useEffect(() => {
    const scaleMap: Record<NonNullable<Settings['uiScale']>, string> = {
      '1x': '0.9',
      '2x': '1',
      '3x': '1.15',
      '4x': '1.3',
    };
    const fontMap: Record<NonNullable<Settings['fontSize']>, string> = {
      sm: '14px',
      md: '16px',
      lg: '18px',
      xl: '20px',
    };
    const rootStyle = document.documentElement.style as CSSStyleDeclaration & { zoom?: string };
    rootStyle.fontSize = fontMap[state.settings.fontSize || 'md'];
    if (!isTaskWidgetMode) {
      document.documentElement.classList.remove('pensiv-dock-transparent');
      rootStyle.zoom = scaleMap[state.settings.uiScale || '2x'];
    } else {
      document.documentElement.classList.add('pensiv-dock-transparent');
      rootStyle.zoom = '1';
    }
  }, [state.settings.uiScale, state.settings.fontSize, isTaskWidgetMode]);

  if (isTaskWidgetMode) {
    return (
      <TaskWidget
        events={state.events}
        notes={state.notes || []}
        onToggleEvent={handleToggleEvent}
        onAddEvent={handleAddEvent}
        onUpdateEvent={handleUpdateEvent}
        onDeleteEvent={handleDeleteEvent}
        onAddNote={handleAddNote}
      />
    );
  }

  return (
    <div 
      className="min-h-screen md:h-screen bg-[#0a0c10] text-[#c9d1d9] flex flex-col md:flex-row font-sans transition-colors duration-200 relative md:overflow-hidden select-none" 
      id="pensiv-app-root" 
      data-skin="antigravity" 
      dir="rtl"
    >
      {/* MOBILE TOP HEADER */}
      <header className="md:hidden bg-[#11141c] border-b border-[#1f2430] p-3.5 flex justify-between items-center z-30 relative" id="mobile-top-bar">
        <button 
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="p-2 hover:bg-[#1f2430] rounded-xl text-[#8b949e] hover:text-[#f0f3f6] transition-colors cursor-pointer"
          title="منو"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2">
          <span className="text-sm font-bold font-mono tracking-wider text-[#f0f3f6]">Pensiv</span>
          <div className="p-1.5 bg-[#1f2430] text-[#58a6ff] rounded-lg border border-[#2d3648]">
            <Brain className="w-4 h-4" />
          </div>
        </div>
      </header>

      {/* RESPONSIVE NAVIGATION SIDEBAR - GOOGLE ANTIGRAVITY DARK STYLE */}
      <aside 
        id="navigation-sidebar"
        className={`fixed inset-y-0 right-0 top-0 bottom-0 h-screen max-h-screen z-40 bg-[#0d1017] border-y-0 border-l border-[#1f2430] flex flex-col justify-between transform transition-all duration-200 md:translate-x-0 md:sticky md:top-0 md:h-screen shadow-2xl ${
          isSidebarOpen ? 'translate-x-0' : 'translate-x-full'
        } ${isSidebarCollapsed ? 'md:w-18' : 'md:w-68'} w-68 shrink-0 overflow-hidden`}
      >
        <div className="flex flex-col h-full min-h-0 flex-1">
          {/* 1. Sidebar Top Header */}
          <div className={`border-b border-[#1f2430] flex items-center bg-[#11141c] transition-all ${
            isSidebarCollapsed ? "px-2 py-4 justify-center" : "px-4 py-3.5 justify-between"
          }`}>
            <div className="flex items-center gap-3 overflow-hidden shrink-0">
              <div className="p-2.5 rounded-xl bg-[#1a202c] text-[#58a6ff] border border-[#2c364a] shrink-0 shadow-xs">
                <Brain className="w-5 h-5" />
              </div>
              {!isSidebarCollapsed && (
                <div className="text-right">
                  <h1 className="font-extrabold text-sm tracking-wider text-[#f0f3f6]">PENSIV</h1>
                  <span className="text-[11px] text-[#8b949e] block font-mono">Open Source</span>
                </div>
              )}
            </div>

            {/* Collapse toggle button */}
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className={`hidden md:flex p-1.5 hover:bg-[#1f2430] rounded-lg text-[#8b949e] hover:text-[#f0f3f6] transition-colors cursor-pointer shrink-0 border border-[#21262d] ${
                isSidebarCollapsed ? "hidden" : ""
              }`}
              title={isSidebarCollapsed ? "باز کردن منو" : "بستن منو"}
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {/* Mobile close sidebar */}
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="md:hidden p-1.5 rounded-lg text-[#8b949e] hover:bg-[#1f2430]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Expand button when collapsed */}
          {isSidebarCollapsed && (
            <div className="hidden md:flex justify-center py-2.5 border-b border-[#1f2430]">
              <button
                onClick={() => setIsSidebarCollapsed(false)}
                className="p-2 hover:bg-[#1f2430] rounded-lg text-[#8b949e] hover:text-[#f0f3f6] transition-colors cursor-pointer"
                title="باز کردن منو"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* 2. Navigation Items List */}
          <nav className="p-2.5 space-y-1.5 flex-1 overflow-y-auto custom-scrollbar" id="sidebar-main-nav">
            {navItems.map((item) => {
              const IconComp = item.icon;
              const isActive = activeTab === item.id;
              return (
                <React.Fragment key={item.id}>
                  {item.id === 'settings' && (
                    <div className="my-2 border-t border-[#1f2430]" />
                  )}

                  <button
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsSidebarOpen(false);
                    }}
                    className={`w-full flex items-center rounded-xl transition-all duration-150 text-right cursor-pointer group ${
                      isSidebarCollapsed ? "justify-center p-3" : "gap-3 px-3.5 py-2.5"
                    } ${
                      isActive 
                        ? "bg-[#1f2637] text-[#58a6ff] font-bold border border-[#2d3a52] shadow-sm" 
                        : "text-[#8b949e] hover:bg-[#151923] hover:text-[#f0f3f6]"
                    }`}
                    title={item.label}
                  >
                    <div className="relative shrink-0 flex items-center justify-center">
                      <IconComp className={`w-5 h-5 shrink-0 ${isActive ? "text-[#58a6ff]" : "text-[#8b949e] group-hover:text-[#f0f3f6]"}`} />
                    </div>
                    {!isSidebarCollapsed && (
                      <span className={`flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[13.5px] leading-relaxed ${
                        isActive ? "text-[#f0f3f6] font-bold" : "text-[#8b949e] group-hover:text-[#f0f3f6] font-medium"
                      }`}>
                        {item.label}
                      </span>
                    )}
                  </button>
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        {/* 3. Sidebar Bottom User Footer */}
        <div className={`p-3.5 border-t border-[#1f2430] bg-[#11141c] flex items-center ${
          isSidebarCollapsed ? 'justify-center' : 'justify-between'
        }`}>
          {!isSidebarCollapsed ? (
            <div className="flex items-center gap-2.5 overflow-hidden flex-1">
              <div className="w-8 h-8 rounded-lg bg-[#1f2430] text-[#58a6ff] flex items-center justify-center font-bold text-sm border border-[#2c364a] shrink-0">
                {state.settings.userName ? state.settings.userName.charAt(0).toUpperCase() : 'P'}
              </div>
              <div className="text-right overflow-hidden flex-1">
                <span className="text-xs font-bold block truncate text-[#f0f3f6]">{state.settings.userName}</span>
                <span className="text-[10px] text-[#8b949e] block font-mono">Personal Brain</span>
              </div>
            </div>
          ) : (
            <div className="w-8 h-8 rounded-lg bg-[#1f2430] text-[#58a6ff] flex items-center justify-center font-bold text-sm border border-[#2c364a]">
              {state.settings.userName ? state.settings.userName.charAt(0).toUpperCase() : 'P'}
            </div>
          )}
        </div>
      </aside>

      {/* MOBILE OVERLAY */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-xs z-35 md:hidden cursor-pointer"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* MAIN VIEW CANVAS */}
      <main
        className={`flex-1 p-5 md:py-8 md:px-[72px] ${
          activeTab === 'tasks' ? 'overflow-y-auto lg:overflow-hidden' : 'overflow-y-auto'
        } custom-scrollbar w-full relative z-10 bg-[#0a0c10]`}
        id="main-view-canvas"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            className={activeTab === 'tasks' ? 'min-h-full lg:h-full lg:min-h-0' : 'min-h-full'}
          >
            {renderActiveView()}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* FLOATING TOAST NOTIFICATION BANNER */}
      <AnimatePresence>
        {toastNotification && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[90%] p-3.5 bg-[#161b22] text-[#f0f3f6] rounded-xl shadow-2xl border border-[#30363d] flex items-start justify-between gap-3 dir-rtl"
            id="toast-notification-banner"
          >
            <div className="flex items-start gap-2.5">
              <div className="p-1.5 bg-[#1f6feb]/20 text-[#58a6ff] rounded-lg shrink-0 mt-0.5 border border-[#1f6feb]/30">
                <Bell className="w-4 h-4" />
              </div>
              <div className="text-right">
                <h4 className="text-xs font-bold text-[#f0f3f6]">{toastNotification.title}</h4>
                <p className="text-xs text-[#8b949e] mt-0.5 leading-relaxed">{toastNotification.body}</p>
              </div>
            </div>
            <button
              onClick={() => setToastNotification(null)}
              className="text-[#8b949e] hover:text-[#f0f3f6] text-xs p-1 rounded-lg hover:bg-[#21262d] transition-colors cursor-pointer shrink-0"
              title="بستن"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
