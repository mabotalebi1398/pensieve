/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Play, Pause, SkipForward, SkipBack, Plus, Trash2, Music, 
  Headphones, Sparkles, Link2, Image, Upload,
  Wifi, HardDrive, Check, AlertCircle, FileAudio, FolderUp,
  Download, Database, RefreshCw, Folder, Save
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Track } from '../types';
import { 
  saveAudioToOfflineStorage, 
  removeAudioFromOfflineStorage, 
  getOfflineStorageStats 
} from '../utils/audioStorage';

interface PlayerManagerProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  onSelectTrack: (track: Track) => void;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onAddTrack: (title: string, artist: string, url: string, coverUrl: string, isOffline?: boolean) => void;
  onDeleteTrack: (trackId: string) => void;
}

// Extract embedded ID3 APIC picture tag from audio file ArrayBuffer
async function extractAudioCover(file: File): Promise<{ coverUrl: string; extractedTitle?: string; extractedArtist?: string }> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const buffer = e.target?.result as ArrayBuffer;
        if (!buffer || buffer.byteLength < 10) {
          return resolve({ coverUrl: generateCanvasCover(file.name) });
        }
        const view = new DataView(buffer);

        // Check ID3 magic bytes 'ID3'
        if (view.getUint8(0) === 0x49 && view.getUint8(1) === 0x44 && view.getUint8(2) === 0x33) {
          const version = view.getUint8(3); // 3 or 4
          const flags = view.getUint8(4);
          const size = (view.getUint8(6) << 21) | (view.getUint8(7) << 14) | (view.getUint8(8) << 7) | view.getUint8(9);

          let offset = 10;
          if ((flags & 0x40) !== 0) {
            const extSize = (view.getUint8(10) << 21) | (view.getUint8(11) << 14) | (view.getUint8(12) << 7) | view.getUint8(13);
            offset += extSize + 4;
          }

          const end = Math.min(buffer.byteLength, 10 + size);

          while (offset < end - 10) {
            const frameId = String.fromCharCode(
              view.getUint8(offset),
              view.getUint8(offset + 1),
              view.getUint8(offset + 2),
              view.getUint8(offset + 3)
            );

            let frameSize = 0;
            if (version === 4) {
              frameSize = (view.getUint8(offset + 4) << 21) | (view.getUint8(offset + 5) << 14) | (view.getUint8(offset + 6) << 7) | view.getUint8(offset + 7);
            } else {
              frameSize = (view.getUint8(offset + 4) << 24) | (view.getUint8(offset + 5) << 16) | (view.getUint8(offset + 6) << 8) | view.getUint8(offset + 7);
            }

            if (frameSize <= 0 || offset + 10 + frameSize > end) break;

            if (frameId === 'APIC') {
              const frameData = new Uint8Array(buffer, offset + 10, frameSize);
              let mimeEnd = 1;
              while (mimeEnd < frameData.length && frameData[mimeEnd] !== 0) {
                mimeEnd++;
              }
              const mimeType = new TextDecoder('ascii').decode(frameData.subarray(1, mimeEnd)) || 'image/jpeg';
              let descEnd = mimeEnd + 2;
              while (descEnd < frameData.length && frameData[descEnd] !== 0) {
                descEnd++;
              }
              descEnd++;

              const imgBytes = frameData.subarray(descEnd);
              if (imgBytes.length > 0) {
                const blob = new Blob([imgBytes], { type: mimeType.includes('/') ? mimeType : 'image/jpeg' });
                const coverUrl = URL.createObjectURL(blob);
                return resolve({ coverUrl });
              }
            }

            offset += 10 + frameSize;
          }
        }
      } catch (err) {
        console.warn('Error reading audio metadata cover:', err);
      }

      // Fallback stylized cover
      resolve({ coverUrl: generateCanvasCover(file.name) });
    };

    reader.onerror = () => resolve({ coverUrl: generateCanvasCover(file.name) });
    reader.readAsArrayBuffer(file.slice(0, 1024 * 1024 * 3)); // Read first 3MB for tag parsing
  });
}

