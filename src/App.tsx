/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, Flame, Calendar, Clock, Smile, BookOpen, Music, 
  Settings as SettingsIcon, Brain, LayoutDashboard, Menu, X, 
  Sun, Moon, ShieldAlert, ChevronLeft, ChevronRight, BookMarked,
  Target, Network, StickyNote, Wallet, Bell, Lock, Briefcase, CheckSquare, FileText
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  AppState, Habit, Journal, Track, PlannerEvent, FocusSession, 
  Settings, Book, Goal, MindMap, Note, FinanceTransaction, AssetItem, BudgetLimit, LoanItem,
  CRMCustomer, CRMOrder, DocFileItem, DashboardWidgetConfig
} from './types';
import { loadSavedState, saveStateToStorage, DEFAULT_TRACKS, getTodayStr, migrateAndStripLegacyApiKey } from './utils';
import { restoreAllOfflineTrackUrls, removeAudioFromOfflineStorage } from './utils/audioStorage';

// Subcomponents
import Dashboard from './components/Dashboard';
import Finance from './components/Finance';
import CRM from './components/CRM';
import TaskManager from './components/TaskManager';
import DocsManager from './components/DocsManager';
import Habits from './components/Habits';
import JournalComponent from './components/Journal';
import FocusTimer from './components/FocusTimer';
import Planner from './components/Planner';
import PlayerManager from './components/PlayerManager';
import SettingsComponent from './components/Settings';
import Assistant from './components/Assistant';
import BooksComponent from './components/Books';
import GoalsComponent from './components/Goals';
import MindMapComponent from './components/MindMap';
import NotesComponent from './components/Notes';
import ProModuleLock from './components/ProModuleLock';
import { 
  fetchLatestDirectoryBackup, 
  sendBackupOnExit, 
  saveBackupToDirectory 
} from './lib/directorySync';

