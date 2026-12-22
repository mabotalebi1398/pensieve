/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Plus, Search, Calendar, Heart, Trash2, BookOpen, Clock, 
  Smile, Filter, ChevronLeft, ChevronRight, Hash, ArrowUpDown 
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Journal } from '../types';
import { getTodayStr, convertToPersianDate } from '../utils';

interface JournalProps {
  journals: Journal[];
  onAddJournal: (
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
  onDeleteJournal: (journalId: string) => void;
}

export default function JournalComponent({
  journals,
  onAddJournal,
  onDeleteJournal
}: JournalProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState<'happy' | 'calm' | 'productive' | 'tired' | 'stressed' | 'sad'>('calm');
  const [tagsString, setTagsString] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMood, setFilterMood] = useState<string>('all');
  const [sortField, setSortField] = useState<'date' | 'title' | 'mood' | 'contentLength'>('date');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [activeJournal, setActiveJournal] = useState<Journal | null>(null);
  const [confirmDeleteJournalId, setConfirmDeleteJournalId] = useState<string | null>(null);

  // Structured fields states
  const [todayLearned, setTodayLearned] = useState('');
  const [negatives, setNegatives] = useState<string[]>(['']);
  const [positives, setPositives] = useState<string[]>(['']);
  const [ideas, setIdeas] = useState<string[]>(['']);
  const [todayNote, setTodayNote] = useState('');
  const [gratitude, setGratitude] = useState<string[]>(['', '', '']);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const parsedTags = tagsString
      .split(',')
      .map(t => t.trim())
      .filter(t => t.length > 0);

    // Build formatted fallback content
    const formattedContent = [
      todayLearned.trim() ? `📚 امروز چی یاد گرفتم:\n${todayLearned.trim()}\n` : '',
      positives.filter(Boolean).length ? `✅ نکات مثبت:\n${positives.filter(Boolean).map(item => `• ${item}`).join('\n')}\n` : '',
      negatives.filter(Boolean).length ? `❌ نکات منفی:\n${negatives.filter(Boolean).map(item => `• ${item}`).join('\n')}\n` : '',
      ideas.filter(Boolean).length ? `💡 ایده‌ها:\n${ideas.filter(Boolean).map(item => `• ${item}`).join('\n')}\n` : '',
      todayNote.trim() ? `📝 نکته امروز:\n${todayNote.trim()}\n` : '',
      gratitude.filter(Boolean).length ? `🙏 شکرگزاری:\n${gratitude.filter(Boolean).map((item, idx) => `${idx + 1}. ${item}`).join('\n')}\n` : '',
      content.trim() ? `✍️ یادداشت آزاد:\n${content.trim()}` : ''
    ].filter(Boolean).join('\n');

    onAddJournal(
      title, 
      formattedContent || content || 'یادداشت ثبت شد', 
      mood, 
      parsedTags,
      todayLearned.trim() || undefined,
      negatives.filter(Boolean),
      positives.filter(Boolean),
      ideas.filter(Boolean),
      todayNote.trim() || undefined,
      gratitude.filter(Boolean)
    );