function generateCanvasCover(fileName: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 300;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Beautiful gradient cover
    const grad = ctx.createLinearGradient(0, 0, 300, 300);
    grad.addColorStop(0, '#6366f1');
    grad.addColorStop(0.5, '#8b5cf6');
    grad.addColorStop(1, '#ec4899');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 300, 300);

    // Decorative vinyl rings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(150, 150, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(150, 150, 70, 0, Math.PI * 2);
    ctx.stroke();

    // Center title initials
    const cleanName = fileName.replace(/\.[^/.]+$/, '').trim();
    const initials = cleanName.slice(0, 2).toUpperCase() || '♫';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'black 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, 150, 150);
  }
  return canvas.toDataURL('image/png');
}

export default function PlayerManager({
  tracks,
  currentTrack,
  isPlaying,
  onSelectTrack,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
  onAddTrack,
  onDeleteTrack
}: PlayerManagerProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [addMode, setAddMode] = useState<'online' | 'offline'>('offline');
  const [filterMode, setFilterMode] = useState<'all' | 'online' | 'offline'>('all');

  // Form states
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [url, setUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [confirmDeleteTrackId, setConfirmDeleteTrackId] = useState<string | null>(null);

  // Offline Uploading states
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [batchImportProgress, setBatchImportProgress] = useState<{ current: number; total: number; folderName?: string } | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [uploadedCoverPreview, setUploadedCoverPreview] = useState<string | null>(null);
  const [offlineAudioUrl, setOfflineAudioUrl] = useState<string | null>(null);
  const [offlineFileName, setOfflineFileName] = useState<string | null>(null);
  const [selectedRawFile, setSelectedRawFile] = useState<File | null>(null);
  const [storageStats, setStorageStats] = useState<{ totalTracks: number; totalBytes: number; formattedSize: string }>({
    totalTracks: 0,
    totalBytes: 0,
    formattedSize: '0 B'
  });
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const multiFileInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (msg: string) => {
    setNoticeMessage(msg);
    setTimeout(() => setNoticeMessage(null), 4500);
  };

  // Refresh storage stats on mount and track changes
  const refreshStats = async () => {
    try {
      const stats = await getOfflineStorageStats();
      setStorageStats(stats);
    } catch (err) {
      console.warn('Failed to load storage stats:', err);
    }
  };

  useEffect(() => {
    refreshStats();
  }, [tracks]);

  const handleOnlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !artist.trim() || !url.trim()) return;
    
    const finalCover = coverUrl.trim() || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&auto=format&fit=crop&q=60';
    
    onAddTrack(title.trim(), artist.trim(), url.trim(), finalCover, false);
    resetForm();
  };

  const handleOfflineFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingFile(true);
    setSelectedRawFile(file);
    try {
      // Create ObjectURL for audio playback preview
      const audioObjectUrl = URL.createObjectURL(file);
      setOfflineAudioUrl(audioObjectUrl);
      setOfflineFileName(file.name);

      // Auto set Title & Artist from filename
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      const parts = cleanName.split('-');
      if (parts.length >= 2) {
        setArtist(parts[0].trim());
        setTitle(parts.slice(1).join('-').trim());
      } else {
        setTitle(cleanName);
        setArtist('آفلاین (فایل محلی)');
      }

      // Extract ID3 Album Artwork
      const { coverUrl: extractedCover } = await extractAudioCover(file);
      setUploadedCoverPreview(extractedCover);
    } catch (err) {
      console.error('Error processing audio file:', err);
    } finally {
      setIsProcessingFile(false);
    }
  };

  // Process multiple audio files (from folder or multi-file selection)
  const processBatchAudioFiles = async (files: File[], sourceName?: string) => {
    const audioFiles = files.filter(f => 
      f.type.startsWith('audio/') || 
      /\.(mp3|wav|ogg|m4a|aac|flac|opus|wma)$/i.test(f.name)
    );

    if (audioFiles.length === 0) {
      showNotice('هیچ فایل صوتی در پوشه یا موارد انتخابی یافت نشد.');
      return;
    }

    setBatchImportProgress({ current: 0, total: audioFiles.length, folderName: sourceName });

    let addedCount = 0;
    for (let i = 0; i < audioFiles.length; i++) {
      const file = audioFiles[i];
      setBatchImportProgress({ current: i + 1, total: audioFiles.length, folderName: sourceName });
      
      try {
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        const parts = cleanName.split('-');
        let songTitle = cleanName;
        let songArtist = sourceName ? `پوشه ${sourceName}` : 'آفلاین (فایل محلی)';
        if (parts.length >= 2) {
          songArtist = parts[0].trim();
          songTitle = parts.slice(1).join('-').trim();
        }

        const { coverUrl: extractedCover } = await extractAudioCover(file);
        const finalCover = extractedCover || generateCanvasCover(songTitle);
        const trackId = 't_off_' + Date.now() + '_' + i;

        const persistedBlobUrl = await saveAudioToOfflineStorage(trackId, file, file.name);
        onAddTrack(songTitle, songArtist, persistedBlobUrl || URL.createObjectURL(file), finalCover, true);
        addedCount++;
      } catch (err) {
        console.error('Error importing audio file:', file.name, err);
      }
    }

    setBatchImportProgress(null);
    refreshStats();
    showNotice(`${addedCount} قطعه موسیقی با موفقیت از پوشه به آرشیو آفلاین افزوده شد.`);
    setShowAddForm(false);
  };

  const handleFolderSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fileArray = Array.from(files) as File[];
    // Find folder name from relative path if available
    const firstPath = (files[0] as any).webkitRelativePath;
    const folderName = firstPath ? firstPath.split('/')[0] : 'پوشه موسیقی';
    processBatchAudioFiles(fileArray, folderName);
    e.target.value = '';
  };

  const handleMultiFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fileArray = Array.from(files) as File[];
    processBatchAudioFiles(fileArray, 'انتخاب گروهی');
    e.target.value = '';
  };

  const handleOpenFolderPicker = async () => {
    if (typeof window !== 'undefined' && 'showDirectoryPicker' in window) {
      try {
        const dirHandle = await (window as any).showDirectoryPicker();
        const files: File[] = [];
        
        async function readDir(handle: any) {
          for await (const entry of handle.values()) {
            if (entry.kind === 'file') {
              try {
                const file = await entry.getFile();
                if (file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac|opus|wma)$/i.test(file.name)) {
                  files.push(file);
                }
              } catch (e) {
                console.warn('Error reading file from dir:', e);
              }
            } else if (entry.kind === 'directory') {
              // Read subfolders too
              try {
                await readDir(entry);
              } catch (e) {
                console.warn('Error reading subfolder:', e);
              }
            }
          }
        }

        await readDir(dirHandle);

        if (files.length > 0) {
          await processBatchAudioFiles(files, dirHandle.name);
          return;
        } else {
          showNotice(`هیچ فایل صوتی در پوشه "${dirHandle.name}" یافت نشد.`);
          return;
        }
      } catch (err: any) {
        if (err.name === 'AbortError') return; // User cancelled
        console.warn('showDirectoryPicker error, falling back to input:', err);
      }
    }

    // Fallback to hidden directory file input
    folderInputRef.current?.click();
  };

  const handleOfflineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offlineAudioUrl || !title.trim() || !selectedRawFile) return;

    const finalCover = uploadedCoverPreview || generateCanvasCover(title);
    const finalArtist = artist.trim() || 'فایل شخصی';
    const newTrackId = 't_off_' + Date.now();

    try {
      // Save permanently into IndexedDB
      const persistedBlobUrl = await saveAudioToOfflineStorage(
        newTrackId,
        selectedRawFile,
        selectedRawFile.name
      );

      onAddTrack(title.trim(), finalArtist, persistedBlobUrl || offlineAudioUrl, finalCover, true);
      refreshStats();
    } catch (err) {
      console.error('Error saving to offline storage:', err);
      onAddTrack(title.trim(), finalArtist, offlineAudioUrl, finalCover, true);
    }

    resetForm();
  };

  const handleDeleteWithStorage = async (trackId: string) => {
    try {
      await removeAudioFromOfflineStorage(trackId);
      refreshStats();
    } catch (err) {
      console.warn('Error removing from offline storage:', err);
    }
    onDeleteTrack(trackId);
  };

  const resetForm = () => {
    setTitle('');
    setArtist('');
    setUrl('');
    setCoverUrl('');
    setOfflineAudioUrl(null);
    setUploadedCoverPreview(null);
    setOfflineFileName(null);
    setSelectedRawFile(null);
    setShowAddForm(false);
  };

  const filteredTracks = tracks.filter(t => {
    if (filterMode === 'online') return !t.isOffline;
    if (filterMode === 'offline') return !!t.isOffline;
    return true;
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch" id="player-manager-tab-view">
      
      {/* Left Column (LG: 5) - Large Retro Disc Player */}
      <div className="lg:col-span-5 glass-card p-6 rounded-2xl flex flex-col items-center justify-between h-[580px] max-h-[580px] relative overflow-hidden shrink-0">
        {/* Blurred background cover art inside player card */}
        {currentTrack && (
          <div 
            className="absolute inset-0 bg-cover bg-center filter blur-3xl scale-110 opacity-30 transition-all duration-1000 z-0"
            style={{ backgroundImage: `url(${currentTrack.coverUrl})` }}
          />
        )}

        <div className="relative z-10 text-center w-full">
          {currentTrack?.isOffline && (
            <div className="flex items-center justify-center mb-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-600 dark:text-purple-300 border border-purple-500/30">
                آفلاین
              </span>
            </div>
          )}
          
          {/* Main Album Art or Rotating Vinyl */}
          <div className="flex justify-center my-6">
            <div className="relative w-52 h-52 rounded-full border-4 border-white/20 shadow-2xl overflow-hidden flex items-center justify-center bg-stone-950/80 backdrop-blur-md">
              {currentTrack ? (
                <motion.img 
                  src={currentTrack.coverUrl} 
                  alt={currentTrack.title} 
                  className="w-full h-full object-cover"
                  animate={{ rotate: isPlaying ? 360 : 0 }}
                  transition={{ repeat: Infinity, duration: 15, ease: 'linear' }}
                />
              ) : (
                <div className="text-stone-400 flex flex-col items-center gap-2">
                  <Headphones className="w-10 h-10 animate-bounce" />
                  <span className="text-xs font-semibold">موزیکی در حال پخش نیست</span>
                </div>
              )}
              {/* Vinyl center cutout hole */}
              <div className="absolute w-12 h-12 rounded-full bg-white/80 dark:bg-slate-900/80 border-4 border-stone-900/60 dark:border-white/20 flex items-center justify-center">
                <div className="w-2.5 h-2.5 rounded-full bg-stone-400" />
              </div>
            </div>
          </div>

          {/* Current track metadata */}
          <div className="h-14">
            {currentTrack ? (
              <div className="space-y-1">
                <h4 className="font-bold text-base text-stone-850 dark:text-white truncate px-4">{currentTrack.title}</h4>
                <p className="text-xs text-stone-500 dark:text-stone-400 truncate px-4">{currentTrack.artist}</p>
              </div>
            ) : (
              <p className="text-xs text-stone-500 dark:text-stone-400 font-semibold">یک موسیقی را از لیست انتخاب کنید تا پخش آغاز شود</p>
            )}
          </div>
        </div>

        {/* Audio Visualizer simulator lines */}
        <div className="relative z-10 flex items-center justify-center gap-1.5 h-10 w-full px-6">
          {isPlaying ? (
            Array.from({ length: 15 }).map((_, i) => (
              <motion.div
                key={i}
                className="w-1 bg-indigo-500 dark:bg-indigo-400 rounded-full"
                animate={{ height: [8, Math.floor(Math.random() * 32) + 8, 8] }}
                transition={{ repeat: Infinity, duration: 0.5 + Math.random() * 0.4, ease: 'easeInOut' }}
              />
            ))
          ) : (
            <div className="h-0.5 w-1/2 bg-stone-200/50 dark:bg-white/10 rounded-full" />
          )}
        </div>

        {/* Player controls */}
        <div className="relative z-10 flex items-center justify-center gap-4 w-full">
          <button
            onClick={onPrevTrack}
            className="p-3 bg-white/30 hover:bg-white/50 dark:bg-white/5 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300 rounded-xl border border-white/10 transition-all active:scale-95 cursor-pointer"
            title="قبلی"
          >
            <SkipBack className="w-5 h-5" />
          </button>

          <button
            onClick={onTogglePlay}
            className="p-5 bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white rounded-full hover:scale-105 active:scale-95 transition-all shadow-lg flex items-center justify-center cursor-pointer border border-white/10"
            title={isPlaying ? 'پاز' : 'پخش'}
          >
            {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current" />}
          </button>

          <button
            onClick={onNextTrack}
            className="p-3 bg-white/30 hover:bg-white/50 dark:bg-white/5 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300 rounded-xl border border-white/10 transition-all active:scale-95 cursor-pointer"
            title="بعدی"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>

      </div>

      {/* Right Column (LG: 7) - Tracks list and custom creation */}
      <div className="lg:col-span-7 flex flex-col h-[580px] max-h-[580px] min-h-0">
        
        {/* Playlist Panel */}
        <div className="glass-card p-5 rounded-2xl flex-1 flex flex-col h-full min-h-0 overflow-hidden">
          <div className="flex flex-col h-full flex-1 min-h-0 overflow-hidden">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-3 shrink-0">
              <h3 className="font-bold text-stone-850 dark:text-white text-sm md:text-base flex items-center gap-2">
                <Music className="w-4.5 h-4.5 text-indigo-500" />
                آرشیو موزیک و پادکست
              </h3>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Select Music Folder Button */}
                <button
                  type="button"
                  onClick={handleOpenFolderPicker}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shadow-md"
                  title="انتخاب پوشه آهنگ‌ها از کامپیوتر یا دستگاه"
                >
                  <Folder className="w-3.5 h-3.5" />
                  <span>پوشه موزیک</span>
                </button>

                {/* Select Multiple Audio Files Button */}
                <button
                  type="button"
                  onClick={() => multiFileInputRef.current?.click()}
                  className="px-3 py-1.5 bg-stone-200/70 hover:bg-stone-300 dark:bg-white/10 dark:hover:bg-white/20 text-stone-700 dark:text-stone-200 text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                  title="انتخاب چند فایل صوتی هم‌زمان"
                >
                  <FolderUp className="w-3.5 h-3.5" />
                  <span>انتخاب چند فایل</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowAddForm(!showAddForm)}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shadow-md"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showAddForm ? 'بستن' : 'افزودن تکی'}
                </button>
              </div>
            </div>

            {/* Hidden Folder & Multi-file inputs */}
            <input
              ref={(el) => {
                folderInputRef.current = el;
                if (el) {
                  el.setAttribute('webkitdirectory', '');
                  el.setAttribute('directory', '');
                }
              }}
              type="file"
              multiple
              onChange={handleFolderSelect}
              className="hidden"
            />
            <input
              ref={(el) => {
                multiFileInputRef.current = el;
              }}
              type="file"
              multiple
              accept="audio/*"
              onChange={handleMultiFileSelect}
              className="hidden"
            />

            {/* BATCH IMPORT PROGRESS BANNER */}
            {batchImportProgress && (
              <div className="mb-3 p-3 bg-purple-500/15 border border-purple-500/30 rounded-xl space-y-2 animate-pulse">
                <div className="flex items-center justify-between text-xs font-bold text-purple-700 dark:text-purple-300">
                  <span className="flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    در حال استخراج و ذخیره آهنگ‌ها از {batchImportProgress.folderName || 'پوشه'}...
                  </span>
                  <span>{batchImportProgress.current} از {batchImportProgress.total}</span>
                </div>
                <div className="w-full bg-purple-200/50 dark:bg-purple-950/50 h-2 rounded-full overflow-hidden">
                  <div 
                    className="bg-purple-600 h-full transition-all duration-200"
                    style={{ width: `${Math.round((batchImportProgress.current / batchImportProgress.total) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* NOTICE MESSAGE TOAST */}
            {noticeMessage && (
              <div className="mb-3 p-2.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>{noticeMessage}</span>
              </div>
            )}

            {/* DIRECTORY FILTER TABS & PERSISTENT STORAGE STATS */}
            <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-stone-200/50 dark:border-white/5 overflow-x-auto">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    filterMode === 'all'
                      ? 'bg-white text-black shadow-xs font-black'
                      : 'bg-stone-100 dark:bg-white/5 text-stone-600 dark:text-stone-400 hover:bg-stone-200/60 hover:text-black dark:hover:text-black'
                  }`}
                  style={filterMode === 'all' ? { color: '#000000', backgroundColor: '#FFFFFF' } : undefined}
                >
                  همه ({tracks.length})
                </button>

                <button
                  type="button"
                  onClick={() => setFilterMode('offline')}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    filterMode === 'offline'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-stone-100 dark:bg-white/5 text-purple-600 dark:text-purple-400 hover:bg-purple-500/10'
                  }`}
                >
                  <HardDrive className="w-3.5 h-3.5" />
                  <span>دایرکتوری آفلاین</span>
                  <span className="text-[10px] opacity-80">({tracks.filter(t => t.isOffline).length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFilterMode('online')}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    filterMode === 'online'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-stone-100 dark:bg-white/5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10'
                  }`}
                >
                  <Wifi className="w-3.5 h-3.5" />
                  <span>آنلاین</span>
                  <span className="text-[10px] opacity-80">({tracks.filter(t => !t.isOffline).length})</span>
                </button>
              </div>

              {storageStats.totalTracks > 0 && (
                <div className="text-[10px] font-bold text-stone-500 dark:text-stone-400 flex items-center gap-1 bg-purple-500/10 px-2 py-1 rounded-lg border border-purple-500/20 shrink-0">
                  <Database className="w-3 h-3 text-purple-500" />
                  <span>حافظه محلی: {storageStats.formattedSize}</span>
                </div>
              )}
            </div>

            {/* OFFLINE DIRECTORY INFO BANNER */}
            {filterMode === 'offline' && (
              <div className="p-3 mb-3 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span className="text-stone-700 dark:text-stone-200 text-[11px] leading-relaxed">
                    موسیقی‌های دایرکتوری آفلاین در <strong>حافظه پایدار IndexedDB</strong> ذخیره می‌شوند و پس از رفرش یا قطع اینترنت هم در دسترس هستند.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAddMode('offline');
                    setShowAddForm(true);
                  }}
                  className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-[10px] font-bold shrink-0 shadow-xs cursor-pointer"
                >
                  + افزودن فایل
                </button>
              </div>
            )}

            {/* ADD MUSIC FORM WITH ONLINE & OFFLINE TABS */}
            <AnimatePresence>
              {showAddForm && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden mb-4"
                >
                  <div className="bg-stone-100/80 dark:bg-black/40 p-4 rounded-xl border border-stone-200/60 dark:border-white/10 space-y-4">
                    
                    {/* Form Sub-Tabs */}
                    <div className="flex items-center gap-2 border-b border-stone-200/60 dark:border-white/10 pb-3">
                      <button
                        type="button"
                        onClick={() => setAddMode('offline')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                          addMode === 'offline'
                            ? 'bg-purple-600 text-white shadow-md'
                            : 'bg-stone-200/60 dark:bg-white/10 text-stone-600 dark:text-stone-300 hover:bg-stone-300'
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        آفلاین
                      </button>

                      <button
                        type="button"
                        onClick={() => setAddMode('online')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                          addMode === 'online'
                            ? 'bg-indigo-600 text-white shadow-md'
                            : 'bg-stone-200/60 dark:bg-white/10 text-stone-600 dark:text-stone-300 hover:bg-stone-300'
                        }`}
                      >
                        <Wifi className="w-3.5 h-3.5" />
                        آنلاین
                      </button>
                    </div>

                    {/* OFFLINE UPLOAD FORM */}
                    {addMode === 'offline' ? (
                      <form onSubmit={handleOfflineSubmit} className="space-y-3">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="audio/*"
                          onChange={handleOfflineFileSelect}
                          className="hidden"
                        />

                        {/* Import Options Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={handleOpenFolderPicker}
                            className="border-2 border-dashed border-purple-500/40 hover:border-purple-500 rounded-2xl p-3 text-center cursor-pointer transition-all bg-purple-500/5 hover:bg-purple-500/10 flex flex-col items-center justify-center gap-1.5 active:scale-95"
                          >
                            <Folder className="w-6 h-6 text-purple-600 dark:text-purple-400" />
                            <span className="text-xs font-bold text-stone-800 dark:text-stone-200">
                              انتخاب پوشه کامل
                            </span>
                            <span className="text-[10px] text-stone-500 dark:text-stone-400">
                              بارگیری تمام فایل‌های درون پوشه
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => multiFileInputRef.current?.click()}
                            className="border-2 border-dashed border-indigo-500/40 hover:border-indigo-500 rounded-2xl p-3 text-center cursor-pointer transition-all bg-indigo-500/5 hover:bg-indigo-500/10 flex flex-col items-center justify-center gap-1.5 active:scale-95"
                          >
                            <FolderUp className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                            <span className="text-xs font-bold text-stone-800 dark:text-stone-200">
                              انتخاب چند فایل
                            </span>
                            <span className="text-[10px] text-stone-500 dark:text-stone-400">
                              انتخاب دسته‌جمعی آهنگ‌ها
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="border-2 border-dashed border-stone-400/40 hover:border-purple-500 rounded-2xl p-3 text-center cursor-pointer transition-all bg-white/40 dark:bg-white/5 hover:bg-purple-500/5 flex flex-col items-center justify-center gap-1.5 active:scale-95"
                          >
                            <Music className="w-6 h-6 text-stone-600 dark:text-stone-300" />
                            <span className="text-xs font-bold text-stone-800 dark:text-stone-200">
                              {offlineFileName ? 'تغییر فایل تکی' : 'انتخاب فایل تکی'}
                            </span>
                            <span className="text-[10px] text-stone-500 dark:text-stone-400">
                              با امکان تغییر نام و کاور
                            </span>
                          </button>
                        </div>

                        {/* Preview Extracted Cover & Meta */}
                        {offlineAudioUrl && (
                          <div className="p-3 bg-white/50 dark:bg-stone-900/50 rounded-xl border border-purple-500/20 flex items-center gap-3">
                            {uploadedCoverPreview ? (
                              <img
                                src={uploadedCoverPreview}
                                alt="کاور کاور"
                                className="w-14 h-14 rounded-xl object-cover shadow-md border border-white/20"
                              />
                            ) : (
                              <div className="w-14 h-14 rounded-xl bg-purple-600 flex items-center justify-center text-white font-bold text-xs">
                                ♫
                              </div>
                            )}

                            <div className="flex-1 space-y-1">
                              <span className="text-[10px] font-bold text-purple-500 flex items-center gap-1">
                                <Check className="w-3 h-3" />
                                کاور و فایل با موفقیت شناسایی شد
                              </span>
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={title}
                                  onChange={(e) => setTitle(e.target.value)}
                                  placeholder="عنوان آهنگ..."
                                  required
                                  className="px-2 py-1 bg-white dark:bg-black/40 border border-stone-200 dark:border-white/10 rounded-lg text-xs font-bold"
                                />
                                <input
                                  type="text"
                                  value={artist}
                                  onChange={(e) => setArtist(e.target.value)}
                                  placeholder="نام خواننده..."
                                  required
                                  className="px-2 py-1 bg-white dark:bg-black/40 border border-stone-200 dark:border-white/10 rounded-lg text-xs font-bold"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={!offlineAudioUrl || isProcessingFile}
                          className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer shadow-md transition-all flex items-center justify-center gap-2"
                        >
                          ذخیره
                        </button>
                      </form>
                    ) : (
                      /* ONLINE LINK FORM */
                      <form onSubmit={handleOnlineSubmit} className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-3xs font-bold text-stone-500 dark:text-stone-400 block">عنوان آهنگ</label>
                            <input
                              type="text"
                              value={title}
                              onChange={(e) => setTitle(e.target.value)}
                              placeholder="مثلا: پیانو فرکانس آلفا"
                              className="w-full p-2 bg-white/60 dark:bg-black/25 border border-stone-200/50 dark:border-white/10 rounded-lg text-xs focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right font-bold"
                              required
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-3xs font-bold text-stone-500 dark:text-stone-400 block">نام هنرمند / ناشر</label>
                            <input
                              type="text"
                              value={artist}
                              onChange={(e) => setArtist(e.target.value)}
                              placeholder="مثلا: بتهوون، امبینت ذن"
                              className="w-full p-2 bg-white/60 dark:bg-black/25 border border-stone-200/50 dark:border-white/10 rounded-lg text-xs focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right font-bold"
                              required
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-3xs font-bold text-stone-500 dark:text-stone-400 flex items-center gap-1">
                            <Link2 className="w-3 h-3 text-indigo-500" />
                            لینک مستقیم فایل صوتی (MP3/WAV)
                          </label>
                          <input
                            type="url"
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            placeholder="https://example.com/audio.mp3"
                            className="w-full p-2 bg-white/60 dark:bg-black/25 border border-stone-200/50 dark:border-white/10 rounded-lg text-xs focus:outline-none focus:border-indigo-400 text-stone-700 dark:text-indigo-300 font-mono text-left"
                            required
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-3xs font-bold text-stone-500 dark:text-stone-400 flex items-center gap-1">
                            <Image className="w-3 h-3 text-indigo-500" />
                            آدرس تصویر کاور (اختیاری)
                          </label>
                          <input
                            type="url"
                            value={coverUrl}
                            onChange={(e) => setCoverUrl(e.target.value)}
                            placeholder="https://example.com/cover.jpg"
                            className="w-full p-2 bg-white/60 dark:bg-black/25 border border-stone-200/50 dark:border-white/10 rounded-lg text-xs focus:outline-none focus:border-indigo-400 text-stone-700 dark:text-indigo-300 font-mono text-left"
                          />
                        </div>

                        <button
                          type="submit"
                          className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer shadow-md transition-all flex items-center justify-center gap-2"
                        >
                          ذخیره
                        </button>
                      </form>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Tracks loop */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1.5 custom-scrollbar">
              {filteredTracks.length === 0 ? (
                <div className="text-center py-8 text-stone-400 text-xs font-semibold">
                  موزیکی در این بخش موجود نیست.
                </div>
              ) : (
                filteredTracks.map((track) => {
                  const isActive = currentTrack?.id === track.id;
                  return (
                    <div
                      key={track.id}
                      className={`flex items-center justify-between p-2.5 rounded-2xl border transition-all cursor-pointer ${
                        isActive 
                          ? 'bg-indigo-500/15 dark:bg-indigo-500/25 border-indigo-500/40 font-semibold shadow-sm' 
                          : 'bg-white/20 dark:bg-white/5 border-white/5 hover:bg-white/30 dark:hover:bg-white/10'
                      }`}
                      onClick={() => onSelectTrack(track)}
                    >
                      <div className="flex items-center gap-3">
                        <img 
                          src={track.coverUrl} 
                          alt={track.title} 
                          className="w-10 h-10 rounded-xl object-cover shadow-sm border border-white/10 shrink-0"
                        />
                        <div className="text-right">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-xs block ${isActive ? 'text-indigo-600 dark:text-indigo-400 font-bold' : 'text-stone-850 dark:text-stone-200'}`}>
                              {track.title}
                            </span>
                            {track.isOffline && (
                              <span className="px-1.5 py-0.2 rounded-md text-[9px] font-extrabold bg-purple-500/20 text-purple-600 dark:text-purple-300 border border-purple-500/20">
                                آفلاین
                              </span>
                            )}
                          </div>
                          <span className="text-3xs text-stone-500 dark:text-stone-400 block mt-0.5">{track.artist}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        {isActive && isPlaying && (
                          <div className="flex items-center gap-0.5 h-3 px-1">
                            <span className="w-0.5 h-3 bg-indigo-500 dark:bg-indigo-400 rounded-full animate-pulse" />
                            <span className="w-0.5 h-2 bg-indigo-500 dark:bg-indigo-400 rounded-full animate-pulse delay-75" />
                            <span className="w-0.5 h-3 bg-indigo-500 dark:bg-indigo-400 rounded-full animate-pulse delay-150" />
                          </div>
                        )}

                        {confirmDeleteTrackId === track.id ? (
                          <button
                            onClick={() => {
                              handleDeleteWithStorage(track.id);
                              setConfirmDeleteTrackId(null);
                            }}
                            className="px-2 py-1 text-4xs font-bold text-white bg-rose-500 hover:bg-rose-600 rounded-lg active:scale-95 transition-all cursor-pointer flex items-center gap-1 shrink-0 animate-pulse"
                            title="تایید نهایی حذف"
                          >
                            <Trash2 className="w-3 h-3" />
                            تایید
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setConfirmDeleteTrackId(track.id);
                              setTimeout(() => setConfirmDeleteTrackId(curr => curr === track.id ? null : curr), 4000);
                            }}
                            className="p-1.5 text-stone-400 hover:text-rose-500 hover:bg-rose-50/50 dark:hover:bg-rose-950/20 rounded-lg active:scale-95 border border-transparent hover:border-white/10 transition-all cursor-pointer shrink-0"
                            title="حذف از لیست"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}