export default function App() {
  // Core state
  const [state, setState] = useState<AppState>(loadSavedState());
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);

  // Keep a reference to current state for exit / unmount backup handlers
  const stateRef = useRef(state);
  stateRef.current = state;

  // Pro license unlock status (locked by default unless activated)
  const [isProUnlocked, setIsProUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pensiv_pro_unlocked') === 'true';
    } catch {
      return false;
    }
  });

  const handleUnlockPro = () => {
    setIsProUnlocked(true);
    try {
      localStorage.setItem('pensiv_pro_unlocked', 'true');
    } catch (e) {
      console.error(e);
    }
  };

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

  // Save state on changes
  useEffect(() => {
    saveStateToStorage(state);
  }, [state]);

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
      if (audioRef.current.src !== currentTrack.url) {
        audioRef.current.src = currentTrack.url;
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

  // Enforce Dark Theme globally across the application
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  }, []);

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
          const targetDate = onDate || e.date || getTodayStr();
          const isRecurring = e.recurring && e.recurring !== 'none';
          if (isRecurring) {
            const completedDates = e.completedDates || [];
            const isCompletedThisDate = completedDates.includes(targetDate) || (e.date === targetDate && e.completed);
            const nextCompletedDates = isCompletedThisDate
              ? completedDates.filter(d => d !== targetDate)
              : [...completedDates.filter(d => d !== targetDate), targetDate];
            return {
              ...e,
              completedDates: nextCompletedDates,
              completed: targetDate === e.date ? !isCompletedThisDate : e.completed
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
  const handleImportState = (newState: AppState) => {
    setState(migrateAndStripLegacyApiKey(newState));
    if (newState.tracks && newState.tracks.length > 0) {
      setCurrentTrack(newState.tracks[0]);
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

  // Record local save timestamp on changes
  useEffect(() => {
    localStorage.setItem('pensiv_last_local_save_time', Date.now().toString());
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
  const handleAddTrack = (title: string, artist: string, url: string, coverUrl: string, isOffline?: boolean) => {
    const newTrack: Track = {
      id: 't_' + Date.now(),
      title,
      artist,
      url,
      coverUrl,
      isOffline
    };
    setState(prev => ({
      ...prev,
      tracks: [...prev.tracks, newTrack]
    }));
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

  // MindMap handlers
  const handleAddMindMap = (mapData: Omit<MindMap, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString().split('T')[0];
    const newMap: MindMap = {
      ...mapData,
      id: 'mm_' + Date.now(),
      createdAt: now,
      updatedAt: now
    };
    setState(prev => ({ ...prev, mindMaps: [newMap, ...(prev.mindMaps || [])] }));
  };

  const handleUpdateMindMap = (updatedMap: MindMap) => {
    setState(prev => ({
      ...prev,
      mindMaps: (prev.mindMaps || []).map(m => m.id === updatedMap.id ? updatedMap : m)
    }));
  };

  const handleDeleteMindMap = (id: string) => {
    setState(prev => ({
      ...prev,
      mindMaps: (prev.mindMaps || []).filter(m => m.id !== id)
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
            openAssistant={() => setIsAssistantOpen(true)}
            onUpdateDashboardWidgets={(widgets) => setState(prev => ({ ...prev, dashboardWidgets: widgets }))}
          />
        );
      case 'finance':
        if (!isProUnlocked) {
          return (
            <ProModuleLock
              moduleName="داشبورد سرمایه و مدیریت هزینه‌ها"
              onUnlocked={handleUnlockPro}
            />
          );
        }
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
        if (!isProUnlocked) {
          return (
            <ProModuleLock
              moduleName="مدیریت سفارش‌ها و مشتریان (CRM)"
              onUnlocked={handleUnlockPro}
            />
          );
        }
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
      case 'mindmap':
        if (!isProUnlocked) {
          return (
            <ProModuleLock
              moduleName="طراحی مایند مپ و نقشه راه"
              onUnlocked={handleUnlockPro}
            />
          );
        }
        return (
          <MindMapComponent
            mindMaps={state.mindMaps || []}
            onAddMindMap={handleAddMindMap}
            onUpdateMindMap={handleUpdateMindMap}
            onDeleteMindMap={handleDeleteMindMap}
          />
        );
      case 'docs':
        if (!isProUnlocked) {
          return (
            <ProModuleLock
              moduleName="جزوه‌نویسی و اسناد"
              onUnlocked={handleUnlockPro}
            />
          );
        }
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
            onDeleteTrack={handleDeleteTrack}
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
            isProUnlocked={isProUnlocked}
            onUnlockPro={handleUnlockPro}
          />
        );
      default:
        return <div className="text-center py-12">نمای پیش‌فرض یافت نشد</div>;
    }
  };

  const navItems = [
    { id: 'dashboard', label: 'داشبورد کورتکس', icon: LayoutDashboard },
    { id: 'finance', label: 'داشبورد سرمایه و هزینه', icon: Wallet, isLocked: !isProUnlocked },
    { id: 'crm', label: 'مدیریت سفارش‌ها و مشتریان (CRM)', icon: Briefcase, isLocked: !isProUnlocked },
    { id: 'tasks', label: 'داشبورد مدیریت تسک‌ها', icon: CheckSquare },
    { id: 'planner', label: 'پلنر و تقویم', icon: Calendar },
    { id: 'habits', label: 'عادات روزانه', icon: Flame },
    { id: 'journal', label: 'بازخورد ژورنال', icon: BookOpen },
    { id: 'books', label: 'کتاب‌ها', icon: BookMarked },
    { id: 'goals', label: 'هدف‌ها', icon: Target },
    { id: 'notes', label: 'نوت‌ها', icon: StickyNote },
    { id: 'mindmap', label: 'طراحی مایند مپ', icon: Network, isLocked: !isProUnlocked },
    { id: 'docs', label: 'جزوه‌نویسی و اسناد', icon: FileText, isLocked: !isProUnlocked },
    { id: 'focus', label: 'تایمر تمرکز', icon: Brain },
    { id: 'music', label: 'آهنگ‌های من', icon: Music },
    { id: 'settings', label: 'تنظیمات', icon: SettingsIcon },
  ];

  const isDarkMode = state.settings.theme === 'dark' || (state.settings.theme !== 'light' && (typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : true));

  const handleToggleThemeMode = () => {
    const nextTheme = isDarkMode ? 'light' : 'dark';
    handleUpdateSettings({ theme: nextTheme, skin: 'classic' });
  };

  return (
    <div 
      className="min-h-screen md:h-screen dark bg-[#0D1F23] text-[#AFB3B7] flex flex-col md:flex-row font-sans transition-colors duration-300 relative md:overflow-hidden" 
      id="pensiv-app-root" 
      data-skin={state.settings.skin || 'classic'} 
      dir="rtl"
    >
      
      {/* Dynamic Ambient Blur Blobs with Palette Colors (#2D4A53, #69818D, #132E35) */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden" id="glass-theme-blobs">
        <div className="absolute -top-[10%] -right-[10%] w-[600px] h-[600px] bg-[#2D4A53]/35 rounded-full blur-[130px] animate-float-1"></div>
        <div className="absolute -bottom-[10%] -left-[10%] w-[600px] h-[600px] bg-[#69818D]/25 rounded-full blur-[130px] animate-float-2"></div>
        <div className="absolute top-[40%] right-[30%] w-[400px] h-[400px] bg-[#132E35]/60 rounded-full blur-[110px] animate-float-1 delay-1000"></div>
      </div>

      {/* MOBILE HEADER */}
      <header className="md:hidden glass-card border-x-0 border-t-0 border-b border-[#2D4A53]/60 p-4 flex justify-between items-center z-30 relative" id="mobile-top-bar">
        <button 
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="p-2 hover:bg-[#2D4A53]/40 rounded-lg text-[#AFB3B7]"
          title="منو"
        >
          <Menu className="w-6 h-6" />
        </button>

        <div className="flex items-center gap-2">
          <span className="text-base font-bold font-mono tracking-wide text-[#F0F4F8]">Pensiv</span>
          <div className="p-1.5 bg-[#2D4A53] text-[#F0F4F8] rounded-md border border-[#69818D]/40">
            <Brain className="w-4 h-4" />
          </div>
        </div>
      </header>

      {/* RESPONSIVE NAVIGATION SIDEBAR - PALETTE GLASSMORPHISM */}
      <aside 
        id="navigation-sidebar"
        className={`fixed inset-y-0 right-0 top-0 bottom-0 h-screen max-h-screen z-40 glass-card border-y-0 border-l border-[#2D4A53]/70 flex flex-col justify-between transform transition-all duration-300 md:translate-x-0 md:sticky md:top-0 md:h-screen shadow-2xl backdrop-blur-2xl ${
          isSidebarOpen ? 'translate-x-0' : 'translate-x-full'
        } ${isSidebarCollapsed ? 'md:w-20' : 'md:w-64'} w-64 z-20 shrink-0 overflow-hidden`}
      >
        <div className="flex flex-col h-full min-h-0 flex-1">
          {/* 1. Sidebar Top Branding Header */}
          <div className={`border-b border-[#2D4A53]/60 flex items-center bg-[#132E35]/60 backdrop-blur-md transition-all ${isSidebarCollapsed ? "px-2.5 py-4 justify-between" : "p-4 justify-between"}`}>
            <div className="flex items-center gap-2.5 overflow-hidden shrink-0">
              <div className="p-2 rounded-2xl bg-gradient-to-br from-[#2D4A53] via-[#375C67] to-[#69818D] text-white shadow-md shadow-[#0D1F23]/60 shrink-0 border border-[#AFB3B7]/20">
                <Brain className="w-5 h-5" />
              </div>
              {!isSidebarCollapsed && (
                <div className="text-right animate-fade-in">
                  <h1 className="font-black text-sm tracking-wider leading-none text-[#F0F4F8]">PENSIV</h1>
                  <span className="text-[10px] text-[#69818D] font-bold block mt-1">ذهن دوم و مدیریت رشد</span>
                </div>
              )}
            </div>

            {/* Collapse toggle button on desktop */}
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className={`hidden md:flex p-1.5 hover:bg-[#2D4A53]/40 rounded-xl text-[#AFB3B7] transition-colors cursor-pointer shrink-0 border border-[#2D4A53]/50 ${
                isSidebarCollapsed ? "mr-0" : "mr-1"
              }`}
              title={isSidebarCollapsed ? "گسترش منو" : "جمع‌کردن منو"}
            >
              {isSidebarCollapsed ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>

            {/* Mobile close sidebar */}
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="md:hidden p-2 rounded-xl text-[#AFB3B7] hover:bg-[#2D4A53]/40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 2. Navigation Items List */}
          <nav className="p-3 space-y-1.5 flex-1 overflow-y-auto custom-scrollbar" id="sidebar-main-nav">
            {navItems.map((item) => {
              const IconComp = item.icon;
              const isActive = activeTab === item.id;
              return (
                <React.Fragment key={item.id}>
                  {/* Divider above settings */}
                  {item.id === 'settings' && (
                    <div className="my-2 border-t border-[#2D4A53]/60" />
                  )}

                  <button
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsSidebarOpen(false); // Close drawer on click on mobile
                    }}
                    className={`w-full flex items-center rounded-xl text-xs transition-all duration-200 text-right cursor-pointer group ${
                      isSidebarCollapsed ? "md:justify-center md:px-2 md:py-3" : "gap-3 px-3.5 py-2.5"
                    } ${
                      isActive 
                        ? "bg-gradient-to-r from-[#2D4A53] via-[#3d626d] to-[#69818D] text-white font-black shadow-md shadow-[#0D1F23]/80 border border-[#AFB3B7]/30 scale-[1.02]" 
                        : "text-[#AFB3B7] font-bold hover:bg-[#2D4A53]/35 hover:text-white"
                    }`}
                    title={item.label}
                  >
                    <div className="relative shrink-0 flex items-center justify-center">
                      <div className={`p-1.5 rounded-lg transition-colors ${
                        isActive 
                          ? "bg-white/20 text-white" 
                          : "bg-[#2D4A53]/30 text-[#AFB3B7] group-hover:bg-[#2D4A53]/60 group-hover:text-white"
                      }`}>
                        <IconComp className={`w-4 h-4 shrink-0 stroke-[2.5] ${isActive ? "text-white" : "text-[#AFB3B7] group-hover:text-white"}`} />
                      </div>
                      {item.isLocked && isSidebarCollapsed && (
                        <div className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#69818D] ring-2 ring-[#0D1F23]" />
                      )}
                    </div>
                    {!isSidebarCollapsed && (
                      <>
                        <span className={`flex-1 overflow-hidden text-ellipsis whitespace-nowrap leading-relaxed ${
                          isActive ? "text-white font-black" : "text-[#AFB3B7] group-hover:text-white font-bold"
                        }`}>
                          {item.label}
                        </span>
                        {item.isLocked && (
                          <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 shrink-0 ${
                            isActive 
                              ? "bg-white/25 text-white" 
                              : "bg-[#2D4A53]/40 text-[#AFB3B7] border border-[#69818D]/40 font-black"
                          }`} title="بخش قفل‌شده (نیازمند فعال‌سازی)">
                            <Lock className="w-2.5 h-2.5" />
                            <span>قفل</span>
                          </span>
                        )}
                      </>
                    )}
                  </button>

                  {/* Dividers after finance, journal, and mindmap */}
                  {(item.id === 'finance' || item.id === 'journal' || item.id === 'mindmap') && (
                    <div className="my-2 border-t border-[#2D4A53]/60" />
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        </div>

        {/* 3. Sidebar Bottom User Identity Status */}
        <div className={`p-3.5 border-t border-[#2D4A53]/60 bg-[#132E35]/60 backdrop-blur-md flex items-center ${
          isSidebarCollapsed ? 'flex-col gap-2 justify-center' : 'justify-between'
        }`}>
          {!isSidebarCollapsed ? (
            <>
              <div className="flex items-center gap-2.5 overflow-hidden flex-1">
                <div className="w-8 h-8 rounded-full bg-[#2D4A53]/50 text-[#F0F4F8] flex items-center justify-center font-bold text-xs border border-[#69818D]/40 shrink-0">
                  {state.settings.userName ? state.settings.userName.charAt(0).toUpperCase() : 'P'}
                </div>
                <div className="text-right overflow-hidden flex-1">
                  <span className="text-xs font-bold block truncate text-[#F0F4F8]">{state.settings.userName}</span>
                  <span className="text-[10px] text-[#69818D] block font-medium mt-0.5">پالت اختصاصی #0D1F23</span>
                </div>
              </div>
              <div
                className="p-1.5 px-2.5 rounded-xl bg-[#2D4A53]/40 text-[#AFB3B7] border border-[#69818D]/40 text-[10px] font-bold shrink-0 flex items-center gap-1"
                title="پالت رنگی اختصاصی"
              >
                <div className="w-2.5 h-2.5 rounded-full bg-[#69818D]" />
                <span>پالت فعال</span>
              </div>
            </>
          ) : (
            <div
              className="p-2 rounded-xl bg-[#2D4A53]/40 text-[#AFB3B7] border border-[#69818D]/40"
              title="پالت رنگی اختصاصی"
            >
              <div className="w-3 h-3 rounded-full bg-[#69818D]" />
            </div>
          )}
        </div>
      </aside>

      {/* BACKGROUND SIDEBAR BLUR OVERLAY FOR MOBILE */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/20 backdrop-blur-3xs z-35 md:hidden cursor-pointer"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* MAIN LAYOUT CANVAS - MAXIMIZING SPACE ACROSS ALL REDESIGNED VIEWS */}
      <main className={`flex-1 p-3 md:p-6 overflow-y-auto ${['mindmap', 'docs', 'crm', 'tasks', 'dashboard'].includes(activeTab) ? 'w-full max-w-none' : 'max-w-7xl mx-auto w-full'} relative z-10`} id="main-view-canvas">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.15 }}
          >
            {renderActiveView()}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* FLOATING ACTION AI ASSISTANT TRIGGER BUTTON */}
      <button
        onClick={() => setIsAssistantOpen(true)}
        className="fixed bottom-6 left-6 p-4 bg-gradient-to-br from-indigo-500 to-teal-500 text-white rounded-full shadow-[0_10px_30px_rgba(99,102,241,0.3)] hover:scale-105 active:scale-95 transition-all z-40 flex items-center justify-center border border-white/20"
        title="گفتگو با کورتکس هوشمند Pensiv"
        id="floating-assistant-fab-btn"
      >
        <Sparkles className="w-6 h-6 animate-pulse" />
      </button>

      {/* FLOATING SIDEBAR AI CHAT DRAWER */}
      <Assistant 
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        state={state}
        onAddEvent={handleAddEvent}
        onAddHabit={handleAddHabit}
        onAddNote={(title, content, category) => {
          const newJournal = {
            id: 'j_' + Date.now(),
            title,
            content,
            mood: 'neutral' as const,
            tags: category ? [category] : ['AI'],
            date: getTodayStr(),
            createdAt: new Date().toISOString()
          };
          setState(prev => ({
            ...prev,
            journals: [...prev.journals, newJournal]
          }));
        }}
        onTriggerNotification={(title, body) => {
          triggerToastNotification(title, body);
        }}
      />

      {/* FLOATING TOAST NOTIFICATION BANNER */}
      <AnimatePresence>
        {toastNotification && (
          <motion.div
            initial={{ opacity: 0, y: -50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] p-4 bg-stone-900/95 dark:bg-slate-900/95 text-white rounded-2xl shadow-2xl border border-indigo-500/40 backdrop-blur-xl flex items-start justify-between gap-3 dir-rtl"
            id="toast-notification-banner"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-xl shrink-0 mt-0.5">
                <Bell className="w-5 h-5 animate-bounce" />
              </div>
              <div className="text-right">
                <h4 className="text-xs font-bold text-indigo-300">{toastNotification.title}</h4>
                <p className="text-xs text-stone-200 mt-0.5 leading-relaxed">{toastNotification.body}</p>
              </div>
            </div>
            <button
              onClick={() => setToastNotification(null)}
              className="text-stone-400 hover:text-white text-xs p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              title="بستن"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
