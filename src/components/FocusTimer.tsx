/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, Pause, RotateCcw, Volume2, Flame, Award, Clock, Sparkles,
  VolumeX, TreePine, CloudRain, Waves, Coffee, Brain, Headphones
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { FocusSession, Track } from '../types';
import { getTodayStr } from '../utils';

interface FocusTimerProps {
  focusSessions: FocusSession[];
  onAddFocusSession: (duration: number, mode: 'work' | 'short_break' | 'long_break') => void;
  tracks?: Track[];
}

// Preset ambient sounds with open-source MP3 URLs
const AMBIENT_SOUNDS = [
  { id: 'rain', label: 'باران شدید', icon: CloudRain, url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3' },
  { id: 'nature', label: 'طبیعت و جنگل', icon: TreePine, url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3' },
  { id: 'waves', label: 'امواج اقیانوس', icon: Waves, url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3' },
];

export default function FocusTimer({
  focusSessions,
  onAddFocusSession,
  tracks = []
}: FocusTimerProps) {
  const [mode, setMode] = useState<'work' | 'short_break' | 'long_break'>('work');
  const [timeLeft, setTimeLeft] = useState(25 * 60); // 25 minutes default
  const [isRunning, setIsRunning] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(25);
  
  // Audio Mixer State
  const [activeAmbients, setActiveAmbients] = useState<{ [id: string]: boolean }>({});
  const audioRefs = useRef<{ [id: string]: HTMLAudioElement }>({});

  const totalDuration = mode === 'work' ? customMinutes * 60 : mode === 'short_break' ? 5 * 60 : 15 * 60;
  const progress = totalDuration > 0 ? ((totalDuration - timeLeft) / totalDuration) * 100 : 0;

  const startPlayingSelectedOrFirst = () => {
    // Find if any sound is active
    const activeId = Object.keys(activeAmbients).find(key => activeAmbients[key] === true);
    if (activeId) {
      const audio = audioRefs.current[activeId];
      if (audio) {
        audio.play().catch(e => console.log('Playback error:', e));
      }
    } else {
      const availableTracks = tracks.length > 0 ? tracks : AMBIENT_SOUNDS;
      if (availableTracks.length > 0) {
        const firstTrack = availableTracks[0];
        toggleAmbientSound(firstTrack.id, firstTrack.url);
      }
    }
  };

  const pauseAllAmbientSounds = () => {
    Object.keys(audioRefs.current).forEach(key => {
      const audio = audioRefs.current[key];
      if (audio) {
        audio.pause();
      }
    });
  };

  // Handle countdown
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isRunning && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && isRunning) {
      setIsRunning(false);
      pauseAllAmbientSounds();
      // Timer finished!
      onAddFocusSession(Math.round(totalDuration / 60), mode);
      alert(mode === 'work' ? 'تبریک! پومودورو با موفقیت انجام شد. وقت یک استراحت کوتاه است.' : 'زمان استراحت پایان یافت؛ آماده تمرکز بعدی هستید؟');
      resetTimer(true);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRunning, timeLeft]);

  // Set default durations based on mode
  useEffect(() => {
    resetTimer(false);
  }, [mode, customMinutes]);

  const toggleTimer = () => {
    const nextRunning = !isRunning;
    setIsRunning(nextRunning);
    if (nextRunning) {
      startPlayingSelectedOrFirst();
    } else {
      pauseAllAmbientSounds();
    }
  };

  const resetTimer = (stopAudio = false) => {
    setIsRunning(false);
    if (stopAudio) {
      pauseAllAmbientSounds();
    }
    if (mode === 'work') {
      setTimeLeft(customMinutes * 60);
    } else if (mode === 'short_break') {
      setTimeLeft(5 * 60);
    } else {
      setTimeLeft(15 * 60);
    }
  };

  // Sound mixer helpers
  const toggleAmbientSound = (soundId: string, url: string) => {
    const isActive = !!activeAmbients[soundId];
    
    // Stop all other ambient sounds first if we are playing this one
    if (!isActive) {
      Object.keys(audioRefs.current).forEach(key => {
        if (key !== soundId) {
          const audio = audioRefs.current[key];
          if (audio) {
            audio.pause();
          }
        }
      });
    }

    if (!audioRefs.current[soundId]) {
      const audio = new Audio(url);
      audio.loop = true;
      audio.addEventListener('ended', () => {
        audio.currentTime = 0;
        audio.play().catch(e => console.log('Loop playback error:', e));
      });
      audioRefs.current[soundId] = audio;
    }

    const audio = audioRefs.current[soundId];

    if (isActive) {
      audio.pause();
    } else {
      audio.play().catch(e => console.log('Interactive element action needed to play audio first'));
    }

    setActiveAmbients(prev => {
      if (isActive) {
        return {
          ...prev,
          [soundId]: false
        };
      } else {
        // Reset all others to false, only set current to true
        const next: { [id: string]: boolean } = {};
        Object.keys(audioRefs.current).forEach(key => {
          next[key] = false;
        });
        next[soundId] = true;
        return next;
      }
    });
  };

  // Clean up audios on unmount
  useEffect(() => {
    return () => {
      Object.keys(audioRefs.current).forEach(key => {
        const audio = audioRefs.current[key];
        if (audio) {
          audio.pause();
        }
      });
    };
  }, []);

  // Format time (MM:SS)
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const todayStr = getTodayStr();
  const sessionsToday = focusSessions.filter(s => s.date === todayStr && s.completed);
  const totalFocusMinutesToday = sessionsToday.reduce((acc, s) => acc + s.durationMinutes, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-12" id="focus-timer-tab-view">
      
      {/* Left Columns (LG: 7) - The Radial Focus Timer */}
      <div className="lg:col-span-7 glass-card p-6 rounded-2xl flex flex-col items-center justify-between min-h-[460px]">
        
        {/* Modes row */}
        <div className="flex gap-2 bg-stone-100/50 dark:bg-black/20 p-1 rounded-xl border border-stone-200/40 dark:border-white/5 w-full max-w-sm">
          <button
            onClick={() => { setMode('work'); }}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${mode === 'work' ? 'bg-white dark:bg-white/10 shadow-sm text-stone-900 dark:text-white' : 'text-stone-550 dark:text-stone-400'}`}
          >
            <Brain className="w-3.5 h-3.5" />
            تمرکز عمیق
          </button>
          <button
            onClick={() => { setMode('short_break'); }}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${mode === 'short_break' ? 'bg-white dark:bg-white/10 shadow-sm text-stone-900 dark:text-white' : 'text-stone-550 dark:text-stone-400'}`}
          >
            <Coffee className="w-3.5 h-3.5" />
            استراحت کوتاه
          </button>
          <button
            onClick={() => { setMode('long_break'); }}
            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${mode === 'long_break' ? 'bg-white dark:bg-white/10 shadow-sm text-stone-900 dark:text-white' : 'text-stone-550 dark:text-stone-400'}`}
          >
            <Headphones className="w-3.5 h-3.5" />
            استراحت طولانی
          </button>
        </div>

        {/* Circular Clock Visual */}
        <div className="relative w-64 h-64 flex items-center justify-center my-6" id="focus-radial-wheel">
          {/* SVG Progress Circle */}
          <svg className="w-full h-full transform -rotate-90">
            <circle 
              cx="128" 
              cy="128" 
              r="110" 
              stroke="currentColor" 
              className="text-stone-200/50 dark:text-stone-800/40" 
              strokeWidth="6" 
              fill="transparent" 
            />
            <circle 
              cx="128" 
              cy="128" 
              r="110" 
              stroke="currentColor" 
              className="text-indigo-500 dark:text-indigo-400 transition-all duration-300" 
              strokeWidth="6" 
              fill="transparent" 
              strokeDasharray={2 * Math.PI * 110}
              strokeDashoffset={2 * Math.PI * 110 * (1 - progress / 100)}
            />
          </svg>

          {/* Time display inside circle */}
          <div className="absolute text-center">
            <span className="text-4xl font-mono font-bold tracking-wider text-stone-850 dark:text-white block">
              {formatTime(timeLeft)}
            </span>
            <span className="text-2xs text-stone-500 dark:text-stone-400 font-medium uppercase mt-1 block">
              {mode === 'work' ? 'تایم کار و تمرکز' : 'تایم تنفس و استراحت'}
            </span>
          </div>
        </div>

        {/* Controls Row */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => resetTimer(true)}
            className="h-12 w-12 flex items-center justify-center hover:bg-stone-200/50 dark:hover:bg-white/5 rounded-xl text-stone-500 dark:text-stone-400 active:scale-95 transition-all cursor-pointer border border-stone-200/30 dark:border-white/5 shrink-0"
            title="بازنشانی"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
          
          <button
            onClick={toggleTimer}
            className="h-12 px-6 glass-btn-primary font-bold text-sm rounded-xl cursor-pointer shadow-md flex items-center justify-center gap-2"
          >
            {isRunning ? (
              <>
                <Pause className="w-4 h-4 fill-current" />
                توقف پومودورو
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                آغاز پومودورو
              </>
            )}
          </button>

          {mode === 'work' && (
            <div className="h-12 px-3.5 flex items-center gap-1 bg-stone-100/50 dark:bg-black/20 rounded-xl border border-stone-200/40 dark:border-white/5">
              <input 
                type="number"
                min="1"
                max="90"
                value={customMinutes}
                onChange={(e) => setCustomMinutes(Math.max(1, Number(e.target.value)))}
                className="w-10 bg-transparent text-center text-xs font-bold text-stone-800 dark:text-stone-200 font-mono outline-none"
              />
              <span className="text-xs text-stone-500 dark:text-stone-400 font-semibold">دقیقه</span>
            </div>
          )}
        </div>

      </div>

      {/* Right Columns (LG: 5) - Ambient Audio Mixer and Focus Stats */}
      <div className="lg:col-span-5 flex flex-col justify-between gap-6">
        
        {/* Ambient Mixer panel */}
        <div className="glass-card p-5 rounded-2xl flex-1">

          <div className="space-y-2.5" id="ambient-sound-mixer-controls">
            {(tracks.length > 0 ? tracks : AMBIENT_SOUNDS).map((sound) => {
              const isActive = !!activeAmbients[sound.id];
              const isUserTrack = 'artist' in sound;
              return (
                <div 
                  key={sound.id}
                  className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                    isActive 
                      ? 'bg-stone-950 dark:bg-white/10 border-stone-950 dark:border-white/10 text-white' 
                      : 'bg-white/40 dark:bg-slate-900/40 border-stone-200/50 dark:border-white/10 text-stone-700 dark:text-stone-300 hover:border-indigo-400/40 dark:hover:border-indigo-500/30'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`p-2 rounded-lg shrink-0 ${isActive ? 'bg-white/10' : 'bg-stone-200/50 dark:bg-white/5 border border-stone-200/20 dark:border-white/5'}`}>
                      <Headphones className="w-4.5 h-4.5 text-indigo-500 dark:text-indigo-400" />
                    </div>
                    <div className="text-right min-w-0">
                      <span className="text-xs font-semibold block truncate">{isUserTrack ? sound.title : (sound as any).label}</span>
                      {isUserTrack && (
                        <span className="text-3xs text-stone-500 dark:text-stone-400 block truncate">{(sound as any).artist}</span>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => toggleAmbientSound(sound.id, sound.url)}
                    className={`p-2 rounded-full transition-all active:scale-95 cursor-pointer flex items-center justify-center border shadow-sm shrink-0 ${
                      isActive 
                        ? 'bg-white text-stone-950 border-white hover:bg-stone-100' 
                        : 'bg-white/40 dark:bg-white/5 border-stone-200/30 dark:border-white/5 text-stone-600 dark:text-stone-400 hover:bg-white/50 dark:hover:bg-white/10'
                    }`}
                    title={isActive ? 'توقف پخش' : 'پخش صدا'}
                  >
                    {isActive ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Focus stats history panel */}
        <div className="glass-card p-5 rounded-2xl">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-bold text-stone-850 dark:text-white text-sm flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-indigo-500" />
              تاریخچه تمرکزهای امروز
            </h3>
            <span className="text-2xs text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 dark:bg-indigo-500/20 px-2 py-0.5 rounded-full font-mono font-bold">{sessionsToday.length} جلسه</span>
          </div>

          <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1">
            {sessionsToday.length === 0 ? (
              <div className="text-center py-6 text-stone-400 dark:text-stone-500 text-xs">
                هنوز جلسه تمرکزی در تاریخ امروز ثبت نشده است.
              </div>
            ) : (
              sessionsToday.map((session) => (
                <div key={session.id} className="flex justify-between items-center p-2.5 bg-white/30 dark:bg-white/5 rounded-xl border border-stone-200/40 dark:border-white/5 text-xs text-stone-700 dark:text-stone-350">
                  <span className="font-bold flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    {session.mode === 'work' ? 'تمرکز عمیق کاری' : 'استراحت و تنفس'}
                  </span>
                  <span className="font-mono text-stone-500 dark:text-stone-400">{session.durationMinutes} دقیقه</span>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

    </div>
  );
}