    setTitle('');
    setContent('');
    setTagsString('');
    setTodayLearned('');
    setNegatives(['']);
    setPositives(['']);
    setIdeas(['']);
    setTodayNote('');
    setGratitude(['', '', '']);
    setMood('calm');
    setShowAddForm(false);
  };

  const getMoodEmoji = (m: string) => {
    switch (m) {
      case 'happy': return '😊';
      case 'calm': return '🧘';
      case 'productive': return '⚡';
      case 'tired': return '🥱';
      case 'stressed': return '😰';
      case 'sad': return '😢';
      default: return '🧘';
    }
  };

  const getMoodLabel = (m: string) => {
    switch (m) {
      case 'happy': return 'خوشحال';
      case 'calm': return 'آرام و آسوده';
      case 'productive': return 'پرانرژی و پربازده';
      case 'tired': return 'خسته و بی‌انرژی';
      case 'stressed': return 'مضطرب و نگران';
      case 'sad': return 'غمگین و دلگیر';
      default: return 'خنثی';
    }
  };

  const getMoodColor = (m: string) => {
    switch (m) {
      case 'happy': return 'text-amber-500 bg-amber-50 dark:bg-amber-950/20';
      case 'calm': return 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/20';
      case 'productive': return 'text-indigo-500 bg-indigo-50 dark:bg-indigo-950/20';
      case 'tired': return 'text-stone-500 bg-stone-50 dark:bg-stone-950/20';
      case 'stressed': return 'text-rose-500 bg-rose-50 dark:bg-rose-950/20';
      case 'sad': return 'text-sky-500 bg-sky-50 dark:bg-sky-950/20';
      default: return 'text-stone-500 bg-stone-50';
    }
  };

  // Filter journals
  const filteredJournals = journals.filter(j => {
    const matchesSearch = j.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          j.content.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          j.tags.some(t => t.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesMood = filterMood === 'all' || j.mood === filterMood;
    return matchesSearch && matchesMood;
  });

  // Sort journals based on selected field and direction
  const sortedJournals = [...filteredJournals].sort((a, b) => {
    let cmp = 0;
    if (sortField === 'date') {
      const timeA = new Date(a.date || a.createdAt).getTime();
      const timeB = new Date(b.date || b.createdAt).getTime();
      cmp = timeB - timeA;
    } else if (sortField === 'title') {
      cmp = a.title.localeCompare(b.title, 'fa');
    } else if (sortField === 'mood') {
      cmp = a.mood.localeCompare(b.mood);
    } else if (sortField === 'contentLength') {
      cmp = (b.content?.length || 0) - (a.content?.length || 0);
    }
    return sortOrder === 'asc' ? -cmp : cmp;
  });

  return (
    <div className="space-y-6 pb-12" id="journal-tab-container">
      {/* Journal Heading */}
      <div className="flex justify-between items-center glass-card p-4 rounded-xl">
        <div>
          <h2 className="text-base font-bold text-stone-850 dark:text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-500" />
            ژورنال‌نویسی و بازخورد روزانه
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">افکار، احساسات و رویدادهای روزانه خود را برای آرامش ذهن مکتوب کنید</p>
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="px-4 py-2 glass-btn rounded-lg text-xs font-semibold cursor-pointer transition-all active:scale-95 flex items-center gap-1.5"
        >
          {showAddForm ? 'انصراف' : 'ثبت ژورنال جدید'}
        </button>
      </div>

      {/* CREATE NEW JOURNAL FORM */}
      <AnimatePresence>
        {showAddForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <form onSubmit={handleSubmit} className="glass-card p-5 rounded-xl space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">عنوان ژورنال</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثلا: خلاصه یک روز آرام و پربرکت"
                    className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-500 dark:text-stone-400">تگ‌ها (با کاما جدا کنید)</label>
                  <input
                    type="text"
                    value={tagsString}
                    onChange={(e) => setTagsString(e.target.value)}
                    placeholder="مثلا: ذن, برنامه, چالش"
                    className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
                  />
                </div>
              </div>

              {/* Mood Selectors */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-stone-500 dark:text-stone-400 block">احساس و مود فعلی شما (Mood)</label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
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
                      onClick={() => setMood(m.key as any)}
                      className={`p-2 rounded-xl border text-center transition-all flex flex-col items-center gap-1 cursor-pointer ${
                        mood === m.key 
                          ? 'bg-stone-900 dark:bg-white/15 border-stone-900 dark:border-white/15 text-white font-semibold shadow-sm' 
                          : 'bg-stone-100/50 dark:bg-black/20 border-stone-200/40 dark:border-white/5 text-stone-600 dark:text-stone-400 hover:bg-stone-200/50'
                      }`}
                    >
                      <span className="text-xl">{m.icon}</span>
                      <span className="text-2xs">{m.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-stone-200/20 dark:border-white/5 pt-4">
                {/* Column 1 */}
                <div className="space-y-4">
                  {/* امروز چی یاد گرفتم */}
                  <div>
                    <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1.5">۱. امروز چی یاد گرفتم؟</label>
                    <textarea
                      value={todayLearned}
                      onChange={(e) => setTodayLearned(e.target.value)}
                      placeholder="نکته علمی، درس زندگی یا مهارت جدید..."
                      rows={2}
                      className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
                    />
                  </div>

                  {/* نکات مثبت */}
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400">۳. نکات مثبت امروز</label>
                      <button
                        type="button"
                        onClick={() => setPositives([...positives, ''])}
                        className="text-indigo-500 hover:text-indigo-600 dark:text-indigo-400 text-3xs font-bold flex items-center gap-1 cursor-pointer bg-indigo-500/10 px-1.5 py-0.5 rounded"
                      >
                        + افزودن
                      </button>
                    </div>
                    <div className="space-y-2">
                      {positives.map((item, idx) => (
                        <input
                          key={idx}
                          type="text"
                          value={item}
                          onChange={(e) => {
                            const next = [...positives];
                            next[idx] = e.target.value;
                            setPositives(next);
                          }}
                          placeholder={`مورد مثبت ${idx + 1}`}
                          className="w-full p-2 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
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
                        onClick={() => setNegatives([...negatives, ''])}
                        className="text-indigo-500 hover:text-indigo-600 dark:text-indigo-400 text-3xs font-bold flex items-center gap-1 cursor-pointer bg-indigo-500/10 px-1.5 py-0.5 rounded"
                      >
                        + افزودن
                      </button>
                    </div>
                    <div className="space-y-2">
                      {negatives.map((item, idx) => (
                        <input
                          key={idx}
                          type="text"
                          value={item}
                          onChange={(e) => {
                            const next = [...negatives];
                            next[idx] = e.target.value;
                            setNegatives(next);
                          }}
                          placeholder={`مورد منفی ${idx + 1}`}
                          className="w-full p-2 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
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
                      value={todayNote}
                      onChange={(e) => setTodayNote(e.target.value)}
                      placeholder="یک جمله الهام‌بخش یا یادآوری برای خودتان..."
                      className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
                    />
                  </div>

                  {/* ایده‌ها */}
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400">۴. ایده‌ها</label>
                      <button
                        type="button"
                        onClick={() => setIdeas([...ideas, ''])}
                        className="text-indigo-500 hover:text-indigo-600 dark:text-indigo-400 text-3xs font-bold flex items-center gap-1 cursor-pointer bg-indigo-500/10 px-1.5 py-0.5 rounded"
                      >
                        + افزودن
                      </button>
                    </div>
                    <div className="space-y-2">
                      {ideas.map((item, idx) => (
                        <input
                          key={idx}
                          type="text"
                          value={item}
                          onChange={(e) => {
                            const next = [...ideas];
                            next[idx] = e.target.value;
                            setIdeas(next);
                          }}
                          placeholder={`ایده ${idx + 1}`}
                          className="w-full p-2 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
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
                          value={gratitude[idx]}
                          onChange={(e) => {
                            const next = [...gratitude];
                            next[idx] = e.target.value;
                            setGratitude(next);
                          }}
                          placeholder={`شکرگزاری ${idx + 1}`}
                          className="w-full p-2 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right"
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-stone-200/20 dark:border-white/5 pt-4">
                <label className="block text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1.5">یادداشت آزاد روزانه (اختیاری)</label>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={2}
                  placeholder="هر چیز دیگری که دوست داری بنویس..."
                  className="w-full p-2.5 bg-stone-100/50 dark:bg-black/20 border border-stone-200/50 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:border-indigo-400 text-stone-800 dark:text-stone-100 text-right leading-relaxed"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 glass-btn-primary text-sm font-semibold rounded-xl cursor-pointer shadow-md transition-all"
              >
                ذخیره یادداشت ژورنال
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SEARCH, FILTERS AND SORTING */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3" id="journal-search-filters">
        <div className="sm:col-span-5 relative">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="جستجو در عنوان، محتوا یا تگ‌های ژورنال..."
            className="w-full pl-10 pr-4 py-2.5 bg-white/40 dark:bg-slate-900/40 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs md:text-sm focus:outline-none text-stone-800 dark:text-stone-100 text-right backdrop-blur-md"
          />
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3.5" />
        </div>

        <div className="sm:col-span-3">
          <select
            value={filterMood}
            onChange={(e) => setFilterMood(e.target.value)}
            className="w-full p-2.5 bg-white/40 dark:bg-slate-900/40 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs focus:outline-none text-stone-600 dark:text-stone-300 backdrop-blur-md cursor-pointer"
          >
            <option value="all" className="bg-stone-100 dark:bg-stone-900">حالت روحی (همه)</option>
            <option value="happy" className="bg-stone-100 dark:bg-stone-900">😊 خوشحال</option>
            <option value="calm" className="bg-stone-100 dark:bg-stone-900">🧘 آرام</option>
            <option value="productive" className="bg-stone-100 dark:bg-stone-900">⚡ پرانرژی</option>
            <option value="tired" className="bg-stone-100 dark:bg-stone-900">🥱 خسته</option>
            <option value="stressed" className="bg-stone-100 dark:bg-stone-900">😰 مضطرب</option>
            <option value="sad" className="bg-stone-100 dark:bg-stone-900">😢 غمگین</option>
          </select>
        </div>

        <div className="sm:col-span-3">
          <select
            value={sortField}
            onChange={(e) => setSortField(e.target.value as any)}
            className="w-full p-2.5 bg-white/40 dark:bg-slate-900/40 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs focus:outline-none text-stone-700 dark:text-stone-200 backdrop-blur-md cursor-pointer font-bold"
          >
            <option value="date" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: بر اساس تاریخ</option>
            <option value="title" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: بر اساس عنوان (الفبا)</option>
            <option value="mood" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: بر اساس احساس</option>
            <option value="contentLength" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: بر اساس حجم یادداشت</option>
          </select>
        </div>

        <div className="sm:col-span-1 flex items-center justify-end">
          <button
            type="button"
            onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
            className="w-full p-2.5 bg-white/40 dark:bg-slate-900/40 border border-stone-200/50 dark:border-white/10 rounded-xl text-xs font-bold text-stone-700 dark:text-stone-300 hover:bg-stone-200/50 dark:hover:bg-white/10 flex items-center justify-center gap-1 cursor-pointer transition-all active:scale-95"
            title={sortOrder === 'desc' ? 'از آخر به اول (جدیدترین / نزولی)' : 'از اول به آخر (قدیمی‌ترین / صعودی)'}
          >
            <ArrowUpDown className="w-4 h-4 text-indigo-500" />
            <span className="text-[10px] hidden md:inline">
              {sortOrder === 'desc' ? 'از آخر به اول' : 'از اول به آخر'}
            </span>
          </button>
        </div>
      </div>

      {/* JOURNALS LIST */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="journals-list-grid">
        {sortedJournals.length === 0 ? (
          <div className="md:col-span-2 text-center py-20 glass-card rounded-2xl text-stone-450 dark:text-stone-400">
            یادداشتی یافت نشد. می‌توانید با کلیک بر روی دکمه ثبت ژورنال جدید اولین مورد را ثبت کنید.
          </div>
        ) : (
          sortedJournals.map((journal) => (
            <motion.div
              key={journal.id}
              onClick={() => setActiveJournal(journal)}
              className="glass-card p-5 rounded-2xl hover:border-indigo-400/40 dark:hover:border-indigo-550/30 transition-all shadow-sm cursor-pointer flex flex-col justify-between h-48 group"
              whileHover={{ y: -3 }}
            >
              <div>
                <div className="flex justify-between items-start gap-2 mb-2">
                  <h3 className="font-bold text-sm md:text-base text-stone-850 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1 text-right">
                    {journal.title}
                  </h3>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1 ${getMoodColor(journal.mood)}`}>
                    <span>{getMoodEmoji(journal.mood)}</span>
                    <span className="text-3xs hidden sm:inline">{getMoodLabel(journal.mood)}</span>
                  </span>
                </div>

                <p className="text-xs text-stone-550 dark:text-stone-355 line-clamp-3 leading-relaxed text-right">
                  {journal.content}
                </p>
              </div>

              <div className="flex justify-between items-center mt-3 pt-3 border-t border-stone-200/30 dark:border-white/5">
                <div className="flex items-center gap-1 text-2xs text-stone-500 dark:text-stone-400 font-semibold">
                  <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{convertToPersianDate(journal.date)}</span>
                </div>

                <div className="flex gap-1">
                  {journal.tags.slice(0, 3).map((tag, idx) => (
                    <span key={idx} className="px-1.5 py-0.5 bg-stone-100/50 dark:bg-white/5 border border-stone-200/10 dark:border-white/5 text-stone-500 dark:text-stone-400 text-3xs rounded-md">
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>

      {/* FULL JOURNAL MODAL DETAIL VIEW */}
      <AnimatePresence>
        {activeJournal && (
          <div className="fixed inset-0 bg-black/45 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="glass-card max-w-2xl w-full p-6 shadow-xl flex flex-col max-h-[85vh] border-white/10"
            >
              <div className="flex justify-between items-start gap-4 mb-4 pb-4 border-b border-stone-200/30 dark:border-white/10">
                <div className="text-right">
                  <h3 className="text-base md:text-lg font-bold text-stone-850 dark:text-white leading-tight">
                    {activeJournal.title}
                  </h3>
                  <div className="flex items-center gap-2 mt-2 text-xs text-stone-500 dark:text-stone-400 font-semibold">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                      {convertToPersianDate(activeJournal.date)}
                    </span>
                    <span>•</span>
                    <span className={`px-2 py-0.5 rounded-full text-3xs font-semibold flex items-center gap-1 ${getMoodColor(activeJournal.mood)}`}>
                      <span>{getMoodEmoji(activeJournal.mood)}</span>
                      <span>{getMoodLabel(activeJournal.mood)}</span>
                    </span>
                  </div>
                </div>

                <button 
                  onClick={() => setActiveJournal(null)} 
                  className="px-3 py-1.5 glass-btn rounded-lg text-xs cursor-pointer font-bold"
                >
                  بستن
                </button>
              </div>

              {/* Journal Content */}
              <div className="overflow-y-auto pr-1 flex-1 text-sm text-stone-750 dark:text-stone-300 leading-relaxed text-right space-y-4" id="journal-detail-body">
                {activeJournal.todayLearned || activeJournal.positives?.length || activeJournal.negatives?.length || activeJournal.ideas?.length || activeJournal.todayNote || activeJournal.gratitude?.length ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeJournal.todayLearned && (
                      <div className="bg-stone-50/50 dark:bg-black/25 p-3.5 rounded-xl border border-stone-200/40 dark:border-white/5">
                        <h4 className="text-xs font-bold text-indigo-500 mb-1 flex items-center gap-1.5">
                          <span>📚</span> امروز چی یاد گرفتم؟
                        </h4>
                        <p className="text-xs text-stone-700 dark:text-stone-300">{activeJournal.todayLearned}</p>
                      </div>
                    )}
                    
                    {activeJournal.todayNote && (
                      <div className="bg-stone-50/50 dark:bg-black/25 p-3.5 rounded-xl border border-stone-200/40 dark:border-white/5">
                        <h4 className="text-xs font-bold text-indigo-500 mb-1 flex items-center gap-1.5">
                          <span>📝</span> نکته امروز
                        </h4>
                        <p className="text-xs text-stone-700 dark:text-stone-300 italic">« {activeJournal.todayNote} »</p>
                      </div>
                    )}

                    {activeJournal.positives && activeJournal.positives.length > 0 && (
                      <div className="bg-stone-50/50 dark:bg-black/25 p-3.5 rounded-xl border border-stone-200/40 dark:border-white/5">
                        <h4 className="text-xs font-bold text-emerald-500 mb-1 flex items-center gap-1.5">
                          <span>✅</span> نکات مثبت امروز
                        </h4>
                        <ul className="list-disc list-inside space-y-1 text-xs text-stone-700 dark:text-stone-300">
                          {activeJournal.positives.map((item, idx) => (
                            <li key={idx} className="marker:text-emerald-500">{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeJournal.negatives && activeJournal.negatives.length > 0 && (
                      <div className="bg-stone-50/50 dark:bg-black/25 p-3.5 rounded-xl border border-stone-200/40 dark:border-white/5">
                        <h4 className="text-xs font-bold text-rose-500 mb-1 flex items-center gap-1.5">
                          <span>❌</span> نکات منفی امروز
                        </h4>
                        <ul className="list-disc list-inside space-y-1 text-xs text-stone-700 dark:text-stone-300">
                          {activeJournal.negatives.map((item, idx) => (
                            <li key={idx} className="marker:text-rose-500">{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeJournal.ideas && activeJournal.ideas.length > 0 && (
                      <div className="bg-stone-50/50 dark:bg-black/25 p-3.5 rounded-xl border border-stone-200/40 dark:border-white/5">
                        <h4 className="text-xs font-bold text-amber-500 mb-1 flex items-center gap-1.5">
                          <span>💡</span> ایده‌ها و جرقه‌های ذهنی
                        </h4>
                        <ul className="list-disc list-inside space-y-1 text-xs text-stone-700 dark:text-stone-300">
                          {activeJournal.ideas.map((item, idx) => (
                            <li key={idx} className="marker:text-amber-500">{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeJournal.gratitude && activeJournal.gratitude.length > 0 && (
                      <div className="bg-stone-50/50 dark:bg-black/25 p-3.5 rounded-xl border border-stone-200/40 dark:border-white/5 md:col-span-2">
                        <h4 className="text-xs font-bold text-violet-500 mb-1.5 flex items-center gap-1.5">
                          <span>🙏</span> بابت چه چیزهایی شکرگزارم؟
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {activeJournal.gratitude.map((item, idx) => (
                            <div key={idx} className="bg-stone-100/30 dark:bg-white/5 p-2 rounded-lg text-xs text-stone-700 dark:text-stone-300 flex items-center gap-1">
                              <span className="text-indigo-500 font-mono font-bold">{idx + 1}.</span> {item}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeJournal.content && activeJournal.content !== activeJournal.title && (
                      <div className="bg-stone-50/50 dark:bg-black/25 p-3.5 rounded-xl border border-stone-200/40 dark:border-white/5 md:col-span-2 mt-2">
                        <h4 className="text-xs font-bold text-stone-500 mb-1 flex items-center gap-1.5">
                          <span>✍️</span> یادداشت آزاد
                        </h4>
                        <p className="text-xs text-stone-700 dark:text-stone-300 whitespace-pre-line">{activeJournal.content}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="whitespace-pre-line">{activeJournal.content}</div>
                )}
              </div>

              <div className="flex justify-between items-center mt-6 pt-4 border-t border-stone-200/30 dark:border-white/10">
                {confirmDeleteJournalId === activeJournal.id ? (
                  <button
                    onClick={() => {
                      onDeleteJournal(activeJournal.id);
                      setActiveJournal(null);
                      setConfirmDeleteJournalId(null);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold rounded-lg transition-all cursor-pointer shadow-md animate-pulse"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    تایید حذف این یادداشت؟
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setConfirmDeleteJournalId(activeJournal.id);
                      setTimeout(() => setConfirmDeleteJournalId(curr => curr === activeJournal.id ? null : curr), 4000);
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 text-rose-500 hover:bg-rose-500/10 text-xs font-semibold rounded-lg transition-all border border-transparent hover:border-rose-500/20 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    حذف یادداشت
                  </button>
                )}

                <div className="flex gap-1.5">
                  {activeJournal.tags.map((tag, idx) => (
                    <span key={idx} className="px-2 py-1 bg-stone-100/50 dark:bg-white/5 border border-stone-250/20 dark:border-white/5 text-stone-500 dark:text-stone-400 text-xs rounded-lg font-semibold">
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
