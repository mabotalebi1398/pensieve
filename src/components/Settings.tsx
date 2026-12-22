/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Settings as SettingsIcon, Download, Upload, 
  User, CheckCircle, FileJson, Trash2,
  Check, Palette, Bell, Moon, Sun, ShieldCheck,
  Folder, HardDrive, ToggleLeft, ToggleRight,
  Flame, BookOpen, Calendar, CheckSquare, Brain,
  BookMarked, Target, FileText, Wallet,
  Briefcase, Music, Cpu, Sparkles, Monitor, Laptop
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AppState, Settings, AppSkin, AppModuleId } from '../types';
import { INITIAL_STATE, playNotificationChime } from '../utils';
import {
  chooseBackupDirNative,
  closeTaskWidgetNative,
  getAutoStartNative,
  openTaskWidgetNative,
  setAutoStartNative,
} from '../lib/secureKey';
import { 
  fetchDirectorySyncStatus, 
  fetchLatestDirectoryBackup, 
  saveBackupToDirectory, 
  promptDirectoryPicker, 
  isFileSystemAccessSupported, 
  DirectorySyncStatus 
} from '../lib/directorySync';

interface SettingsProps {
  settings: Settings;
  onUpdateSettings: (settings: Partial<Settings>) => void;
  onImportState: (newState: AppState) => void;
  currentState: AppState;
  onTestNotification?: (title: string, body: string) => void;
  isProUnlocked?: boolean;
  onUnlockPro?: () => void;
}

export const MODULE_ITEMS: { id: AppModuleId; label: string; icon: any; desc: string }[] = [
  { id: 'habits', label: 'عادات روزانه', icon: Flame, desc: 'ثبت و پیگیری منظم عادات روزانه و زنجیره تداوم' },
  { id: 'journals', label: 'بازخورد ژورنال', icon: BookOpen, desc: 'یادداشت‌های روزانه و ارزیابی حالات روحی' },
  { id: 'planner', label: 'پلنر و تقویم', icon: Calendar, desc: 'برنامه‌ریزی رویدادها، اهداف هفتگی و تقویم فارسی' },
  { id: 'tasks', label: 'مدیریت تسک‌ها', icon: CheckSquare, desc: 'تخته تسک‌های روزانه، برچسب‌گذاری و اولویت‌بندی' },
  { id: 'focus', label: 'تایمر تمرکز (Pomodoro)', icon: Brain, desc: 'جلسات کار عمیق با تکنیک پومودورو و صدای زنگ' },
  { id: 'books', label: 'کتاب‌ها', icon: BookMarked, desc: 'ثبت پیشرفت مطالعه کتاب‌ها و یادداشت‌های کلیدی' },
  { id: 'goals', label: 'هدف‌ها', icon: Target, desc: 'تعیین اهداف کلان و گام‌های کوچک پیشرفت' },
  { id: 'docs', label: 'جزوه‌نویسی و اسناد', icon: FileText, desc: 'ویرایشگر متنی غنی به همراه جداول، فونت و استایل' },
  { id: 'finance', label: 'سرمایه و مالی', icon: Wallet, desc: 'مدیریت درآمد، هزینه، دارایی‌ها و اقساط' },
  { id: 'crm', label: 'مدیریت مشتریان و سفارش‌ها', icon: Briefcase, desc: 'سیستم سبک مدیریت مشتریان و پیگیری سفارش‌ها' },
  { id: 'player', label: 'پخش‌کننده موسیقی', icon: Music, desc: 'پخش قطعات تمرکز و آرامش‌بخش با لیست آهنگ‌ها' },
  { id: 'mcp', label: 'پروتکل MCP (Model Context)', icon: Cpu, desc: 'اتصال به ابزارها و سرورهای استاندارد MCP' },
];

