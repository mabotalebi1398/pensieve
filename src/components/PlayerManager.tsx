/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Play, Pause, SkipForward, SkipBack, Plus, Trash2, Music, 
  Headphones, Sparkles, Link2, Image, Upload,
  Wifi, HardDrive, Check, AlertCircle, FileAudio, FolderUp,
  Download, Database, RefreshCw, Folder, Save, Search, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Track } from '../types';
import { 
  saveAudioToOfflineStorage, 
  removeAudioFromOfflineStorage, 
  getOfflineStorageStats 
} from '../utils/audioStorage';
import { apiFetch, chooseMusicDirNative } from '../lib/secureKey';

interface PlayerManagerProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  onSelectTrack: (track: Track) => void;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onAddTrack: (title: string, artist: string, url: string, coverUrl: string, isOffline?: boolean, customId?: string) => void;
  onAddBatchTracks?: (tracks: Track[]) => void;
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
    const grad = ctx.createLinearGradient(0, 0, 300, 300);
    grad.addColorStop(0, '#6366f1');
    grad.addColorStop(0.5, '#8b5cf6');
    grad.addColorStop(1, '#ec4899');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 300, 300);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(150, 150, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(150, 150, 70, 0, Math.PI * 2);
    ctx.stroke();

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
  onAddBatchTracks,
  onDeleteTrack
}: PlayerManagerProps) {
  // Main dual-section state: 'offline' vs 'online'
  const [activeTab, setActiveTab] = useState<'offline' | 'online'>('offline');
  const [showAddForm, setShowAddForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Online Form states
  const [onlineTitle, setOnlineTitle] = useState('');
  const [onlineArtist, setOnlineArtist] = useState('');
  const [onlineUrl, setOnlineUrl] = useState('');
  const [onlineCoverUrl, setOnlineCoverUrl] = useState('');

  // Offline Form states
  const [offlineTitle, setOfflineTitle] = useState('');
  const [offlineArtist, setOfflineArtist] = useState('');
  const [uploadedCoverPreview, setUploadedCoverPreview] = useState<string | null>(null);
  const [offlineAudioUrl, setOfflineAudioUrl] = useState<string | null>(null);
  const [offlineFileName, setOfflineFileName] = useState<string | null>(null);
  const [selectedRawFile, setSelectedRawFile] = useState<File | null>(null);

  // Status & processing states
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [batchImportProgress, setBatchImportProgress] = useState<{ current: number; total: number; folderName?: string } | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [confirmDeleteTrackId, setConfirmDeleteTrackId] = useState<string | null>(null);
  const [isScanningDir, setIsScanningDir] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const multiFileInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = (text: string, isError = false) => {
    setNoticeMessage({ text, isError });
    setTimeout(() => setNoticeMessage(null), 5000);
  };

  // Filter tracks according to active tab and search query
  const offlineTracks = tracks.filter(t => !!t.isOffline);
  const onlineTracks = tracks.filter(t => !t.isOffline);

  const currentTabTracks = activeTab === 'offline' ? offlineTracks : onlineTracks;
  const filteredTracks = currentTabTracks.filter(t => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q);
  });

  // Handle Online Track Submit
  const handleOnlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onlineTitle.trim() || !onlineArtist.trim() || !onlineUrl.trim()) return;

    const finalCover = onlineCoverUrl.trim() || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&auto=format&fit=crop&q=60';
    const trackId = 't_on_' + Date.now();

    onAddTrack(onlineTitle.trim(), onlineArtist.trim(), onlineUrl.trim(), finalCover, false, trackId);
    setOnlineTitle('');
    setOnlineArtist('');
    setOnlineUrl('');
    setOnlineCoverUrl('');
    setShowAddForm(false);
    showNotice('موزیک آنلاین با موفقیت به لیست افزوده شد.');
  };

  // Helper to convert File to Base64
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = reader.result as string;
        const base64 = res.split(',')[1] || '';
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  // Save single file either to server endpoint or IndexedDB
  const persistAudioFile = async (file: File, id: string): Promise<string> => {
    // 1. If file has a native OS path (e.g. in Electron), use permanent server stream URL
    if ((file as any).path) {
      return `/api/audio/stream?path=${encodeURIComponent((file as any).path)}`;
    }

    // 2. Try saving to server via /api/audio/upload (up to 45MB)
    if (file.size < 45 * 1024 * 1024) {
      try {
        const base64Data = await fileToBase64(file);
        const res = await apiFetch('/api/audio/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, base64Data })
        });
        const data = await res.json();
        if (data.ok && data.track?.url) {
          return data.track.url;
        }
      } catch (err) {
        console.warn('Server upload fallback to IndexedDB:', err);
      }
    }

    // 3. Fallback to IndexedDB (maintaining exact same ID)
    const blobUrl = await saveAudioToOfflineStorage(id, file, file.name);
    return blobUrl || URL.createObjectURL(file);
  };

  // Handle Single Offline File Select
  const handleOfflineFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingFile(true);
    setSelectedRawFile(file);
    try {
      const audioObjectUrl = URL.createObjectURL(file);
      setOfflineAudioUrl(audioObjectUrl);
      setOfflineFileName(file.name);

      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      const parts = cleanName.split('-');
      if (parts.length >= 2) {
        setOfflineArtist(parts[0].trim());
        setOfflineTitle(parts.slice(1).join('-').trim());
      } else {
        setOfflineTitle(cleanName);
        setOfflineArtist('آفلاین (فایل محلی)');
      }

      const { coverUrl: extractedCover } = await extractAudioCover(file);
      setUploadedCoverPreview(extractedCover);
    } catch (err) {
      console.error('Error processing audio file:', err);
    } finally {
      setIsProcessingFile(false);
    }
  };

  // Save Single Offline File
  const handleOfflineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRawFile || !offlineTitle.trim()) return;

    setIsProcessingFile(true);
    const newTrackId = 't_off_' + Date.now();
    try {
      const finalCover = uploadedCoverPreview || generateCanvasCover(offlineTitle);
      const finalArtist = offlineArtist.trim() || 'فایل محلی';
      const permanentUrl = await persistAudioFile(selectedRawFile, newTrackId);

      onAddTrack(offlineTitle.trim(), finalArtist, permanentUrl, finalCover, true, newTrackId);
      showNotice('قطعه آفلاین با موفقیت به آرشیو افزوده شد.');
      resetOfflineForm();
    } catch (err: any) {
      console.error('Error saving offline file:', err);
      showNotice('خطا در ذخیره‌سازی فایل صوتی.', true);
    } finally {
      setIsProcessingFile(false);
    }
  };

  // Batch process audio files from folder or multi-file selection
  const processBatchAudioFiles = async (files: File[], sourceName?: string) => {
    const audioFiles = files.filter(f => 
      f.type.startsWith('audio/') || 
      /\.(mp3|wav|ogg|m4a|aac|flac|opus|wma|webm)$/i.test(f.name)
    );

    if (audioFiles.length === 0) {
      showNotice('هیچ فایل صوتی معتبری در پوشه انتخابی یافت نشد.', true);
      return;
    }

    setBatchImportProgress({ current: 0, total: audioFiles.length, folderName: sourceName });

    const newTracks: Track[] = [];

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

        const trackId = 't_off_' + Date.now() + '_' + i;
        const { coverUrl: extractedCover } = await extractAudioCover(file);
        const finalCover = extractedCover || generateCanvasCover(songTitle);
        const permanentUrl = await persistAudioFile(file, trackId);

        newTracks.push({
          id: trackId,
          title: songTitle,
          artist: songArtist,
          url: permanentUrl,
          coverUrl: finalCover,
          isOffline: true
        });
      } catch (err) {
        console.error('Error importing audio file:', file.name, err);
      }
    }

    if (newTracks.length > 0) {
      if (onAddBatchTracks) {
        onAddBatchTracks(newTracks);
      } else {
        newTracks.forEach(t => onAddTrack(t.title, t.artist, t.url, t.coverUrl, true, t.id));
      }
      showNotice(`${newTracks.length} قطعه موسیقی با موفقیت به آرشیو آفلاین افزوده شد.`);
    }

    setBatchImportProgress(null);
    setShowAddForm(false);
  };

  // Open music folder scanner (Native dialog -> Server scan -> showDirectoryPicker -> input)
  const handleOpenFolderPicker = async () => {
    setIsScanningDir(true);
    try {
      // 1. If running in desktop app (Electron), use native OS folder dialog
      const nativeDir = await chooseMusicDirNative();
      if (nativeDir) {
        const res = await apiFetch(`/api/audio/scan-directory?dir=${encodeURIComponent(nativeDir)}`);
        const data = await res.json();
        if (data.ok && Array.isArray(data.tracks) && data.tracks.length > 0) {
          if (onAddBatchTracks) {
            onAddBatchTracks(data.tracks);
          } else {
            data.tracks.forEach((t: Track) => onAddTrack(t.title, t.artist, t.url, t.coverUrl, true, t.id));
          }
          showNotice(`${data.tracks.length} آهنگ از پوشه «${data.directory}» اضافه شد.`);
          return;
        } else {
          showNotice(`هیچ فایل صوتی در پوشه «${nativeDir}» یافت نشد.`, true);
          return;
        }
      }

      // 2. Try browser showDirectoryPicker API
      if (typeof window !== 'undefined' && 'showDirectoryPicker' in window) {
        try {
          const dirHandle = await (window as any).showDirectoryPicker();
          const files: File[] = [];

          async function readDir(handle: any) {
            for await (const entry of handle.values()) {
              if (entry.kind === 'file') {
                try {
                  const file = await entry.getFile();
                  if (file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac|opus|wma|webm)$/i.test(file.name)) {
                    files.push(file);
                  }
                } catch (e) {
                  console.warn('Error reading file from dir:', e);
                }
              } else if (entry.kind === 'directory') {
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
            showNotice(`هیچ فایل صوتی در پوشه "${dirHandle.name}" یافت نشد.`, true);
            return;
          }
        } catch (err: any) {
          if (err.name === 'AbortError') return;
        }
      }

      // 3. Fallback: Scan default Linux/OS Music directory through server
      const res = await apiFetch('/api/audio/scan-directory');
      const data = await res.json();
      if (data.ok && Array.isArray(data.tracks) && data.tracks.length > 0) {
        if (onAddBatchTracks) {
          onAddBatchTracks(data.tracks);
        } else {
          data.tracks.forEach((t: Track) => onAddTrack(t.title, t.artist, t.url, t.coverUrl, true, t.id));
        }
        showNotice(`${data.tracks.length} قطعه موسیقی از پوشه پیش‌فرض Music سیستم افزوده شد.`);
        return;
      }

      // 4. Last fallback: Hidden file input with directory picker
      folderInputRef.current?.click();
    } catch (err: any) {
      console.warn('Error scanning directory:', err);
      folderInputRef.current?.click();
    } finally {
      setIsScanningDir(false);
    }
  };

  const handleFolderInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fileArray = Array.from(files) as File[];
    const firstPath = (files[0] as any).webkitRelativePath;
    const folderName = firstPath ? firstPath.split('/')[0] : 'پوشه موسیقی';
    processBatchAudioFiles(fileArray, folderName);
    e.target.value = '';
  };

  const handleMultiFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fileArray = Array.from(files) as File[];
    processBatchAudioFiles(fileArray, 'انتخاب گروهی');
    e.target.value = '';
  };

  const handleDeleteWithStorage = async (trackId: string) => {
    try {
      await removeAudioFromOfflineStorage(trackId);
    } catch (err) {
      console.warn('Error removing from offline storage:', err);
    }
    onDeleteTrack(trackId);
  };

  const resetOfflineForm = () => {
    setOfflineTitle('');
    setOfflineArtist('');
    setOfflineAudioUrl(null);
    setUploadedCoverPreview(null);
    setOfflineFileName(null);
    setSelectedRawFile(null);
    setShowAddForm(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pb-12" id="player-manager-tab-view" dir="rtl">
      
      {/* Left Column (LG: 5) - Retro Vinyl Disc Player */}
      <div className="lg:col-span-5 bg-[#12151c] border border-[#232733] p-6 rounded-2xl flex flex-col items-center justify-between h-[600px] max-h-[600px] relative overflow-hidden shrink-0 shadow-2xl">
        {currentTrack && (
          <div 
            className="absolute inset-0 bg-cover bg-center filter blur-3xl scale-125 opacity-25 transition-all duration-1000 z-0"
            style={{ backgroundImage: `url(${currentTrack.coverUrl})` }}
          />
        )}

        <div className="relative z-10 text-center w-full">
          {currentTrack && (
            <div className="flex items-center justify-center mb-1">
              <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                currentTrack.isOffline 
                  ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' 
                  : 'bg-[#1f6feb]/20 text-[#58a6ff] border-[#1f6feb]/30'
              }`}>
                {currentTrack.isOffline ? 'موزیک آفلاین (سیستم)' : 'موزیک آنلاین (وب)'}
              </span>
            </div>
          )}

          {/* Rotating Vinyl Disc */}
          <div className="flex justify-center my-5">
            <div className="relative w-52 h-52 rounded-full border-4 border-[#2b3345] shadow-2xl overflow-hidden flex items-center justify-center bg-[#0d1017] backdrop-blur-md">
              {currentTrack ? (
                <motion.img 
                  src={currentTrack.coverUrl} 
                  alt={currentTrack.title} 
                  className="w-full h-full object-cover"
                  animate={{ rotate: isPlaying ? 360 : 0 }}
                  transition={{ repeat: Infinity, duration: 18, ease: 'linear' }}
                />
              ) : (
                <div className="text-[#8b949e] flex flex-col items-center gap-2">
                  <Headphones className="w-10 h-10 animate-bounce text-[#58a6ff]" />
                  <span className="text-xs font-semibold">موزیکی در حال پخش نیست</span>
                </div>
              )}
              {/* Vinyl center cutout hole */}
              <div className="absolute w-12 h-12 rounded-full bg-[#161b22] border-4 border-[#30363d] flex items-center justify-center shadow-inner">
                <div className="w-3 h-3 rounded-full bg-[#58a6ff]" />
              </div>
            </div>
          </div>

          {/* Current track metadata */}
          <div className="h-14">
            {currentTrack ? (
              <div className="space-y-1">
                <h4 className="font-bold text-sm md:text-base text-[#f0f3f6] truncate px-4">{currentTrack.title}</h4>
                <p className="text-xs text-[#8b949e] truncate px-4">{currentTrack.artist}</p>
              </div>
            ) : (
              <p className="text-xs text-[#8b949e] font-semibold">یک قطعه را از بخش آفلاین یا آنلاین انتخاب کنید</p>
            )}
          </div>
        </div>

        {/* Audio Visualizer Waves Simulator */}
        <div className="relative z-10 flex items-center justify-center gap-1.5 h-10 w-full px-6">
          {isPlaying ? (
            Array.from({ length: 17 }).map((_, i) => (
              <motion.div
                key={i}
                className="w-1 bg-[#58a6ff] rounded-full"
                animate={{ height: [8, Math.floor(Math.random() * 32) + 8, 8] }}
                transition={{ repeat: Infinity, duration: 0.45 + Math.random() * 0.4, ease: 'easeInOut' }}
              />
            ))
          ) : (
            <div className="h-0.5 w-1/2 bg-[#21262d] rounded-full" />
          )}
        </div>

        {/* Player controls */}
        <div className="relative z-10 flex items-center justify-center gap-4 w-full">
          <button
            onClick={onPrevTrack}
            className="p-3 bg-[#161b22] hover:bg-[#21262d] text-[#c9d1d9] rounded-xl border border-[#30363d] transition-all active:scale-95 cursor-pointer shadow-sm"
            title="قبلی"
          >
            <SkipBack className="w-5 h-5" />
          </button>

          <button
            onClick={onTogglePlay}
            className="p-4 bg-[#1f6feb] hover:bg-[#388bfd] text-white rounded-full hover:scale-105 active:scale-95 transition-all shadow-xl flex items-center justify-center cursor-pointer border border-[#388bfd]/50"
            title={isPlaying ? 'توقف' : 'پخش'}
          >
            {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current translate-x-0.5" />}
          </button>

          <button
            onClick={onNextTrack}
            className="p-3 bg-[#161b22] hover:bg-[#21262d] text-[#c9d1d9] rounded-xl border border-[#30363d] transition-all active:scale-95 cursor-pointer shadow-sm"
            title="بعدی"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Right Column (LG: 7) - Two Main Sections: Offline & Online */}
      <div className="lg:col-span-7 flex flex-col h-[600px] max-h-[600px] min-h-0">
        
        <div className="bg-[#12151c] border border-[#232733] p-5 rounded-2xl flex-1 flex flex-col h-full min-h-0 overflow-hidden shadow-2xl">
          <div className="flex flex-col h-full flex-1 min-h-0 overflow-hidden">
            
            {/* 1. Header with Title & Main Search Bar */}
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-3 shrink-0">
              <h3 className="font-bold text-[#f0f3f6] text-sm md:text-base flex items-center gap-2">
                <Music className="w-5 h-5 text-[#58a6ff]" />
                <span>آرشیو موزیک و پادکست</span>
              </h3>

              {/* Action Buttons based on Active Tab */}
              <div className="flex items-center gap-2 flex-wrap">
                {activeTab === 'offline' ? (
                  <>
                    <button
                      type="button"
                      onClick={handleOpenFolderPicker}
                      disabled={isScanningDir}
                      className="px-3 py-1.5 bg-[#8957e5] hover:bg-[#a371f7] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shadow-md disabled:opacity-50"
                      title="انتخاب پوشه موزیک سیستم یا اسکن پوشه Music"
                    >
                      <Folder className="w-4 h-4" />
                      <span>{isScanningDir ? 'در حال اسکن...' : 'پوشه موزیک'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => multiFileInputRef.current?.click()}
                      className="px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer border border-[#30363d]"
                      title="انتخاب چند فایل صوتی هم‌زمان"
                    >
                      <FolderUp className="w-3.5 h-3.5 text-[#58a6ff]" />
                      <span>چند فایل</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowAddForm(!showAddForm)}
                      className="px-3 py-1.5 bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shadow-md"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{showAddForm ? 'بستن' : 'افزودن تکی'}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddForm(!showAddForm)}
                    className="px-3 py-1.5 bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shadow-md"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showAddForm ? 'بستن' : 'افزودن لینک آنلاین'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Hidden File Inputs */}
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
              onChange={handleFolderInputChange}
              className="hidden"
            />
            <input
              ref={(el) => {
                multiFileInputRef.current = el;
              }}
              type="file"
              multiple
              accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus"
              onChange={handleMultiFileInputChange}
              className="hidden"
            />

            {/* 2. THE DUAL TAB SWITCH: OFFLINE vs ONLINE */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#0d1017] border border-[#21262d] rounded-xl mb-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('offline');
                  setShowAddForm(false);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'offline'
                    ? 'bg-[#1f2637] text-[#58a6ff] border border-[#2e3b56] shadow-sm font-black'
                    : 'text-[#8b949e] hover:text-[#f0f3f6] hover:bg-[#161b24]'
                }`}
              >
                <HardDrive className="w-4 h-4 text-[#8957e5]" />
                <span>موزیک آفلاین (سیستم)</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
                  activeTab === 'offline' ? 'bg-[#8957e5]/25 text-[#a371f7]' : 'bg-[#21262d] text-[#8b949e]'
                }`}>
                  {offlineTracks.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('online');
                  setShowAddForm(false);
                }}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'online'
                    ? 'bg-[#1f2637] text-[#58a6ff] border border-[#2e3b56] shadow-sm font-black'
                    : 'text-[#8b949e] hover:text-[#f0f3f6] hover:bg-[#161b24]'
                }`}
              >
                <Wifi className="w-4 h-4 text-[#58a6ff]" />
                <span>موزیک آنلاین (اینترنتی)</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
                  activeTab === 'online' ? 'bg-[#1f6feb]/25 text-[#58a6ff]' : 'bg-[#21262d] text-[#8b949e]'
                }`}>
                  {onlineTracks.length}
                </span>
              </button>
            </div>

            {/* BATCH IMPORT PROGRESS BANNER */}
            {batchImportProgress && (
              <div className="mb-3 p-3 bg-purple-500/15 border border-purple-500/30 rounded-xl space-y-2 animate-pulse shrink-0">
                <div className="flex items-center justify-between text-xs font-bold text-purple-300">
                  <span className="flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    در حال استخراج و ذخیره‌سازی از {batchImportProgress.folderName || 'پوشه'}...
                  </span>
                  <span className="font-mono">{batchImportProgress.current} / {batchImportProgress.total}</span>
                </div>
                <div className="w-full bg-purple-950/60 h-2 rounded-full overflow-hidden">
                  <div 
                    className="bg-[#a371f7] h-full transition-all duration-150"
                    style={{ width: `${Math.round((batchImportProgress.current / batchImportProgress.total) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* NOTICE MESSAGE BANNER */}
            {noticeMessage && (
              <div className={`mb-3 p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shrink-0 border ${
                noticeMessage.isError 
                  ? 'bg-[#da3633]/15 text-[#f85149] border-[#da3633]/30' 
                  : 'bg-[#238636]/15 text-[#3fb950] border-[#238636]/30'
              }`}>
                {noticeMessage.isError ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
                <span>{noticeMessage.text}</span>
              </div>
            )}

            {/* 3. ADD FORMS COLLAPSIBLE */}
            <AnimatePresence>
              {showAddForm && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden mb-3 shrink-0"
                >
                  <div className="bg-[#0d1017] p-4 rounded-xl border border-[#232733] space-y-3">
                    
                    {activeTab === 'offline' ? (
                      /* OFFLINE UPLOAD FORM */
                      <form onSubmit={handleOfflineSubmit} className="space-y-3">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus"
                          onChange={handleOfflineFileSelect}
                          className="hidden"
                        />

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={handleOpenFolderPicker}
                            className="border border-dashed border-[#8957e5]/40 hover:border-[#8957e5] rounded-xl p-3 text-center cursor-pointer transition-all bg-[#8957e5]/10 hover:bg-[#8957e5]/20 flex flex-col items-center justify-center gap-1 active:scale-95"
                          >
                            <Folder className="w-5 h-5 text-[#a371f7]" />
                            <span className="text-xs font-bold text-[#f0f3f6]">انتخاب پوشه کامل</span>
                            <span className="text-[10px] text-[#8b949e]">اسکن تمام فایل‌های پوشه</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="border border-dashed border-[#30363d] hover:border-[#58a6ff] rounded-xl p-3 text-center cursor-pointer transition-all bg-[#161b22] hover:bg-[#1f2637] flex flex-col items-center justify-center gap-1 active:scale-95"
                          >
                            <FileAudio className="w-5 h-5 text-[#58a6ff]" />
                            <span className="text-xs font-bold text-[#f0f3f6]">
                              {offlineFileName ? 'تغییر فایل انتخابی' : 'انتخاب فایل صوتی'}
                            </span>
                            <span className="text-[10px] text-[#8b949e]">با امکان ویرایش نام</span>
                          </button>
                        </div>

                        {offlineFileName && (
                          <div className="p-3 bg-[#161b22] rounded-xl border border-[#30363d] flex items-center gap-3">
                            {uploadedCoverPreview ? (
                              <img
                                src={uploadedCoverPreview}
                                alt="کاور"
                                className="w-12 h-12 rounded-lg object-cover border border-[#30363d]"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-lg bg-[#8957e5] flex items-center justify-center text-white font-bold text-xs">
                                ♫
                              </div>
                            )}

                            <div className="flex-1 space-y-1.5">
                              <span className="text-[10.5px] font-bold text-[#3fb950] flex items-center gap-1">
                                <Check className="w-3 h-3" />
                                فایل شناسایی شد: {offlineFileName}
                              </span>
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="text"
                                  value={offlineTitle}
                                  onChange={(e) => setOfflineTitle(e.target.value)}
                                  placeholder="عنوان آهنگ..."
                                  required
                                  className="px-2.5 py-1.5 bg-[#0d1017] border border-[#30363d] focus:border-[#58a6ff] rounded-lg text-xs text-[#c9d1d9] outline-none"
                                />
                                <input
                                  type="text"
                                  value={offlineArtist}
                                  onChange={(e) => setOfflineArtist(e.target.value)}
                                  placeholder="نام خواننده / هنرمند..."
                                  required
                                  className="px-2.5 py-1.5 bg-[#0d1017] border border-[#30363d] focus:border-[#58a6ff] rounded-lg text-xs text-[#c9d1d9] outline-none"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={!selectedRawFile || isProcessingFile}
                          className="w-full py-2 bg-[#8957e5] hover:bg-[#a371f7] disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer shadow-md transition-all flex items-center justify-center gap-2"
                        >
                          {isProcessingFile ? 'در حال ذخیره‌سازی...' : 'ذخیره در آرشیو آفلاین'}
                        </button>
                      </form>
                    ) : (
                      /* ONLINE STREAM FORM */
                      <form onSubmit={handleOnlineSubmit} className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-[#8b949e] block">عنوان آهنگ</label>
                            <input
                              type="text"
                              value={onlineTitle}
                              onChange={(e) => setOnlineTitle(e.target.value)}
                              placeholder="مثال: موسیقی آرامش‌بخش فرکانس آلفا"
                              className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs text-[#c9d1d9] outline-none"
                              required
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-[#8b949e] block">نام هنرمند / ناشر</label>
                            <input
                              type="text"
                              value={onlineArtist}
                              onChange={(e) => setOnlineArtist(e.target.value)}
                              placeholder="مثال: بتهوون، لو-فای استودیو"
                              className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs text-[#c9d1d9] outline-none"
                              required
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-[#8b949e] flex items-center gap-1">
                            <Link2 className="w-3.5 h-3.5 text-[#58a6ff]" />
                            لینک مستقیم فایل صوتی (MP3/WAV/AAC)
                          </label>
                          <input
                            type="url"
                            value={onlineUrl}
                            onChange={(e) => setOnlineUrl(e.target.value)}
                            placeholder="https://example.com/audio.mp3"
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs text-[#58a6ff] font-mono outline-none text-left"
                            dir="ltr"
                            required
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-[#8b949e] flex items-center gap-1">
                            <Image className="w-3.5 h-3.5 text-[#58a6ff]" />
                            آدرس اینترنتی کاور آلبوم (اختیاری)
                          </label>
                          <input
                            type="url"
                            value={onlineCoverUrl}
                            onChange={(e) => setOnlineCoverUrl(e.target.value)}
                            placeholder="https://example.com/cover.jpg"
                            className="w-full px-3 py-2 bg-[#161b22] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs text-[#8b949e] font-mono outline-none text-left"
                            dir="ltr"
                          />
                        </div>

                        <button
                          type="submit"
                          className="w-full py-2 bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-bold rounded-xl cursor-pointer shadow-md transition-all flex items-center justify-center gap-2"
                        >
                          ذخیره در لیست آنلاین
                        </button>
                      </form>
                    )}

                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 4. TRACKS LIST */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
              {filteredTracks.length === 0 ? (
                <div className="text-center py-12 px-4 rounded-xl border border-dashed border-[#232733] bg-[#0d1017]/50 flex flex-col items-center justify-center gap-3">
                  <div className="p-3 rounded-full bg-[#161b24] text-[#8b949e] border border-[#21262d]">
                    {activeTab === 'offline' ? <HardDrive className="w-6 h-6 text-[#8957e5]" /> : <Wifi className="w-6 h-6 text-[#58a6ff]" />}
                  </div>
                  <div className="text-center">
                    <h4 className="text-xs font-bold text-[#f0f3f6]">
                      {activeTab === 'offline' ? 'آرشیو موزیک آفلاین خالی است' : 'هنوز موزیک آنلاینی افزوده نشده است'}
                    </h4>
                    <p className="text-[11px] text-[#8b949e] mt-1 max-w-sm">
                      {activeTab === 'offline' 
                        ? 'می‌توانید با دکمه زیر پوشه موزیک سیستم را اسکن کرده یا فایل صوتی موردنظرتان را بارگذاری کنید.' 
                        : 'برای افزودن لینک پخش آنلاین موسیقی، دکمه افزودن لینک را بزنید.'}
                    </p>
                  </div>
                  {activeTab === 'offline' ? (
                    <button
                      type="button"
                      onClick={handleOpenFolderPicker}
                      className="px-3.5 py-1.5 bg-[#8957e5] hover:bg-[#a371f7] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <Folder className="w-4 h-4" />
                      اسکن پوشه موزیک سیستم
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowAddForm(true)}
                      className="px-3.5 py-1.5 bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <Plus className="w-4 h-4" />
                      افزودن لینک آنلاین
                    </button>
                  )}
                </div>
              ) : (
                filteredTracks.map((track) => {
                  const isActive = currentTrack?.id === track.id;
                  return (
                    <div
                      key={track.id}
                      className={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                        isActive 
                          ? 'bg-[#1f2637] border-[#388bfd] font-semibold shadow-md ring-1 ring-[#388bfd]/30' 
                          : 'bg-[#161b24] border-[#21262d] hover:bg-[#1c222e] hover:border-[#30363d]'
                      }`}
                      onClick={() => onSelectTrack(track)}
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <img 
                          src={track.coverUrl} 
                          alt={track.title} 
                          className="w-10 h-10 rounded-lg object-cover border border-[#30363d] shrink-0"
                        />
                        <div className="text-right overflow-hidden">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-xs block truncate ${isActive ? 'text-[#58a6ff] font-bold' : 'text-[#f0f3f6]'}`}>
                              {track.title}
                            </span>
                            <span className={`px-1.5 py-0.2 rounded-md text-[9px] font-mono font-extrabold border shrink-0 ${
                              track.isOffline 
                                ? 'bg-[#8957e5]/20 text-[#a371f7] border-[#8957e5]/30' 
                                : 'bg-[#1f6feb]/20 text-[#58a6ff] border-[#1f6feb]/30'
                            }`}>
                              {track.isOffline ? 'آفلاین' : 'آنلاین'}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#8b949e] block mt-0.5 truncate">{track.artist}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {isActive && isPlaying && (
                          <div className="flex items-center gap-0.5 h-3 px-1">
                            <span className="w-0.5 h-3 bg-[#58a6ff] rounded-full animate-pulse" />
                            <span className="w-0.5 h-2 bg-[#58a6ff] rounded-full animate-pulse delay-75" />
                            <span className="w-0.5 h-3 bg-[#58a6ff] rounded-full animate-pulse delay-150" />
                          </div>
                        )}

                        {confirmDeleteTrackId === track.id ? (
                          <button
                            onClick={() => {
                              handleDeleteWithStorage(track.id);
                              setConfirmDeleteTrackId(null);
                            }}
                            className="px-2 py-1 text-[10px] font-bold text-white bg-[#da3633] hover:bg-[#f85149] rounded-lg active:scale-95 transition-all cursor-pointer flex items-center gap-1 animate-pulse"
                            title="تایید حذف"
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
                            className="p-1.5 text-[#8b949e] hover:text-[#f85149] hover:bg-[#da3633]/15 rounded-lg active:scale-95 transition-all cursor-pointer"
                            title="حذف از لیست"
                          >
                            <Trash2 className="w-4 h-4" />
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