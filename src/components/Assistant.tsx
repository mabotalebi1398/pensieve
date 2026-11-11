/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Sparkles, Send, X, User, Mic, MicOff, Volume2, VolumeX,
  Radio, PlusCircle, CheckCircle, BellRing, Calendar, FileText, Activity
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AppState } from '../types';
import { getTodayStr, convertToPersianDate } from '../utils';
import { getGeminiApiKey, apiFetch } from '../lib/secureKey';

interface AssistantProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  onAddEvent?: (title: string, date: string, startTime: string, category: any, color?: string, recurring?: any) => void;
  onAddNote?: (title: string, content: string, category?: string) => void;
  onAddHabit?: (name: string, description: string, category: string, color: string, startTime?: string) => void;
  onTriggerNotification?: (title: string, body: string) => void;
}

export default function Assistant({
  isOpen,
  onClose,
  state,
  onAddEvent,
  onAddNote,
  onAddHabit,
  onTriggerNotification
}: AssistantProps) {
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string; actionApplied?: string }[]>([
    { 
      role: 'assistant', 
      content: `سلام! من دستیار هوشمند و کورتکس ذهن دوم تو (Pensiv) هستم. 🧘✨

من با قابلیت‌های جدید ویس، خوانش صوتی و مدیریت کامل تسک‌ها، نوت‌ها و عادات در خدمتتم!

چه کمکی از دست من برمی‌آد؟
🎙️ **ارسال ویس و لایو ویس**: دکمه میکروفون رو بزن و حرف بزن!
📢 **خواندن صوتی پاسخ‌ها**: روی دکمه بلندگو بزن تا متن رو با صدای رسا برات بخونم.
✍️ **مدیریت کامل تسک و نوت**: بگو «تسک جلسه ساعت ۱۷ اضافه کن» یا «نوت خرید لوازم تحریر بنویس».
🔔 **یادآوری و خواندن تسک‌ها**: بگو «برنامه‌های امروز من رو بخون».` 
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [liveTranscript, setLiveTranscript] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  // Auto scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping, liveTranscript]);

  // Clean up speech synthesis on unmount
  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Text-To-Speech (خواندن صوتی متن)
  const handleSpeakText = (text: string, index: number) => {
    if (!('speechSynthesis' in window)) {
      alert('اپلیکیشن در این محیط از قابلیت خوانش صوتی پشتیبانی نمی‌کند.');
      return;
    }

    if (speakingIndex === index) {
      window.speechSynthesis.cancel();
      setSpeakingIndex(null);
      return;
    }

    window.speechSynthesis.cancel();
    setSpeakingIndex(index);

    // Clean markdown stars/emojis for smoother speech
    const cleanText = text
      .replace(/[*_#`~]/g, '')
      .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '');

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'fa-IR';
    utterance.rate = 0.95;
    utterance.pitch = 1.0;

    utterance.onend = () => {
      setSpeakingIndex(null);
    };

    utterance.onerror = () => {
      setSpeakingIndex(null);
    };

    window.speechSynthesis.speak(utterance);
  };

  // Live Voice / Speech Recognition setup (ارسال ویس و لایو ویس)
  const handleToggleVoiceRecording = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert('اپلیکیشن در این محیط از سیستم تشخیص گفتار زنده پشتیبانی نمی‌کند.');
      return;
    }

    if (isRecording) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'fa-IR';
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onstart = () => {
        setIsRecording(true);
        setLiveTranscript('در حال شنیدن صدای شما...');
      };

      recognition.onresult = (event: any) => {
        let currentText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          currentText += event.results[i][0].transcript;
        }
        setLiveTranscript(currentText);
        setInputValue(currentText);
      };

      recognition.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        setIsRecording(false);
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error(err);
      setIsRecording(false);
    }
  };

  // Action parsing: Create task, note, habit, or read schedule directly
  const processLocalActions = (userText: string): { actionMessage?: string; handled?: boolean } => {
    const todayStr = getTodayStr();

    // 1. Read tasks command ("برنامه‌های امروز رو بخون" / "تسک‌ها رو بخون")
    if (userText.includes('بخون') || userText.includes('برنامه های امروز') || userText.includes('تسک های امروز')) {
      const todayEvents = state.events.filter(e => e.date === todayStr);
      if (todayEvents.length === 0) {
        return {
          actionMessage: `امروز (${convertToPersianDate(todayStr)}) هیچ برنامه‌ای ثبت نشده است. روزت رو با آرامش بگذرون! 🌱`,
          handled: true
        };
      }
      const eventListStr = todayEvents
        .map((e, idx) => `${idx + 1}. تسک «${e.title}» ساعت ${e.startTime} (${e.completed ? 'انجام شده ✓' : 'در انتظار انجام'})`)
        .join('\n');

      return {
        actionMessage: `📋 لیست برنامه‌های امروز شما (${convertToPersianDate(todayStr)}):\n\n${eventListStr}\n\nامیدوارم روز فوق‌العاده‌ای داشته باشی! ✨`,
        handled: true
      };
    }

    // 2. Add Task command ("تسک" or "برنامه")
    if ((userText.includes('تسک') || userText.includes('برنامه')) && (userText.includes('اضافه') || userText.includes('ایجاد') || userText.includes('ثبت'))) {
      const titleMatch = userText.replace(/تسک|برنامه|اضافه|ایجاد|ثبت|کن|برای|امروز|فردا/g, '').trim();
      const taskTitle = titleMatch.length > 2 ? titleMatch : 'برنامه ثبت‌شده با هوش مصنوعی';
      
      // Extract time if present
      const timeMatch = userText.match(/ساعت\s*(\d{1,2})(?::(\d{2}))?/);
      let startTime = '10:00';
      if (timeMatch) {
        const hour = timeMatch[1].padStart(2, '0');
        const min = timeMatch[2] ? timeMatch[2].padStart(2, '0') : '00';
        startTime = `${hour}:${min}`;
      }

      if (onAddEvent) {
        onAddEvent(taskTitle, todayStr, startTime, 'work', '#6366f1', 'none');
        if (onTriggerNotification) {
          onTriggerNotification('تسک جدید ایجاد شد', `تسک «${taskTitle}» برای ساعت ${startTime} ثبت گردید.`);
        }
        return {
          actionMessage: `✅ تسک «${taskTitle}» با موفقیت برای امروز ساعت ${startTime} در بخش پلنر زمانی اضافه شد!`,
          handled: true
        };
      }
    }

    // 3. Add Note command ("نوت" or "یادداشت")
    if ((userText.includes('نوت') || userText.includes('یادداشت')) && (userText.includes('اضافه') || userText.includes('ایجاد') || userText.includes('نویس') || userText.includes('ثبت'))) {
      const cleanContent = userText.replace(/نوت|یادداشت|اضافه|ایجاد|ثبت|بنویس|کن|یک|به نام/g, '').trim();
      const noteTitle = cleanContent.length > 2 ? cleanContent.slice(0, 30) : 'یادداشت هوشمند';

      if (onAddNote) {
        onAddNote(noteTitle, cleanContent, 'ایده‌ها');
        return {
          actionMessage: `📝 یادداشت «${noteTitle}» با موفقیت در بخش یادداشت‌های ذهن دوم شما ثبت شد!`,
          handled: true
        };
      }
    }

    // 4. Add Habit command ("عادت")
    if (userText.includes('عادت') && (userText.includes('اضافه') || userText.includes('ایجاد') || userText.includes('ثبت'))) {
      const habitName = userText.replace(/عادت|اضافه|ایجاد|ثبت|کن|جدید/g, '').trim() || 'عادت جدید آگاهانه';

      if (onAddHabit) {
        onAddHabit(habitName, 'ایجاد شده توسط کورتکس هوش مصنوعی', 'شخصی', '#10b981', '08:00');
        return {
          actionMessage: `🌱 عادت جدید «${habitName}» با موفقیت در بخش ردیاب عادت‌ها اضافه شد!`,
          handled: true
        };
      }
    }

    return { handled: false };
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputValue.trim() || isTyping) return;

    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
    }

    const userMessage = inputValue.trim();
    setInputValue('');
    setLiveTranscript('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsTyping(true);

    // First check local intelligent action triggers
    const localResult = processLocalActions(userMessage);
    if (localResult.handled && localResult.actionMessage) {
      setMessages(prev => [...prev, { role: 'assistant', content: localResult.actionMessage! }]);
      setIsTyping(false);
      return;
    }

    try {
      const todayStr = getTodayStr();
      const stateSummary = `
نام کاربر: ${state.settings.userName}
کل عادات تعریف شده: ${state.habits.length}
عادات کامل شده امروز: ${state.habits.filter(h => h.history[todayStr]).length}
تعداد تسک‌های برنامه‌ریزی شده امروز: ${state.events.filter(e => e.date === todayStr).length}
تعداد تسک‌های انجام شده امروز: ${state.events.filter(e => e.date === todayStr && e.completed).length}
کل زمان پومودوروی تمرکز امروز: ${state.focusSessions.filter(s => s.date === todayStr && s.completed).reduce((acc, s) => acc + s.durationMinutes, 0)} دقیقه
تعداد کل یادداشت‌های ژورنال: ${state.journals.length}
تعداد کل نوت‌ها: ${state.notes?.length || 0}
آخرین یادداشت ثبت شده: ${state.journals.length > 0 ? state.journals[state.journals.length - 1].title : 'ثبت نشده'}
      `.trim();

      const geminiKey = await getGeminiApiKey();
      const response = await apiFetch('/api/ai/chat', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(geminiKey ? { 'x-gemini-api-key': geminiKey } : {})
        },
        body: JSON.stringify({
          messages: [...messages, { role: 'user', content: userMessage }],
          stateSummary
        })
      });

      const data = await response.json();
      if (data.reply) {
        setMessages(prev => [...prev, { role: 'assistant', content: data.reply }]);
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: 'متاسفم، در دریافت پاسخ با مشکل مواجه شدم.' }]);
      }
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, { role: 'assistant', content: 'خطا در ارتباط با سرور هوش مصنوعی.' }]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleQuickQuestion = (q: string) => {
    setInputValue(q);
    setTimeout(() => {
      handleSend();
    }, 50);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50">
          {/* Animated Overlay background */}
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 z-0 bg-black/45 backdrop-blur-sm" 
            onClick={onClose} 
          />

          {/* Sidebar chat drawer - explicitly pinned to left edge */}
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 24, stiffness: 220 }}
            className="absolute left-0 top-0 bottom-0 z-10 w-full max-w-md bg-white/75 dark:bg-slate-950/75 border-r border-white/10 flex flex-col justify-between shadow-2xl backdrop-blur-2xl"
          >
            {/* Header */}
            <div className="p-4 border-b border-white/10 flex justify-between items-center bg-white/20 dark:bg-black/20">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-indigo-600/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 rounded-lg">
                  <Sparkles className="w-4.5 h-4.5 animate-pulse" />
                </div>
                <div className="text-right">
                  <h3 className="font-bold text-sm text-stone-850 dark:text-white flex items-center gap-1.5">
                    کورتکس هوشمند Pensiv
                    <span className="text-[10px] font-mono px-2 py-0.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-full font-bold">
                      Voice & Actions
                    </span>
                  </h3>
                  <span className="text-4xs text-emerald-500 dark:text-emerald-400 font-bold block">● پاسخگوی صوتی و عملیاتی</span>
                </div>
              </div>
              
              <button 
                onClick={onClose}
                className="p-1.5 hover:bg-white/20 dark:hover:bg-white/5 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-300 transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Actions Bar */}
            <div className="px-3 py-2 bg-stone-100/50 dark:bg-black/20 border-b border-stone-200/40 dark:border-white/5 flex items-center gap-1.5 overflow-x-auto text-[11px] font-bold">
              <button
                onClick={() => handleQuickQuestion('برنامه‌های امروز من رو بخون')}
                className="px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>خواندن تسک‌ها</span>
              </button>
              <button
                onClick={() => handleQuickQuestion('تسک جدید به نام جلسه کاری اضافه کن')}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>افزودن تسک</span>
              </button>
              <button
                onClick={() => handleQuickQuestion('نوت ایده پروژه جدید بنویس')}
                className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>نوت جدید</span>
              </button>
            </div>

            {/* Messages body */}
            <div 
              ref={scrollRef}
              className="flex-1 overflow-y-auto p-4 space-y-4 bg-transparent"
              id="assistant-chat-messages"
            >
              {messages.map((m, idx) => {
                const isUser = m.role === 'user';
                const isSpeakingThis = speakingIndex === idx;

                return (
                  <div 
                    key={idx} 
                    className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    {/* Avatar */}
                    <div className={`p-1.5 rounded-full flex-shrink-0 ${isUser ? 'bg-white/40 dark:bg-white/10 text-stone-700 dark:text-stone-300 border border-white/10' : 'bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400 border border-indigo-500/10'}`}>
                      {isUser ? <User className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
                    </div>

                    {/* Balloon */}
                    <div className="relative group max-w-[82%]">
                      <div className={`p-3.5 rounded-2xl text-xs md:text-sm leading-relaxed text-right whitespace-pre-line border backdrop-blur-md ${
                        isUser 
                          ? 'bg-white/40 dark:bg-white/5 border-white/10 text-stone-850 dark:text-stone-100 rounded-tr-none' 
                          : 'bg-indigo-500/5 dark:bg-indigo-500/10 border-indigo-500/10 text-stone-800 dark:text-stone-200 rounded-tl-none shadow-sm'
                      }`}>
                        {m.content}
                      </div>

                      {/* Text to speech read button */}
                      {!isUser && (
                        <button
                          type="button"
                          onClick={() => handleSpeakText(m.content, idx)}
                          className={`mt-1 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 transition-all cursor-pointer ${
                            isSpeakingThis 
                              ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400 animate-pulse' 
                              : 'bg-stone-100/60 dark:bg-white/5 text-stone-500 dark:text-stone-400 hover:text-indigo-600'
                          }`}
                          title="خواندن صوتی این متن"
                        >
                          {isSpeakingThis ? (
                            <>
                              <VolumeX className="w-3 h-3" />
                              <span>توقف خوانش</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" />
                              <span>خوانش صوتی (Persian TTS)</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Typing indicator */}
              {isTyping && (
                <div className="flex items-start gap-2.5 flex-row">
                  <div className="p-1.5 rounded-full bg-indigo-600/10 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400 border border-indigo-500/10 flex-shrink-0">
                    <Sparkles className="w-3.5 h-3.5 animate-spin" />
                  </div>
                  <div className="p-3.5 bg-white/20 dark:bg-white/5 border border-white/10 rounded-2xl rounded-tl-none flex items-center gap-1 backdrop-blur-md">
                    <span className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" />
                    <span className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce delay-75" />
                    <span className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce delay-150" />
                  </div>
                </div>
              )}

              {/* Live transcript indicator when speaking */}
              {isRecording && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2 animate-pulse">
                  <Radio className="w-4 h-4 text-rose-500 shrink-0" />
                  <span>{liveTranscript || 'در حال ضبط و پردازش ویس زنده...'}</span>
                </div>
              )}
            </div>

            {/* Input form with voice button */}
            <form 
              onSubmit={handleSend} 
              className="p-3 border-t border-white/10 flex gap-2 bg-white/20 dark:bg-black/20 backdrop-blur-md items-center"
            >
              {/* Mic / Live Voice Button */}
              <button
                type="button"
                onClick={handleToggleVoiceRecording}
                className={`p-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0 ${
                  isRecording 
                    ? 'bg-rose-600 text-white animate-bounce shadow-lg ring-2 ring-rose-500/40' 
                    : 'bg-stone-100 dark:bg-white/10 text-stone-600 dark:text-stone-300 hover:bg-indigo-500/15 hover:text-indigo-600'
                }`}
                title={isRecording ? 'توقف ویس' : 'ارسال ویس / لایو ویس'}
              >
                {isRecording ? <MicOff className="w-4.5 h-4.5" /> : <Mic className="w-4.5 h-4.5" />}
              </button>

              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="حرف بزنید یا بنویسید (مثلا: تسک جلسه ساعت ۱۸ اضافه کن)..."
                className="flex-1 px-4 py-2.5 bg-white/30 dark:bg-black/30 border border-white/10 rounded-xl text-xs md:text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right backdrop-blur-md"
              />

              <button
                type="submit"
                disabled={isTyping || !inputValue.trim()}
                className="p-2.5 bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white rounded-xl transition-all disabled:opacity-40 active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
              >
                <Send className="w-4.5 h-4.5 transform rotate-180" />
              </button>
            </form>

          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
