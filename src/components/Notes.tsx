import React, { useState } from 'react';
import { 
  StickyNote, Plus, Search, Pin, Trash2, Edit3, X, Tag, Copy, Check, Sparkles, ArrowUpDown,
  LayoutGrid, Lightbulb, User, Briefcase, Zap, BookOpen
} from 'lucide-react';
import { Note } from '../types';
import { copyTextNative } from '../lib/secureKey';

interface NotesProps {
  notes: Note[];
  onAddNote: (note: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateNote: (note: Note) => void;
  onDeleteNote: (id: string) => void;
}

export default function Notes({ notes = [], onAddNote, onUpdateNote, onDeleteNote }: NotesProps) {
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [sortField, setSortField] = useState<'date' | 'title' | 'category' | 'pinned'>('date');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('شخصی');
  const [tagsInput, setTagsInput] = useState('');
  const [pinned, setPinned] = useState(false);
  const [color, setColor] = useState('#6366f1');

  // Collect all unique tags
  const allTags = Array.from(new Set(notes.flatMap(n => n.tags || [])));

  const filteredNotes = notes.filter(n => {
    const matchesCat = activeCategory === 'all' || n.category === activeCategory;
    const matchesTag = !selectedTag || (n.tags && n.tags.includes(selectedTag));
    const matchesSearch = n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          n.content.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesTag && matchesSearch;
  });

  // Sort notes based on selected field and direction
  const sortedNotes = [...filteredNotes].sort((a, b) => {
    if (sortField === 'pinned') {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return sortOrder === 'asc' ? -pinDiff : pinDiff;
    }

    let cmp = 0;
    if (sortField === 'date') {
      const dateA = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const dateB = new Date(b.updatedAt || b.createdAt || 0).getTime();
      cmp = dateB - dateA;
    } else if (sortField === 'title') {
      cmp = a.title.localeCompare(b.title, 'fa');
    } else if (sortField === 'category') {
      cmp = a.category.localeCompare(b.category, 'fa');
    }

    // Keep pinned at top if sorting by other fields, unless specifically sorting without pin preference
    if (sortField !== 'pinned') {
      const pinTop = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinTop !== 0) return pinTop;
    }

    return sortOrder === 'asc' ? -cmp : cmp;
  });