export default function SettingsComponent({
  settings,
  onUpdateSettings,
  onImportState,
  currentState,
  onTestNotification,
  isProUnlocked,
  onUnlockPro
}: SettingsProps) {
  const [userName, setUserName] = useState(settings.userName);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [autoStartWidget, setAutoStartWidget] = useState(false);

  useEffect(() => {
    getAutoStartNative().then(setAutoStartWidget);
  }, []);
  const [resetSuccess, setResetSuccess] = useState(false);
  
  // Cross-OS Directory Sync State
  const [syncDirPath, setSyncDirPath] = useState(settings.syncDirectoryPath || './pensiv_backups');
  const [directorySyncLoading, setDirectorySyncLoading] = useState(false);
  const [directorySyncStatus, setDirectorySyncStatus] = useState<DirectorySyncStatus | null>(null);
  const [directoryActionMsg, setDirectoryActionMsg] = useState<{ ok: boolean; message: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const directoryInputRef = useRef<HTMLInputElement>(null);

  const refreshDirectoryStatus = async (customPath?: string) => {
    const pathToCheck = customPath !== undefined ? customPath : syncDirPath;
    const status = await fetchDirectorySyncStatus(pathToCheck);
    setDirectorySyncStatus(status);
  };

  useEffect(() => {
    refreshDirectoryStatus();
  }, [settings.syncDirectoryPath]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({ userName });
    setSaveStatus('نام کاربری با موفقیت به‌روزرسانی شد');
    setTimeout(() => setSaveStatus(null), 3000);
  };

  const handleExportBackup = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(currentState, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `pensiv_backup_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    if (e.target.files && e.target.files[0]) {
      fileReader.readAsText(e.target.files[0], 'UTF-8');
      fileReader.onload = (event) => {
        try {
          const parsedData = JSON.parse(event.target?.result as string);
          if (parsedData && typeof parsedData === 'object' && !Array.isArray(parsedData)) {
            onImportState(parsedData);
            setSaveStatus('اطلاعات با موفقیت بازیابی شد');
            setTimeout(() => setSaveStatus(null), 3000);
          } else {
            alert('فایل پشتیبان نامعتبر است.');
          }
        } catch (error) {
          alert('فایل پشتیبان نامعتبر است.');
        } finally {
          e.target.value = '';
        }
      };
    }
  };

  const handleResetData = () => {
    onImportState(INITIAL_STATE);
    setShowResetConfirm(false);
    setResetSuccess(true);
    setTimeout(() => setResetSuccess(false), 4000);
  };

  const handleSaveSyncDirectory = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanPath = syncDirPath.trim() || './pensiv_backups';
    onUpdateSettings({ syncDirectoryPath: cleanPath });
    refreshDirectoryStatus(cleanPath);
    setDirectoryActionMsg({ ok: true, message: 'مسیر دایرکتوری با موفقیت ثبت شد.' });
    setTimeout(() => setDirectoryActionMsg(null), 3500);
  };

  const handleManualBackupToDirectory = async () => {
    setDirectorySyncLoading(true);
    try {
      const res = await saveBackupToDirectory(currentState, syncDirPath, 'manual');
      if (res.ok) {
        const timeStr = new Date().toLocaleTimeString('fa-IR');
        onUpdateSettings({ lastDirectorySyncTime: timeStr });
        setDirectoryActionMsg({ ok: true, message: `بکاپ جدید در دایرکتوری ذخیره شد (ساعت ${timeStr})` });
        refreshDirectoryStatus();
      } else {
        setDirectoryActionMsg({ ok: false, message: res.message || 'خطا در ذخیره بکاپ در دایرکتوری.' });
      }
    } catch (err: any) {
      setDirectoryActionMsg({ ok: false, message: err.message || 'خطا در ارتباط با سرور دایرکتوری.' });
    } finally {
      setDirectorySyncLoading(false);
      setTimeout(() => setDirectoryActionMsg(null), 4500);
    }
  };

  const handleManualLoadFromDirectory = async () => {
    setDirectorySyncLoading(true);
    try {
      const res = await fetchLatestDirectoryBackup(syncDirPath);
      if (res.ok && res.state) {
        onImportState(res.state);
        setDirectoryActionMsg({ ok: true, message: 'بکاپ با موفقیت از دایرکتوری خوانده شد!' });
      } else {
        setDirectoryActionMsg({ ok: false, message: res.message || 'فایل بکاپی در این دایرکتوری یافت نشد.' });
      }
    } catch (err: any) {
      setDirectoryActionMsg({ ok: false, message: err.message || 'خطا در خواندن بکاپ از دایرکتوری.' });
    } finally {
      setDirectorySyncLoading(false);
      setTimeout(() => setDirectoryActionMsg(null), 4500);
    }
  };

  const handlePickBrowserFolder = async () => {
    if (window.pensivSecure?.chooseBackupDir) {
      const dir = await chooseBackupDirNative();
      if (dir) {
        setSyncDirPath(dir);
        onUpdateSettings({ syncDirectoryPath: dir });
        refreshDirectoryStatus(dir);
        setDirectoryActionMsg({ ok: true, message: `پوشه‌ی «${dir}» انتخاب و تأیید شد.` });
        setTimeout(() => setDirectoryActionMsg(null), 3500);
      }
      return;
    }
    if (isFileSystemAccessSupported()) {
      try {
        const picked = await promptDirectoryPicker();
        if (picked) {
          setSyncDirPath(picked.name);
          onUpdateSettings({ syncDirectoryPath: picked.name, syncDirectoryName: picked.name });
          setDirectoryActionMsg({ ok: true, message: `دایرکتوری «${picked.name}» متصل گردید.` });
          setTimeout(() => setDirectoryActionMsg(null), 3500);
          return;
        }
      } catch (err) {
        console.log('Picker cancelled');
      }
    }
    directoryInputRef.current?.click();
  };

  const handleDirectoryInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const pathWithFolder = e.target.files[0].webkitRelativePath || '';
      const folderName = pathWithFolder.split('/')[0] || 'pensiv_backups';
      setSyncDirPath(folderName);
      onUpdateSettings({ syncDirectoryPath: folderName, syncDirectoryName: folderName });
      setDirectoryActionMsg({ ok: true, message: `پوشه «${folderName}» انتخاب شد.` });
      setTimeout(() => setDirectoryActionMsg(null), 3500);
    }
  };

  const toggleModule = (modId: AppModuleId) => {
    const currentEnabled = settings.enabledModules?.[modId] !== false; // default true
    const updated = {
      ...(settings.enabledModules || {}),
      [modId]: !currentEnabled,
    };
    onUpdateSettings({ enabledModules: updated });
  };

  return (
    <div className="space-y-6 pb-12" dir="rtl">
      {/* HEADER SECTION - ANTIGRAVITY STYLE */}
      <div className="p-5 bg-[#12151c] border border-[#232733] rounded-2xl flex items-center justify-between shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-[#1e2330] text-[#58a6ff] rounded-xl border border-[#2f374a]">
            <SettingsIcon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#f0f3f6]">تنظیمات اصلی Pensiv</h2>
            <p className="text-xs text-[#8b949e] mt-0.5">شخصی‌سازی پالت، فعال‌سازی ماژول‌ها و پشتیبان‌گیری محلی</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono px-3 py-1 bg-[#1e2330] text-[#58a6ff] border border-[#2f374a] rounded-xl">
            V4.0.0 Open Source Edition
          </span>
        </div>
      </div>

      {/* MODULES MANAGEMENT (فعال و غیرفعال‌سازی بخش‌ها) */}
      <div className="p-5 bg-[#12151c] border border-[#232733] rounded-2xl space-y-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#21262d] pb-3 flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#1f6feb]/15 text-[#58a6ff] rounded-lg border border-[#1f6feb]/30">
              <ToggleRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#f0f3f6]">مدیریت ماژول‌ها و بخش‌های نرم‌افزار</h3>
              <p className="text-xs text-[#8b949e]">بخش‌هایی که نیاز ندارید را خاموش کنید تا سایدبار و محیط کاربری خلوت شود</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
          {MODULE_ITEMS.map((item) => {
            const isEnabled = settings.enabledModules?.[item.id] !== false;
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                onClick={() => toggleModule(item.id)}
                className={`p-4 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3.5 select-none ${
                  isEnabled
                    ? 'bg-[#161b24] border-[#2b3548] hover:border-[#3b4863] shadow-sm'
                    : 'bg-[#0d1017]/60 border-[#1d222e] opacity-50 hover:opacity-75'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`p-2.5 rounded-xl border shrink-0 ${
                    isEnabled ? 'bg-[#1f2533] text-[#58a6ff] border-[#303c54]' : 'bg-[#161a22] text-[#8b949e] border-[#21262d]'
                  }`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-[13.5px] font-bold text-[#f0f3f6]">{item.label}</h4>
                    <p className="text-xs text-[#8b949e] mt-1 line-clamp-2 leading-relaxed">{item.desc}</p>
                  </div>
                </div>

                <div className={`shrink-0 text-xs font-mono font-bold px-2.5 py-1 rounded-md border ${
                  isEnabled
                    ? 'bg-[#238636]/25 text-[#3fb950] border-[#238636]/40'
                    : 'bg-[#21262d] text-[#8b949e] border-[#30363d]'
                }`}>
                  {isEnabled ? 'فعال' : 'خاموش'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* THEME & APPEARANCE */}
      <div className="p-5 bg-[#12151c] border border-[#232733] rounded-2xl space-y-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#21262d] pb-3">
          <h3 className="text-sm font-bold text-[#f0f3f6] flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#58a6ff]" />
            پالت رنگی و استایل محیط (Theme)
          </h3>
          <span className="text-xs text-[#8b949e]">انتخاب تم تاریک، روشن یا هماهنگ با سیستم</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Modern Dark Theme Card */}
          <div
            onClick={() => onUpdateSettings({ skin: 'antigravity', theme: 'dark' })}
            className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
              (settings.theme || 'dark') === 'dark'
                ? 'bg-[#181d27] border-[#388bfd] ring-1 ring-[#388bfd]/50 shadow-lg'
                : 'bg-[#161b22] border-[#262c36] hover:border-[#388bfd]/40'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-[#0d1117] text-[#58a6ff] border border-[#30363d]">
                <Moon className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#f0f3f6]">تاریک مهندسی (Dark)</div>
                <div className="text-[11px] text-[#8b949e] mt-0.5">مشکی مات و خطوط شارپ</div>
              </div>
            </div>
            {(settings.theme || 'dark') === 'dark' && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#1f6feb]/25 text-[#58a6ff] border border-[#1f6feb]/40">
                فعال
              </span>
            )}
          </div>

          {/* Clean Light Theme Card */}
          <div
            onClick={() => onUpdateSettings({ skin: 'classic', theme: 'light' })}
            className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
              settings.theme === 'light'
                ? 'bg-[#181d27] border-[#388bfd] ring-1 ring-[#388bfd]/50 shadow-lg'
                : 'bg-[#161b22] border-[#262c36] hover:border-[#388bfd]/40'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-[#f1f5f9] text-amber-500 border border-[#cbd5e1]">
                <Sun className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#f0f3f6]">تم سفید (Light)</div>
                <div className="text-[11px] text-[#8b949e] mt-0.5">پس‌زمینه روشن و تمیز</div>
              </div>
            </div>
            {settings.theme === 'light' && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#1f6feb]/25 text-[#58a6ff] border border-[#1f6feb]/40">
                فعال
              </span>
            )}
          </div>

          {/* System Auto Theme Card */}
          <div
            onClick={() => onUpdateSettings({ skin: 'antigravity', theme: 'auto' })}
            className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
              settings.theme === 'auto'
                ? 'bg-[#181d27] border-[#388bfd] ring-1 ring-[#388bfd]/50 shadow-lg'
                : 'bg-[#161b22] border-[#262c36] hover:border-[#388bfd]/40'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-[#0d1117] text-emerald-400 border border-[#30363d]">
                <Laptop className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#f0f3f6]">مطابق سیستم (System)</div>
                <div className="text-[11px] text-[#8b949e] mt-0.5">انتخاب خودکار تاریک یا روشن</div>
              </div>
            </div>
            {settings.theme === 'auto' && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#1f6feb]/25 text-[#58a6ff] border border-[#1f6feb]/40">
                فعال
              </span>
            )}
          </div>
        </div>

        {/* UI Scale (1x..4x) & Font Size & Desktop Widget Auto-Start */}
        <div className="pt-4 border-t border-[#21262d] grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="text-xs font-bold text-[#f0f3f6] block">مقیاس رابط کاربری (UI Scale)</label>
            <div className="grid grid-cols-4 gap-2">
              {([
                { id: '1x', label: '1x (۹۰٪)' },
                { id: '2x', label: '2x (۱۰۰٪)' },
                { id: '3x', label: '3x (۱۱۵٪)' },
                { id: '4x', label: '4x (۱۳۰٪)' },
              ] as const).map((item) => {
                const active = (settings.uiScale || '2x') === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdateSettings({ uiScale: item.id })}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#1f6feb]/20 border-[#388bfd] text-[#58a6ff]'
                        : 'bg-[#161b22] border-[#262c36] text-[#8b949e] hover:text-[#f0f3f6]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-[#f0f3f6] block">سایز فونت برنامه</label>
            <div className="grid grid-cols-4 gap-2">
              {([
                { id: 'sm', label: 'کوچک' },
                { id: 'md', label: 'متوسط' },
                { id: 'lg', label: 'بزرگ' },
                { id: 'xl', label: 'خیلی بزرگ' },
              ] as const).map((item) => {
                const active = (settings.fontSize || 'md') === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdateSettings({ fontSize: item.id })}
                    className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#1f6feb]/20 border-[#388bfd] text-[#58a6ff]'
                        : 'bg-[#161b22] border-[#262c36] text-[#8b949e] hover:text-[#f0f3f6]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {typeof window !== 'undefined' && window.pensivSecure?.openTaskWidget && (
          <div className="pt-3 border-t border-[#21262d] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-[#f0f3f6]">داک شناور لبه‌صفحه (تسک، یادداشت و فوکوس)</div>
              <div className="text-[11px] text-[#8b949e] mt-0.5">با اجرای اپ فعال می‌شود، با هاور/کلیک باز می‌شود و با دستگیره قابل جابجایی است</div>
            </div>
            <button
              type="button"
              onClick={async () => {
                const currentlyEnabled = settings.desktopDockEnabled !== false;
                const next = !currentlyEnabled;
                onUpdateSettings({ desktopDockEnabled: next });
                if (next) {
                  await openTaskWidgetNative();
                } else {
                  await closeTaskWidgetNative();
                }
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer shrink-0 ${
                settings.desktopDockEnabled !== false
                  ? 'bg-[#238636]/20 border-[#238636]/50 text-[#3fb950]'
                  : 'bg-[#161b22] border-[#30363d] text-[#8b949e] hover:text-[#f0f3f6]'
              }`}
            >
              {settings.desktopDockEnabled !== false ? 'روشن' : 'خاموش'}
            </button>
          </div>
        )}

        {typeof window !== 'undefined' && window.pensivSecure?.getAutoStart && (
          <div className="pt-3 border-t border-[#21262d] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-[#f0f3f6]">اجرای خودکار ویجت تسک‌ها با روشن شدن سیستم</div>
              <div className="text-[11px] text-[#8b949e] mt-0.5">ویجت دسکتاپ هنگام ورود به ویندوز یا لینوکس به‌صورت خودکار باز می‌شود</div>
            </div>
            <button
              type="button"
              onClick={async () => {
                const next = await setAutoStartNative(!autoStartWidget);
                setAutoStartWidget(next);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer shrink-0 ${
                autoStartWidget
                  ? 'bg-[#238636]/20 border-[#238636]/50 text-[#3fb950]'
                  : 'bg-[#161b22] border-[#30363d] text-[#8b949e] hover:text-[#f0f3f6]'
              }`}
            >
              {autoStartWidget ? 'فعال' : 'غیرفعال'}
            </button>
          </div>
        )}
      </div>

      {/* USER PROFILE & DATA MANAGEMENT */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* User Profile */}
        <div className="p-5 bg-[#12151c] border border-[#232733] rounded-2xl space-y-4 flex flex-col justify-between shadow-xl">
          <h3 className="text-sm font-bold text-[#f0f3f6] flex items-center gap-2 border-b border-[#21262d] pb-3">
            <User className="w-4 h-4 text-[#58a6ff]" />
            پروفایل کاربر
          </h3>

          <form onSubmit={handleSaveProfile} className="space-y-3 my-auto">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#8b949e]">نام شما</label>
              <input
                type="text"
                value={userName}
                onChange={e => setUserName(e.target.value)}
                placeholder="نام خود را وارد کنید..."
                className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs text-[#c9d1d9] outline-none"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] text-xs font-semibold rounded-xl transition-all cursor-pointer border border-[#30363d]"
            >
              ذخیره تغییرات
            </button>
          </form>

          {saveStatus && (
            <div className="p-2.5 bg-[#238636]/15 border border-[#238636]/30 text-[#3fb950] text-xs font-medium rounded-xl flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{saveStatus}</span>
            </div>
          )}
        </div>

        {/* Local JSON Backup / Restore */}
        <div className="p-5 bg-[#12151c] border border-[#232733] rounded-2xl space-y-4 flex flex-col justify-between shadow-xl">
          <h3 className="text-sm font-bold text-[#f0f3f6] flex items-center gap-2 border-b border-[#21262d] pb-3">
            <FileJson className="w-4 h-4 text-[#58a6ff]" />
            فایل پشتیبان (JSON)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-auto">
            <button
              type="button"
              onClick={handleExportBackup}
              className="py-3 px-3 bg-[#161b22] hover:bg-[#21262d] border border-[#30363d] rounded-xl text-xs font-semibold text-[#c9d1d9] flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <Download className="w-4 h-4 text-[#58a6ff]" />
              دانلود خروجی JSON
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="py-3 px-3 bg-[#1f6feb] hover:bg-[#388bfd] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all shadow-sm"
            >
              <Upload className="w-4 h-4" />
              بارگذاری فایل JSON
            </button>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImportBackup}
              accept=".json"
              className="hidden"
            />
          </div>

          {/* Reset All Data */}
          <div className="border-t border-[#21262d] pt-3">
            {resetSuccess && (
              <div className="p-2.5 bg-[#238636]/15 text-[#3fb950] text-xs font-bold rounded-xl border border-[#238636]/30 mb-2">
                ✓ تمامی اطلاعات با موفقیت پاک‌سازی شدند.
              </div>
            )}

            {showResetConfirm ? (
              <div className="p-3 bg-[#da3633]/15 rounded-xl border border-[#da3633]/30 flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-[#f85149]">آیا از حذف تمام داده‌ها مطمئن هستید؟</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleResetData}
                    className="py-1 px-3 bg-[#da3633] text-white text-xs font-bold rounded-lg cursor-pointer"
                  >
                    بله، حذف
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetConfirm(false)}
                    className="py-1 px-3 bg-[#21262d] text-[#c9d1d9] text-xs font-bold rounded-lg cursor-pointer"
                  >
                    لغو
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="w-full py-2 bg-[#da3633]/10 hover:bg-[#da3633]/20 text-[#f85149] border border-[#da3633]/20 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Trash2 className="w-4 h-4" />
                پاک‌سازی کامل اطلاعات برنامه
              </button>
            )}
          </div>
        </div>
      </div>

      {/* CROSS-OS DIRECTORY BACKUP (لینوکس و ویندوز بدون وابستگی ابری) */}
      <div className="p-5 bg-[#12151c] border border-[#232733] rounded-2xl space-y-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-[#21262d] pb-3 flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#1f6feb]/15 text-[#58a6ff] rounded-lg border border-[#1f6feb]/30">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#f0f3f6]">پوشه ذخیره‌سازی محلی و همگام‌سازی بین‌سیستمی</h3>
              <p className="text-xs text-[#8b949e]">پشتیبان‌گیری امن روی هارد دیسک شخصی (بدون آپلود در هیچ سرور ابری)</p>
            </div>
          </div>

          {settings.lastDirectorySyncTime && (
            <span className="text-[11px] font-mono text-[#8b949e]">
              آخرین ذخیره: {settings.lastDirectorySyncTime}
            </span>
          )}
        </div>

        <input
          ref={directoryInputRef}
          type="file"
          // @ts-ignore
          webkitdirectory=""
          directory=""
          multiple
          className="hidden"
          onChange={handleDirectoryInputChange}
        />

        <form onSubmit={handleSaveSyncDirectory} className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-[#8b949e] flex items-center gap-1.5">
              <Folder className="w-3.5 h-3.5 text-[#58a6ff]" />
              مسیر دایرکتوری روی دیسک:
            </label>
            <button
              type="button"
              onClick={handlePickBrowserFolder}
              className="text-xs text-[#58a6ff] hover:underline cursor-pointer"
            >
              انتخاب پوشه...
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={syncDirPath}
              onChange={e => setSyncDirPath(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs font-mono text-[#c9d1d9] outline-none"
              dir="ltr"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] text-xs font-semibold rounded-xl border border-[#30363d] cursor-pointer shrink-0"
            >
              ثبت مسیر
            </button>
          </div>
        </form>

        <div className="flex items-center gap-3 pt-1 flex-wrap">
          <button
            type="button"
            onClick={handleManualBackupToDirectory}
            disabled={directorySyncLoading}
            className="px-4 py-2 bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 transition-all flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            ذخیره نسخه فعلی در پوشه
          </button>

          <button
            type="button"
            onClick={handleManualLoadFromDirectory}
            disabled={directorySyncLoading}
            className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] border border-[#30363d] text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 transition-all flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            بازیابی آخرین نسخه از پوشه
          </button>
        </div>

        {directoryActionMsg && (
          <div className={`p-3 text-xs font-medium rounded-xl flex items-center gap-2 border ${
            directoryActionMsg.ok
              ? 'bg-[#238636]/15 text-[#3fb950] border-[#238636]/30'
              : 'bg-[#da3633]/15 text-[#f85149] border-[#da3633]/30'
          }`}>
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{directoryActionMsg.message}</span>
          </div>
        )}
      </div>

      {/* NOTIFICATIONS & ALERTS */}
      <div className="p-5 bg-[#12151c] border border-[#232733] rounded-2xl flex items-center justify-between shadow-xl flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#1f2430] text-[#58a6ff] rounded-xl border border-[#2e3748]">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-[#f0f3f6]">هشدارهای صوتی و نوتیفیکیشن</h4>
            <p className="text-[11px] text-[#8b949e]">صدای زنگ پومودورو و هشدارهای سررسید پلنر</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const nextState = !settings.notificationsEnabled;
              onUpdateSettings({ notificationsEnabled: nextState });
              playNotificationChime();
              if (onTestNotification) {
                onTestNotification('نوتیفیکیشن Pensiv', nextState ? 'هشدارهای درون‌برنامه‌ای فعال شدند.' : 'هشدارها خاموش شدند.');
              }
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
              settings.notificationsEnabled
                ? 'bg-[#238636]/20 text-[#3fb950] border-[#238636]/40'
                : 'bg-[#21262d] text-[#8b949e] border-[#30363d]'
            }`}
          >
            {settings.notificationsEnabled ? '✓ نوتیفیکیشن فعال است' : 'فعال‌سازی هشدار'}
          </button>
        </div>
      </div>
    </div>
  );
}
