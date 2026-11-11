/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Settings as SettingsIcon, Download, Upload, 
  User, CheckCircle, FileJson, Trash2,
  Cpu, Activity, Sparkles, Bot, Check, Eye, EyeOff, Key, Save, ExternalLink,
  Palette, Bell, Sun, Moon, Layers, ShieldCheck, Cloud, CloudUpload, CloudDownload, RefreshCw, LogOut, Lock,
  Folder, HardDrive, FolderCheck, Laptop, Monitor, ArrowDownToLine, ArrowUpFromLine
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AppState, Settings, AppSkin } from '../types';
import { INITIAL_STATE, playNotificationChime } from '../utils';
import { requestDriveAccessToken, uploadStateToGoogleDrive, downloadStateFromGoogleDrive } from '../lib/googleDriveSync';
import { getGeminiApiKey, setGeminiApiKey, clearGeminiApiKey, apiFetch, chooseBackupDirNative } from '../lib/secureKey';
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
  const [customKeyInput, setCustomKeyInput] = useState('');
  const [hasStoredKey, setHasStoredKey] = useState(false);
  const [showKeyPassword, setShowKeyPassword] = useState(false);
  const [keySavedMessage, setKeySavedMessage] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [testingApi, setTestingApi] = useState(false);
  const [apiTestResult, setApiTestResult] = useState<{ ok: boolean; message: string; sampleResponse?: string } | null>(null);
  
  // Google Drive state
  const [driveClientIdInput, setDriveClientIdInput] = useState(settings.googleDriveClientId || '');
  const [driveSyncing, setDriveSyncing] = useState(false);
  const [driveSyncStatus, setDriveSyncStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [activeDriveAccessToken, setActiveDriveAccessToken] = useState<string | null>(null);

  // The Gemini key is read from the OS credential store (never from AppState/localStorage).
  useEffect(() => {
    getGeminiApiKey().then((key) => {
      if (key) {
        setCustomKeyInput(key);
        setHasStoredKey(true);
      }
    });
  }, []);

  // Directory & Cross-OS Auto-Sync state
  const [syncDirPath, setSyncDirPath] = useState(settings.syncDirectoryPath || './pensiv_backups');
  const [directorySyncStatus, setDirectorySyncStatus] = useState<DirectorySyncStatus | null>(null);
  const [directorySyncLoading, setDirectorySyncLoading] = useState(false);
  const [directoryActionMsg, setDirectoryActionMsg] = useState<{ ok: boolean; message: string } | null>(null);

  const refreshDirectoryStatus = async (customPath?: string) => {
    const pathToCheck = customPath !== undefined ? customPath : syncDirPath;
    const status = await fetchDirectorySyncStatus(pathToCheck);
    setDirectorySyncStatus(status);
  };

  useEffect(() => {
    refreshDirectoryStatus();
  }, [settings.syncDirectoryPath]);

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
        setDirectoryActionMsg({ ok: true, message: `بکاپ جدید با موفقیت در دایرکتوری ذخیره شد (ساعت ${timeStr})` });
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
        setDirectoryActionMsg({ ok: true, message: 'بکاپ با موفقیت از دایرکتوری خوانده و اعمال گردید!' });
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

  const directoryInputRef = useRef<HTMLInputElement>(null);

  const handlePickBrowserFolder = async () => {
    // Desktop app: native OS folder dialog -> full, user-approved absolute path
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
          setDirectoryActionMsg({ ok: true, message: `دایرکتوری «${picked.name}» در اپلیکیشن متصل گردید.` });
          setTimeout(() => setDirectoryActionMsg(null), 3500);
          return;
        }
      } catch (e: any) {
        // Fallback to directory input dialog
      }
    }
    // Trigger OS folder browse window
    directoryInputRef.current?.click();
  };

  const handleDirectoryInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    // Extract folder name from the first selected file path
    const firstFile = files[0];
    const relativePath = (firstFile as any).webkitRelativePath || '';
    const dirName = relativePath.split('/')[0] || firstFile.name || 'custom_backup_folder';
    
    setSyncDirPath(dirName);
    onUpdateSettings({ syncDirectoryPath: dirName, syncDirectoryName: dirName });
    
    // Check if a backup file exists in the selected folder
    let foundBackup = false;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.name.endsWith('.json') && (file.name.includes('backup') || file.name.includes('pensiv'))) {
        try {
          const text = await file.text();
          const parsed = JSON.parse(text);
          if (parsed.state) {
            onImportState(parsed.state);
            foundBackup = true;
            break;
          } else if (parsed.notes && parsed.tasks) {
            onImportState(parsed);
            foundBackup = true;
            break;
          }
        } catch (err) {
          console.warn('Error reading backup file:', err);
        }
      }
    }

    setDirectoryActionMsg({
      ok: true,
      message: foundBackup
        ? `دایرکتوری «${dirName}» متصل و آخرین نسخه پشتیبان بارگیری شد.`
        : `دایرکتوری «${dirName}» با موفقیت متصل گردید.`
    });
    setTimeout(() => setDirectoryActionMsg(null), 4000);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveDriveClientId = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = driveClientIdInput.trim();
    onUpdateSettings({ googleDriveClientId: cleanId });
    setDriveSyncStatus({ ok: true, message: cleanId ? 'Client ID گوگل درایو ذخیره شد.' : 'Client ID حذف شد.' });
    setTimeout(() => setDriveSyncStatus(null), 3500);
  };

  const handleGoogleDriveLoginAndSync = async () => {
    const clientId = (driveClientIdInput || settings.googleDriveClientId || '').trim();
    if (!clientId) {
      setDriveSyncStatus({ ok: false, message: 'لطفاً ابتدا Client ID گوگل درایو شخصی خود را وارد نمایید.' });
      return;
    }

    setDriveSyncing(true);
    setDriveSyncStatus(null);
    try {
      const token = await requestDriveAccessToken(clientId);
      setActiveDriveAccessToken(token);

      // Try downloading existing state from user's Drive first
      const remoteData = await downloadStateFromGoogleDrive(token);
      if (remoteData && remoteData.state) {
        onImportState(remoteData.state);
        onUpdateSettings({ 
          googleDriveSyncEnabled: true, 
          googleDriveLastSync: new Date(remoteData.syncTime).toLocaleTimeString('fa-IR') 
        });
        setDriveSyncStatus({ ok: true, message: 'اطلاعات با موفقیت از گوگل درایو شخصی همگام‌سازی و بارگذاری شد!' });
      } else {
        // Upload local state if no remote file exists yet
        const syncRes = await uploadStateToGoogleDrive(token, currentState);
        onUpdateSettings({ 
          googleDriveSyncEnabled: true, 
          googleDriveLastSync: new Date(syncRes.syncTime).toLocaleTimeString('fa-IR') 
        });
        setDriveSyncStatus({ ok: true, message: 'فایل پشتیبان اولیه در گوگل درایو شخصی شما ایجاد گردید.' });
      }
    } catch (err: any) {
      setDriveSyncStatus({ ok: false, message: err.message || 'خطا در اتصال به گوگل درایو.' });
    } finally {
      setDriveSyncing(false);
    }
  };

  const handleManualDriveUpload = async () => {
    if (!activeDriveAccessToken) {
      handleGoogleDriveLoginAndSync();
      return;
    }
    setDriveSyncing(true);
    try {
      const res = await uploadStateToGoogleDrive(activeDriveAccessToken, currentState);
      const timeStr = new Date(res.syncTime).toLocaleTimeString('fa-IR');
      onUpdateSettings({ googleDriveLastSync: timeStr });
      setDriveSyncStatus({ ok: true, message: `پشتیبان با موفقیت روی گوگل درایو اپلود شد (ساعت ${timeStr})` });
    } catch (err: any) {
      setDriveSyncStatus({ ok: false, message: err.message || 'خطا در آپلود.' });
    } finally {
      setDriveSyncing(false);
    }
  };

  const handleManualDriveDownload = async () => {
    if (!activeDriveAccessToken) {
      handleGoogleDriveLoginAndSync();
      return;
    }
    setDriveSyncing(true);
    try {
      const remote = await downloadStateFromGoogleDrive(activeDriveAccessToken);
      if (remote && remote.state) {
        onImportState(remote.state);
        const timeStr = new Date(remote.syncTime).toLocaleTimeString('fa-IR');
        onUpdateSettings({ googleDriveLastSync: timeStr });
        setDriveSyncStatus({ ok: true, message: `اطلاعات با موفقیت از درایو دریافت و بروزرسانی شد (ساعت ${timeStr})` });
      } else {
        setDriveSyncStatus({ ok: false, message: 'هیچ فایل پشتیبانی روی درایو شما یافت نشد.' });
      }
    } catch (err: any) {
      setDriveSyncStatus({ ok: false, message: err.message || 'خطا در دریافت فایل از درایو.' });
    } finally {
      setDriveSyncing(false);
    }
  };

  const handleTestGeminiConnection = async (overrideKey?: string) => {
    setTestingApi(true);
    setApiTestResult(null);
    try {
      const activeKey = overrideKey !== undefined ? overrideKey : (customKeyInput || (await getGeminiApiKey()) || '');
      const headers: Record<string, string> = {};
      if (activeKey.trim()) {
        headers['x-gemini-api-key'] = activeKey.trim();
      }

      const res = await apiFetch('/api/ai/status', { headers });
      const data = await res.json();
      setApiTestResult({
        ok: data.ok,
        message: data.message,
        sampleResponse: data.sampleResponse
      });
    } catch (err: any) {
      setApiTestResult({
        ok: false,
        message: 'خطا در ارتباط شبکه با سرور.'
      });
    } finally {
      setTestingApi(false);
    }
  };

  const handleSaveCustomApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = customKeyInput.trim();
    if (!cleanKey) {
      handleResetToSystemKey();
      return;
    }
    if (!window.pensivSecure) {
      setKeySavedMessage('ذخیره‌ی امن کلید فقط در نسخه‌ی دسکتاپ (برنامه‌ی نصب‌شده) ممکن است.');
      setTimeout(() => setKeySavedMessage(null), 4500);
      return;
    }
    await setGeminiApiKey(cleanKey);
    setHasStoredKey(true);
    setKeySavedMessage('کلید ای‌پی‌آی شخصی شما به‌صورت امن ذخیره شد.');
    setTimeout(() => setKeySavedMessage(null), 3500);
    handleTestGeminiConnection(cleanKey);
  };

  const handleResetToSystemKey = async () => {
    setCustomKeyInput('');
    setHasStoredKey(false);
    await clearGeminiApiKey();
    setKeySavedMessage('کلید ای‌پی‌آی شخصی حذف شد.');
    setTimeout(() => setKeySavedMessage(null), 3500);
    handleTestGeminiConnection('');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({ userName });
    setSaveStatus('پروفایل بروزرسانی شد.');
    setTimeout(() => setSaveStatus(null), 3000);
  };

  const handleExportBackup = () => {
    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(currentState, null, 2));
      const downloadAnchor = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `Pensiv_Backup_${dateStr}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
    } catch (e) {
      console.error('Error exporting backup:', e);
      alert('خطا در پشتیبان‌گیری از اطلاعات');
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const result = event.target?.result as string;
        const parsed = JSON.parse(result);

        if (parsed.habits && parsed.journals && parsed.settings) {
          onImportState(parsed);
          alert('اطلاعات پشتیبان‌گیری با موفقیت بازگردانی شد.');
        } else {
          alert('فایل وارد شده ساختار معتبری ندارد.');
        }
      } catch (err) {
        console.error(err);
        alert('خطا در خواندن فایل پشتیبان.');
      }
    };
    reader.readAsText(file);
  };

  const handleResetData = () => {
    onImportState(INITIAL_STATE);
    setShowResetConfirm(false);
    setResetSuccess(true);
    setTimeout(() => setResetSuccess(false), 4000);
  };

  return (
    <div className="space-y-6" id="settings-tab-container">
      {/* Title */}
      <div className="glass-card p-4 rounded-xl">
        <h2 className="text-base font-bold text-stone-850 dark:text-white flex items-center gap-2">
          <SettingsIcon className="w-5 h-5 text-indigo-500" />
          تنظیمات
        </h2>
      </div>

      {/* Top 2 Cards Side-by-Side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="settings-grids">
        {/* Profile Settings */}
        <div className="glass-card p-5 rounded-2xl space-y-4 flex flex-col justify-between">
          <h3 className="font-bold text-sm text-stone-850 dark:text-white flex items-center gap-2 border-b border-stone-200/50 dark:border-white/10 pb-3">
            <User className="w-4 h-4 text-indigo-500" />
            پروفایل کاربر
          </h3>
          
          <form onSubmit={handleSaveProfile} className="space-y-4 my-auto">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-stone-500 dark:text-stone-400">نام کاربر</label>
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="نام خود را وارد کنید..."
                className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
                required
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 glass-btn-primary text-xs font-bold rounded-lg cursor-pointer transition-all"
            >
              ذخیره تغییرات
            </button>
          </form>

          <AnimatePresence>
            {saveStatus && (
              <motion.div
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 5 }}
                className="p-3 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 text-xs font-medium rounded-xl flex items-center gap-1.5 border border-emerald-100 dark:border-emerald-900"
              >
                <CheckCircle className="w-4 h-4" />
                <span>{saveStatus}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Combined Data Management & Backup */}
        <div className="glass-card p-5 rounded-2xl space-y-5 flex flex-col justify-between" id="data-management-settings-panel">
          <h3 className="font-bold text-sm text-stone-850 dark:text-white flex items-center gap-2 border-b border-stone-200/50 dark:border-white/10 pb-3">
            <FileJson className="w-4 h-4 text-indigo-500" />
            مدیریت داده‌ها و پشتیبان‌گیری
          </h3>

          {/* Backup & Restore section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleExportBackup}
              className="py-3 px-4 glass-btn rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
            >
              <Download className="w-4.5 h-4.5 text-indigo-500" />
              دانلود پشتیبان (JSON)
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="py-3 px-4 glass-btn-primary rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
            >
              <Upload className="w-4.5 h-4.5" />
              بازیابی پشتیبان (JSON)
            </button>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImportBackup}
              accept=".json"
              className="hidden"
            />
          </div>

          {/* Reset Section */}
          <div className="border-t border-stone-200/50 dark:border-white/10 pt-3">
            {resetSuccess && (
              <div className="p-3 bg-emerald-500/15 text-emerald-500 text-xs font-bold rounded-xl border border-emerald-500/20 w-full mb-2">
                ✓ تمامی اطلاعات با موفقیت پاک‌سازی شدند.
              </div>
            )}

            {showResetConfirm ? (
              <div className="p-3 bg-rose-500/10 rounded-2xl border border-rose-500/20 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400">آیا از حذف تمام داده‌ها مطمئن هستید؟</span>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleResetData}
                    className="py-1.5 px-3 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs transition-all active:scale-95 cursor-pointer shadow-sm"
                  >
                    بله، حذف کن
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetConfirm(false)}
                    className="py-1.5 px-3 bg-stone-200 hover:bg-stone-300 dark:bg-white/10 dark:hover:bg-white/20 text-stone-700 dark:text-stone-300 font-bold rounded-xl text-xs transition-all active:scale-95 cursor-pointer"
                  >
                    لغو
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="w-full py-2.5 px-4 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                حذف تمامی اطلاعات
              </button>
            )}
          </div>
        </div>
      </div>

      {/* GOOGLE DRIVE USER-OWNED SYNC CARD */}
      <div className="glass-card p-5 rounded-2xl space-y-4 border border-blue-500/20 bg-gradient-to-br from-blue-500/5 via-transparent to-indigo-500/5" id="google-drive-sync-panel">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-blue-500/15 pb-3">
          <h3 className="font-bold text-sm text-stone-850 dark:text-white flex items-center gap-2">
            <Cloud className="w-4.5 h-4.5 text-blue-400" />
            همگام‌سازی با گوگل درایو شخصی (کاربرمحور و کاملاً امن)
          </h3>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center gap-1">
            <Lock className="w-3 h-3" />
            ۱۰۰٪ شخصی و بدون ذخیره روی سرور
          </span>
        </div>

        <p className="text-xs text-stone-300 leading-relaxed">
          جهت همگام‌سازی خودکار، می‌توانید کلید <code className="bg-black/30 px-1.5 py-0.5 rounded text-blue-300 font-mono">Client ID</code> گوگل درایو شخصی خود را ثبت کنید. در صورت عدم تنظیم، اطلاعات روی حافظه داخلی اپلیکیشن ذخیره می‌شود.
        </p>

        <form onSubmit={handleSaveDriveClientId} className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="text-xs font-bold text-stone-200">
              کلید OAuth 2.0 Client ID گوگل شخصی:
            </label>
            <a 
              href="https://console.cloud.google.com/apis/credentials" 
              target="_blank" 
              rel="noreferrer"
              className="text-[11px] text-blue-400 hover:underline flex items-center gap-1"
            >
              راهنمای ساخت Client ID در کنسول گوگل
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={driveClientIdInput}
              onChange={(e) => setDriveClientIdInput(e.target.value)}
              placeholder="1234567890-abcdef...apps.googleusercontent.com"
              className="w-full glass-input rounded-xl px-3.5 py-2.5 text-xs font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-blue-500/40 text-stone-800 dark:text-white"
              dir="ltr"
            />
            <button
              type="submit"
              className="py-2 px-4 glass-btn-primary rounded-xl text-xs font-bold shrink-0 cursor-pointer"
            >
              ذخیره ID
            </button>
          </div>
        </form>

        {/* Sync Controls */}
        <div className="p-3.5 bg-black/20 rounded-xl border border-white/5 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleGoogleDriveLoginAndSync}
              disabled={driveSyncing}
              className="py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <CloudUpload className="w-4 h-4" />
              {driveSyncing ? 'در حال همگام‌سازی...' : 'اتصال و سینک با گوگل درایو'}
            </button>

            {activeDriveAccessToken && (
              <>
                <button
                  type="button"
                  onClick={handleManualDriveUpload}
                  disabled={driveSyncing}
                  className="py-2 px-3 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                  title="آپلود وضعیت کنونی روی درایو"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${driveSyncing ? 'animate-spin' : ''}`} />
                  آپلود به درایو
                </button>

                <button
                  type="button"
                  onClick={handleManualDriveDownload}
                  disabled={driveSyncing}
                  className="py-2 px-3 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                  title="دریافت وضعیت از درایو"
                >
                  <CloudDownload className="w-3.5 h-3.5" />
                  دانلود از درایو
                </button>
              </>
            )}
          </div>

          {settings.googleDriveLastSync && (
            <span className="text-[11px] text-stone-400 font-mono">
              آخرین همگام‌سازی: {settings.googleDriveLastSync}
            </span>
          )}
        </div>

        <AnimatePresence>
          {driveSyncStatus && (
            <motion.div
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 5 }}
              className={`p-3 text-xs font-medium rounded-xl flex items-center gap-2 border ${
                driveSyncStatus.ok 
                  ? 'bg-emerald-950/20 text-emerald-400 border-emerald-900' 
                  : 'bg-rose-950/20 text-rose-400 border-rose-900'
              }`}
            >
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{driveSyncStatus.message}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* CROSS-OS DIRECTORY BACKUP & AUTO-SYNC CARD (لینوکس و ویندوز) */}
      <div className="glass-card p-5 rounded-2xl space-y-4 border border-teal-500/20 bg-gradient-to-br from-teal-500/5 via-transparent to-cyan-500/5" id="directory-sync-panel">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-teal-500/15 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/15 text-teal-400 border border-teal-500/30">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-stone-850 dark:text-white flex items-center gap-2">
                دایرکتوری ذخیره‌سازی خودکار و همگام‌سازی بین‌سیستمی
              </h3>
            </div>
          </div>
        </div>

        {/* Hidden Directory Picker Input for universal OS file browsing */}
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

        {/* Directory Input Form */}
        <form onSubmit={handleSaveSyncDirectory} className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1.5">
              <Folder className="w-3.5 h-3.5 text-teal-400" />
              مسیر دایرکتوری ذخیره خودکار (Directory Path):
            </label>
            <span className="text-[11px] text-teal-400 font-mono">
              مسیر پیش‌فرض: ./pensiv_backups
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <input
              type="text"
              value={syncDirPath}
              onChange={(e) => setSyncDirPath(e.target.value)}
              placeholder="مثال: /home/user/pensiv_backups یا C:\pensiv_backups"
              className="w-full glass-input rounded-xl px-3.5 py-2.5 text-xs font-mono tracking-wide focus:outline-none focus:ring-2 focus:ring-teal-500/40 text-stone-800 dark:text-white"
              dir="ltr"
            />

            <button
              type="button"
              onClick={handlePickBrowserFolder}
              className="py-2.5 px-3.5 bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border border-teal-500/30 rounded-xl text-xs font-bold shrink-0 flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 whitespace-nowrap"
              title="انتخاب دایرکتوری از سیستم"
            >
              <FolderCheck className="w-4 h-4 text-teal-400" />
              <span>انتخاب دایرکتوری</span>
            </button>

            <button
              type="submit"
              className="py-2.5 px-4 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer shadow-sm active:scale-95 whitespace-nowrap"
            >
              ثبت دایرکتوری
            </button>
          </div>

          {/* Preset Suggestions */}
          <div className="flex items-center gap-2 flex-wrap text-[11px] text-stone-400">
            <span>مسیرهای نمونه:</span>
            <button
              type="button"
              onClick={() => {
                setSyncDirPath('~/pensiv_backups');
                onUpdateSettings({ syncDirectoryPath: '~/pensiv_backups' });
                refreshDirectoryStatus('~/pensiv_backups');
              }}
              className="px-2 py-0.5 rounded-lg bg-stone-500/10 hover:bg-teal-500/20 text-stone-300 hover:text-teal-300 border border-white/10 font-mono transition-colors cursor-pointer"
            >
              ~/pensiv_backups (لینوکس / مک)
            </button>
            <button
              type="button"
              onClick={() => {
                setSyncDirPath('~/Documents/pensiv_backups');
                onUpdateSettings({ syncDirectoryPath: '~/Documents/pensiv_backups' });
                refreshDirectoryStatus('~/Documents/pensiv_backups');
              }}
              className="px-2 py-0.5 rounded-lg bg-stone-500/10 hover:bg-teal-500/20 text-stone-300 hover:text-teal-300 border border-white/10 font-mono transition-colors cursor-pointer"
            >
              ~/Documents/pensiv_backups (همه‌ی سیستم‌ها)
            </button>
            <button
              type="button"
              onClick={() => {
                setSyncDirPath('./pensiv_backups');
                onUpdateSettings({ syncDirectoryPath: './pensiv_backups' });
                refreshDirectoryStatus('./pensiv_backups');
              }}
              className="px-2 py-0.5 rounded-lg bg-stone-500/10 hover:bg-teal-500/20 text-stone-300 hover:text-teal-300 border border-white/10 font-mono transition-colors cursor-pointer"
            >
              ./pensiv_backups (پوشه محلی پروژه)
            </button>
          </div>
        </form>

        {/* Sync Automation Options */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          {/* Toggle 1: Auto-load on Startup */}
          <div className="p-3.5 rounded-xl bg-black/20 border border-white/5 flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-stone-850 dark:text-stone-200">
              بارگیری خودکار در هنگام لود اپلیکیشن
            </span>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={settings.autoLoadOnStartup !== false}
                onChange={(e) => onUpdateSettings({ autoLoadOnStartup: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-stone-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-teal-500"></div>
            </label>
          </div>

          {/* Toggle 2: Auto-backup on Exit */}
          <div className="p-3.5 rounded-xl bg-black/20 border border-white/5 flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-stone-850 dark:text-stone-200">
              بکاپ‌گیری خودکار در هنگام بستن پروژه
            </span>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={settings.autoBackupOnExit !== false}
                onChange={(e) => onUpdateSettings({ autoBackupOnExit: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-stone-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-teal-500"></div>
            </label>
          </div>

          {/* Toggle 3: Periodic Auto-backup */}
          <div className="p-3.5 rounded-xl bg-black/20 border border-white/5 flex items-center justify-between gap-3 md:col-span-2">
            <span className="text-xs font-bold text-stone-850 dark:text-stone-200">
              پشتیبان‌گیری منظم دوره‌ای در پس‌زمینه (هر ۵ دقیقه)
            </span>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={settings.autoPeriodicBackup !== false}
                onChange={(e) => onUpdateSettings({ autoPeriodicBackup: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-stone-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-teal-500"></div>
            </label>
          </div>
        </div>

        {/* Action Controls & Manual Sync */}
        <div className="p-4 bg-black/25 rounded-xl border border-white/5 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleManualBackupToDirectory}
                disabled={directorySyncLoading}
                className="py-2 px-3.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <ArrowUpFromLine className="w-4 h-4" />
                {directorySyncLoading ? 'در حال عملیات...' : 'ذخیره فوری بکاپ در دایرکتوری'}
              </button>

              <button
                type="button"
                onClick={handleManualLoadFromDirectory}
                disabled={directorySyncLoading}
                className="py-2 px-3.5 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 rounded-xl text-xs font-bold flex items-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <ArrowDownToLine className="w-4 h-4" />
                بارگیری آخرین بکاپ از دایرکتوری
              </button>

              <button
                type="button"
                onClick={() => refreshDirectoryStatus()}
                disabled={directorySyncLoading}
                className="py-2 px-3 bg-stone-700/40 hover:bg-stone-700/60 text-stone-300 border border-white/10 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                title="بررسی مجدد وضعیت پوشه"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${directorySyncLoading ? 'animate-spin' : ''}`} />
                بررسی دایرکتوری
              </button>
            </div>

            {settings.lastDirectorySyncTime && (
              <span className="text-[11px] text-teal-400 font-mono">
                آخرین ذخیره دایرکتوری: {settings.lastDirectorySyncTime}
              </span>
            )}
          </div>

          {/* Directory Status Badge & File Details */}
          {directorySyncStatus && (
            <div className="pt-2 border-t border-white/5 flex items-center justify-between flex-wrap gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-stone-400">مسیر سیستمی:</span>
                <code className="bg-black/40 px-2 py-0.5 rounded text-teal-300 font-mono text-[11px]" dir="ltr">
                  {directorySyncStatus.directory}
                </code>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  directorySyncStatus.exists 
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' 
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                }`}>
                  {directorySyncStatus.exists ? `دایرکتوری موجود است (${directorySyncStatus.filesCount} بکاپ)` : 'دایرکتوری در اولین ذخیره ساخته می‌شود'}
                </span>
              </div>

              {directorySyncStatus.latestBackup && (
                <div className="text-[11px] text-stone-400 flex items-center gap-2">
                  <span>آخرین فایل:</span>
                  <span className="text-stone-200 font-mono">{directorySyncStatus.latestBackup.name}</span>
                  <span>({Math.round(directorySyncStatus.latestBackup.size / 1024)} KB)</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Directory Action Feedback Message */}
        <AnimatePresence>
          {directoryActionMsg && (
            <motion.div
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 5 }}
              className={`p-3 text-xs font-medium rounded-xl flex items-center gap-2 border ${
                directoryActionMsg.ok 
                  ? 'bg-teal-950/30 text-teal-300 border-teal-800' 
                  : 'bg-rose-950/30 text-rose-300 border-rose-800'
              }`}
            >
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{directoryActionMsg.message}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* THEME & APPEARANCE SETTINGS (تنظیمات دو تم ثابت: تم روز و تم شب) */}
      <div className="glass-card p-5 rounded-2xl space-y-4" id="theme-skin-settings-panel">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-stone-200/50 dark:border-white/10 pb-3">
          <h3 className="font-bold text-sm text-stone-850 dark:text-white flex items-center gap-2">
            <Palette className="w-4 h-4 text-indigo-500" />
            انتخاب تم و حالت نمایش (تم ثابت روز و شب)
          </h3>
          <span className="text-[11px] text-stone-400">طراحی مینیمال و استاندارد با کارایی بالا</span>
        </div>

        {/* EXCLUSIVE DARK GLASS THEME DISPLAY */}
        <div className="pt-1">
          <div className="p-4 rounded-2xl text-right bg-indigo-600/15 border border-indigo-500/40 text-white shadow-md ring-1 ring-indigo-500/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                <Moon className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-black text-white">تم تاریک شیشه‌ای مدرن (Dark Frosted Glass)</div>
                <div className="text-[11px] text-stone-300 dark:text-stone-300 mt-0.5">پوشش یکپارچه تمام‌تاریک، استایل مدرن و محافظ چشم به صورت پیش‌فرض</div>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-indigo-600/40 text-indigo-200 border border-indigo-400/40 text-xs font-bold shrink-0">
              تم فعال
            </span>
          </div>
        </div>

        {/* NOTIFICATIONS CONTROL */}
        <div className="p-3.5 bg-black/20 rounded-xl border border-white/5 flex items-center justify-between flex-wrap gap-3 mt-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-500/10 text-purple-400 rounded-xl">
              <Bell className="w-5 h-5" />
            </div>
            <h4 className="text-xs font-bold text-stone-200">نوتیفیکیشن‌ها</h4>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={async () => {
                const nextState = !settings.notificationsEnabled;
                onUpdateSettings({ notificationsEnabled: nextState });

                // Play audio chime immediately
                playNotificationChime();

                if (nextState) {
                  // Try browser native notification safely (catch iframe permission restrictions)
                  try {
                    if ('Notification' in window) {
                      const perm = await Notification.requestPermission().catch(() => 'denied');
                      if (perm === 'granted') {
                        new Notification('Pensiv - یادآوری فعال شد 🔔', {
                          body: 'نوتیفیکیشن اپلیکیشن برای برنامه‌های شما با موفقیت فعال گردید.',
                          icon: '/icon.png'
                        });
                      }
                    }
                  } catch (e) {
                    console.log('Iframe notification restricted:', e);
                  }

                  if (onTestNotification) {
                    onTestNotification('نوتیفیکیشن فعال شد 🔔', 'سیستم یادآوری صوتی و تصویری درون‌برنامه‌ای با موفقیت فعال شد.');
                  }
                }
              }}
              className={`py-2 px-4 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs active:scale-95 transition-all ${
                settings.notificationsEnabled
                  ? 'bg-emerald-600 text-white border border-emerald-500 hover:bg-emerald-700'
                  : 'glass-btn-primary'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              {settings.notificationsEnabled ? '✓ نوتیفیکیشن فعال است (کلیک جهت غیرفعال‌سازی)' : 'فعال‌سازی سیستم نوتیفیکیشن'}
            </button>

            {settings.notificationsEnabled && (
              <button
                type="button"
                onClick={() => {
                  playNotificationChime();
                  if (onTestNotification) {
                    onTestNotification('تست سیستم نوتیفیکیشن 🔔', 'این یک پیام آزمایشی جهت اطمینان از صحت عملکرد صدای زنگ و بنر هشدار است.');
                  }
                }}
                className="py-2 px-3 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-500/25 transition-all cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5 text-indigo-500" />
                تست ارسال هشدار
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Gemini API & AI Engine Settings Panel (Full Width Below) */}
      <div className="glass-card p-5 rounded-2xl space-y-4 border border-indigo-500/20 bg-gradient-to-br from-indigo-500/5 via-transparent to-purple-500/5" id="gemini-api-card">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-indigo-500/15 pb-3">
          <h3 className="font-bold text-sm text-stone-850 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-500 animate-pulse" />
            تنظیمات هوش مصنوعی
          </h3>
          <span className="px-3 py-1 rounded-full text-[11px] font-extrabold bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-indigo-500" />
            Gemini 3.5 Flash
          </span>
        </div>

        {/* CUSTOM API KEY INPUT FORM */}
        <form onSubmit={handleSaveCustomApiKey} className="p-4 bg-white/40 dark:bg-black/30 rounded-xl border border-indigo-500/20 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1.5">
              <Key className="w-4 h-4 text-amber-500" />
              کلید API:
            </label>

            {hasStoredKey ? (
              <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <Check className="w-3 h-3" />
                فعال
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                ثبت نشده
              </span>
            )}
          </div>

          <div className="relative">
            <input
              type={showKeyPassword ? 'text' : 'password'}
              value={customKeyInput}
              onChange={(e) => setCustomKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full glass-input rounded-xl px-3.5 py-2.5 pl-10 text-xs font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-indigo-500/40 text-stone-800 dark:text-white"
              dir="ltr"
            />
            <button
              type="button"
              onClick={() => setShowKeyPassword(!showKeyPassword)}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-1 cursor-pointer transition-colors"
              title={showKeyPassword ? 'مخفی کردن' : 'نمایش'}
            >
              {showKeyPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2.5 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="py-2 px-4 glass-btn-primary rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95 transition-all"
              >
                <Save className="w-3.5 h-3.5 text-emerald-400" />
                ذخیره کلید
              </button>

              {(hasStoredKey || customKeyInput) && (
                <button
                  type="button"
                  onClick={handleResetToSystemKey}
                  className="py-2 px-3.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-rose-500/30 active:scale-95 transition-all shadow-2xs"
                  title="حذف کلید"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  حذف کلید
                </button>
              )}
            </div>

            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
              className="py-2 px-3.5 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition-all cursor-pointer border border-indigo-400/30"
            >
              <Key className="w-3.5 h-3.5" />
              دریافت کلید رایگان
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {keySavedMessage && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2 border border-emerald-500/20"
            >
              <CheckCircle className="w-4 h-4" />
              {keySavedMessage}
            </motion.div>
          )}
        </form>

        {/* Connection Test & Status */}
        <div className="p-4 bg-stone-100/60 dark:bg-black/30 rounded-xl border border-stone-200/50 dark:border-white/10 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <div className={`w-2.5 h-2.5 rounded-full ${hasStoredKey ? 'bg-emerald-500 animate-ping' : 'bg-amber-500'}`} />
              <span className="text-xs font-bold text-stone-700 dark:text-stone-200">
                وضعیت: {hasStoredKey ? 'کلید شخصی فعال است' : 'کلید ثبت نشده است'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleTestGeminiConnection()}
              disabled={testingApi}
              className="py-2 px-4 glass-btn-primary rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50 transition-all active:scale-95 shadow-sm"
            >
              <Activity className={`w-3.5 h-3.5 ${testingApi ? 'animate-spin text-amber-400' : 'text-indigo-400'}`} />
              {testingApi ? 'در حال ارتباط...' : 'تست اتصال API'}
            </button>
          </div>

          {apiTestResult && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className={`p-3 rounded-xl text-xs font-medium border flex items-start gap-2.5 ${
                apiTestResult.ok
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
              }`}
            >
              <Bot className="w-4.5 h-4.5 shrink-0 mt-0.5 text-indigo-500" />
              <div className="space-y-1">
                <p className="font-bold">{apiTestResult.message}</p>
                {apiTestResult.sampleResponse && (
                  <p className="text-[11px] opacity-85">پاسخ نمونه: «{apiTestResult.sampleResponse}»</p>
                )}
              </div>
            </motion.div>
          )}
        </div>

        {/* AI Personality / Tone Selection */}
        <div className="space-y-2 pt-1">
          <label className="text-xs font-bold text-stone-700 dark:text-stone-300 block">
            لحن پاسخ‌دهی دستیار:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onUpdateSettings({ aiTone: 'poetic' })}
              className={`p-3 rounded-xl text-xs font-bold transition-all border text-right cursor-pointer flex items-center justify-center ${
                (settings.aiTone || 'poetic') === 'poetic'
                  ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-600 dark:text-indigo-300 shadow-xs'
                  : 'bg-stone-100/40 dark:bg-black/20 border-stone-200/40 dark:border-white/5 text-stone-600 dark:text-stone-400'
              }`}
            >
              <span>✨ شاعرانه و ادبی</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ aiTone: 'practical' })}
              className={`p-3 rounded-xl text-xs font-bold transition-all border text-right cursor-pointer flex items-center justify-center ${
                settings.aiTone === 'practical'
                  ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-600 dark:text-indigo-300 shadow-xs'
                  : 'bg-stone-100/40 dark:bg-black/20 border-stone-200/40 dark:border-white/5 text-stone-600 dark:text-stone-400'
              }`}
            >
              <span>🎯 کاربردی و مستقیم</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ aiTone: 'concise' })}
              className={`p-3 rounded-xl text-xs font-bold transition-all border text-right cursor-pointer flex items-center justify-center ${
                settings.aiTone === 'concise'
                  ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-600 dark:text-indigo-300 shadow-xs'
                  : 'bg-stone-100/40 dark:bg-black/20 border-stone-200/40 dark:border-white/5 text-stone-600 dark:text-stone-400'
              }`}
            >
              <span>⚡ خلاصه و سریع</span>
            </button>
          </div>
        </div>
      </div>

      {/* License & Pro Activation Status Card */}
      <div className="glass-card p-5 rounded-2xl space-y-4 border border-amber-500/20 bg-gradient-to-br from-amber-500/5 via-transparent to-purple-500/5" id="license-status-card">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-amber-500/15 pb-3">
          <h3 className="font-bold text-sm text-stone-850 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-500" />
            وضعیت لایسنس و فعال‌سازی بخش‌های ویژه
          </h3>
          <span className={`px-3 py-1 rounded-full text-[11px] font-extrabold flex items-center gap-1.5 ${
            isProUnlocked 
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25'
              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25'
          }`}>
            {isProUnlocked ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                نسخه کامل (دائمی)
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-amber-500" />
                نسخه محدود
              </>
            )}
          </span>
        </div>

        <div className="space-y-3">
          {isProUnlocked ? (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-3">
              <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0" />
              <div>
                <p className="font-bold">تمامی بخش‌های نرم‌افزار به صورت کامل و دائمی فعال هستند.</p>
                <p className="text-[11px] opacity-80 mt-0.5">دسترسی به «داشبورد سرمایه و هزینه» و «طراحی مایند مپ» برای همیشه در این اپلیکیشن باز است.</p>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-stone-700 dark:text-stone-300 space-y-2">
              <p className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-2">
                <Lock className="w-4 h-4" />
                بخش‌های «داشبورد سرمایه و هزینه» و «مایند مپ» نیازمند خرید لایسنس هستند.
              </p>
              <p className="leading-relaxed text-[11px]">
                برای استفاده از این قسمت نرم‌افزار را به صورت کامل خریداری کنید. برای خرید می‌توانید به ایمیل{' '}
                <a 
                  href="mailto:m.abotalebi1398@gmail.com?subject=%D8%AE%D8%B1%DB%8C%D8%AF%20%D9%86%D8%B1%D9%85%20%D8%A7%D9%81%D8%B2%D8%A7%D8%B1" 
                  className="font-mono font-bold text-amber-600 dark:text-amber-400 underline dir-ltr inline-block"
                >
                  m.abotalebi1398@gmail.com
                </a>{' '}
                پیام بدهید و موضوع را «خرید نرم افزار» انتخاب کنید. با دریافت رمز یا فایل <span className="font-mono text-amber-600 dark:text-amber-400">password.txt</span>، می‌توانید بخش‌ها را به صورت همیشگی فعال نمایید.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