  const handleOpenAddModal = () => {
    setEditingNote(null);
    setTitle('');
    setContent('');
    setCategory('شخصی');
    setTagsInput('');
    setPinned(false);
    setColor('#6366f1');
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (note: Note) => {
    setEditingNote(note);
    setTitle(note.title);
    setContent(note.content);
    setCategory(note.category);
    setTagsInput(note.tags ? note.tags.join(', ') : '');
    setPinned(note.pinned);
    setColor(note.color || '#6366f1');
    setIsAddModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    const tags = tagsInput
      .split(',')
      .map(t => t.trim())
      .filter(t => t.length > 0);

    const now = new Date().toISOString().split('T')[0];

    if (editingNote) {
      onUpdateNote({
        ...editingNote,
        title: title.trim(),
        content: content.trim(),
        category,
        tags,
        pinned,
        color,
        updatedAt: now
      });
    } else {
      onAddNote({
        title: title.trim(),
        content: content.trim(),
        category,
        tags,
        pinned,
        color
      });
    }

    setIsAddModalOpen(false);
  };

  const handleTogglePin = (note: Note) => {
    onUpdateNote({
      ...note,
      pinned: !note.pinned
    });
  };

  const handleCopyContent = async (note: Note) => {
    const text = `${note.title}\n\n${note.content}`;
    const ok = await copyTextNative(text);
    if (ok) {
      setCopiedNoteId(note.id);
      setTimeout(() => setCopiedNoteId(null), 2000);
    }
  };

  const categories = ['ایده‌ها', 'شخصی', 'کاری', 'بهره‌وری', 'یادگیری'];

  const categoryConfig: Record<string, { label: string; icon: any }> = {
    'ایده‌ها': { label: 'ایده‌ها', icon: Lightbulb },
    'شخصی': { label: 'شخصی', icon: User },
    'کاری': { label: 'کاری', icon: Briefcase },
    'بهره‌وری': { label: 'بهره‌وری', icon: Zap },
    'یادگیری': { label: 'یادگیری', icon: BookOpen }
  };

  return (
    <div className="space-y-6 pb-12 animate-fade-in" id="notes-tab-container">
      {/* Top Banner */}
      <div className="glass-card p-6 rounded-2xl relative overflow-hidden border border-stone-200/60 dark:border-white/10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 z-10 relative">
          <div>
            <div className="flex items-center gap-2.5 text-lg md:text-xl font-black text-amber-500">
              <StickyNote className="w-6 h-6" />
              <span>دفترچه یادداشت و ایده‌ها</span>
            </div>
          </div>

          <button
            onClick={handleOpenAddModal}
            className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
          >
            <Plus className="w-4 h-4" />
            نوت جدید
          </button>
        </div>
      </div>

      {/* Filters and Tags */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Category filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar flex-1">
          <button
            onClick={() => setActiveCategory('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
              activeCategory === 'all'
                ? 'bg-white shadow-xs font-black'
                : 'bg-white/60 dark:bg-white/5 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-white/10'
            }`}
            style={activeCategory === 'all' ? { color: '#132E35', backgroundColor: '#FFFFFF' } : undefined}
          >
            <LayoutGrid className="w-3.5 h-3.5" style={activeCategory === 'all' ? { color: '#132E35' } : undefined} />
            <span style={activeCategory === 'all' ? { color: '#132E35' } : undefined}>همه نوت‌ها ({notes.length})</span>
          </button>
          {categories.map((cat) => {
            const config = categoryConfig[cat];
            const IconComponent = config?.icon || Tag;
            const isSelected = activeCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-white shadow-xs font-black'
                    : 'bg-white/60 dark:bg-white/5 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-white/10'
                }`}
                style={isSelected ? { color: '#132E35', backgroundColor: '#FFFFFF' } : undefined}
              >
                <IconComponent className="w-3.5 h-3.5" style={isSelected ? { color: '#132E35' } : undefined} />
                <span style={isSelected ? { color: '#132E35' } : undefined}>{cat}</span>
              </button>
            );
          })}
        </div>

        {/* Search & Sort Controls */}
        <div className="flex items-center gap-2 flex-wrap md:flex-nowrap">
          {/* Search */}
          <div className="relative w-full md:w-52">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در نوت‌ها..."
              className="w-full pr-9 pl-3 py-1.5 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Sort Field */}
          <select
            value={sortField}
            onChange={(e) => setSortField(e.target.value as any)}
            className="px-2.5 py-1.5 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs font-bold text-stone-700 dark:text-stone-200 cursor-pointer"
          >
            <option value="date" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: تاریخ</option>
            <option value="title" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: عنوان (الفبا)</option>
            <option value="category" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: دسته‌بندی</option>
            <option value="pinned" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: سنجاق‌شده‌ها</option>
          </select>

          {/* Direction Toggle */}
          <button
            type="button"
            onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
            className="p-2 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs font-bold text-stone-700 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-white/10 flex items-center gap-1 cursor-pointer transition-all active:scale-95 shrink-0"
            title={sortOrder === 'desc' ? 'از آخر به اول (جدیدترین / نزولی)' : 'از اول به آخر (قدیمی‌ترین / صعودی)'}
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-amber-500" />
            <span className="text-[10px] hidden sm:inline">
              {sortOrder === 'desc' ? 'از آخر به اول' : 'از اول به آخر'}
            </span>
          </button>
        </div>
      </div>

      {/* Tags Bar */}
      {allTags.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          <span className="text-stone-400 text-[11px] font-bold flex items-center gap-1 shrink-0">
            <Tag className="w-3 h-3" />
            برچسب‌ها:
          </span>
          {selectedTag && (
            <button
              onClick={() => setSelectedTag(null)}
              className="px-2 py-0.5 bg-rose-500/15 text-rose-600 dark:text-rose-400 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer"
            >
              پاک کردن فیلتر ({selectedTag})
              <X className="w-3 h-3" />
            </button>
          )}
          {allTags.map((tag) => (
            <button
              key={tag}
              onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                selectedTag === tag
                  ? 'bg-amber-500 text-white font-bold'
                  : 'bg-stone-200/60 dark:bg-white/10 text-stone-600 dark:text-stone-300 hover:bg-stone-300 dark:hover:bg-white/20'
              }`}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {/* Notes Grid */}
      {sortedNotes.length === 0 ? (
        <div className="glass-card p-12 text-center rounded-2xl border border-stone-200/60 dark:border-white/10">
          <StickyNote className="w-12 h-12 text-stone-400 mx-auto mb-3 opacity-50" />
          <h3 className="text-base font-bold text-stone-700 dark:text-stone-300">هیچ نوتی یافت نشد</h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">نوت جدیدی ثبت کنید تا ایده‌ها و یادداشت‌هایتان همیشه همراهتان باشد.</p>
          <button
            onClick={handleOpenAddModal}
            className="mt-4 px-4 py-2 bg-amber-600 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            ایجاد نوت جدید
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedNotes.map((note) => {
            return (
              <div
                key={note.id}
                className={`glass-card p-5 rounded-2xl border flex flex-col justify-between transition-all group hover:shadow-md relative ${
                  note.pinned
                    ? 'border-amber-500/50 bg-amber-500/5'
                    : 'border-stone-200/60 dark:border-white/10'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: note.color || '#6366f1' }}
                      />
                      <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md">
                        {note.category}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleTogglePin(note)}
                        className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                          note.pinned
                            ? 'text-amber-500 bg-amber-500/20'
                            : 'text-stone-400 hover:text-stone-700 dark:hover:text-white hover:bg-stone-200/50 dark:hover:bg-white/10'
                        }`}
                        title={note.pinned ? 'برداشتن سنجاق' : 'سنجاق کردن به بالا'}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleCopyContent(note)}
                        className="p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-white rounded-lg cursor-pointer hover:bg-stone-200/50 dark:hover:bg-white/10"
                        title="کپی متن"
                      >
                        {copiedNoteId === note.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>

                      <button
                        onClick={() => handleOpenEditModal(note)}
                        className="p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-white rounded-lg cursor-pointer hover:bg-stone-200/50 dark:hover:bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="ویرایش"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => onDeleteNote(note.id)}
                        className="p-1.5 text-stone-400 hover:text-rose-500 rounded-lg cursor-pointer hover:bg-rose-500/10 opacity-0 group-hover:opacity-100 transition-opacity"
                        title="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h4 className="font-bold text-sm text-stone-850 dark:text-stone-100 mb-2">{note.title}</h4>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed whitespace-pre-line line-clamp-6">
                    {note.content}
                  </p>
                </div>

                <div className="pt-3 mt-3 border-t border-stone-200/50 dark:border-white/5 flex items-center justify-between text-[10px] text-stone-400">
                  <div className="flex items-center gap-1 flex-wrap">
                    {note.tags?.map((t) => (
                      <span key={t} className="text-stone-500 font-semibold">#{t}</span>
                    ))}
                  </div>
                  <span>{note.createdAt || 'تاریخ ثبت نشده'}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Note Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="glass-card w-full max-w-md p-6 rounded-2xl border border-stone-200 dark:border-white/15 shadow-2xl relative animate-scale-up">
            <button
              onClick={() => setIsAddModalOpen(false)}
              className="absolute left-4 top-4 p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-stone-850 dark:text-stone-100 mb-4">
              {editingNote ? 'ویرایش نوت' : 'ایجاد نوت جدید'}
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">عنوان نوت *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="عنوان یا موضوع یادداشت..."
                  className="w-full px-3 py-2 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">متن نوت *</label>
                <textarea
                  rows={5}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="محتوای یادداشت خود را بنویسید..."
                  className="w-full px-3 py-2 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">دسته‌بندی</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-stone-800 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">برچسب‌ها (با کاما جدا کنید)</label>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="مثلا: برنامه, سیستم, هوش"
                    className="w-full px-3 py-2 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="pinCheckbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500"
                />
                <label htmlFor="pinCheckbox" className="text-xs font-bold text-stone-700 dark:text-stone-300 cursor-pointer flex items-center gap-1">
                  <Pin className="w-3.5 h-3.5 text-amber-500" />
                  سنجاق کردن این نوت به بالای لیست
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 bg-stone-200 dark:bg-white/10 hover:bg-stone-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-md"
                >
                  {editingNote ? 'ذخیره نوت' : 'ایجاد نوت'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
