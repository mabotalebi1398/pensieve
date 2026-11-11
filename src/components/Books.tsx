import React, { useState } from 'react';
import { BookMarked, Plus, Search, Star, BookOpen, CheckCircle, Clock, Trash2, Edit3, X, ChevronRight } from 'lucide-react';
import { Book } from '../types';

interface BooksProps {
  books: Book[];
  onAddBook: (book: Omit<Book, 'id'>) => void;
  onUpdateBook: (book: Book) => void;
  onDeleteBook: (id: string) => void;
}

export default function Books({ books = [], onAddBook, onUpdateBook, onDeleteBook }: BooksProps) {
  const [activeTab, setActiveTab] = useState<'all' | 'reading' | 'completed' | 'wishlist'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [status, setStatus] = useState<'reading' | 'completed' | 'wishlist'>('reading');
  const [currentPage, setCurrentPage] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(100);
  const [rating, setRating] = useState<number>(5);
  const [category, setCategory] = useState('رشد فردی');
  const [notes, setNotes] = useState('');
  const [coverColor, setCoverColor] = useState('#6366f1');

  const filteredBooks = books.filter(book => {
    const matchesTab = activeTab === 'all' || book.status === activeTab;
    const matchesSearch = book.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          book.author.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (book.category && book.category.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesTab && matchesSearch;
  });

  const handleOpenAddModal = () => {
    setEditingBook(null);
    setTitle('');
    setAuthor('');
    setStatus('reading');
    setCurrentPage(0);
    setTotalPages(200);
    setRating(5);
    setCategory('رشد فردی');
    setNotes('');
    setCoverColor('#6366f1');
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (book: Book) => {
    setEditingBook(book);
    setTitle(book.title);
    setAuthor(book.author);
    setStatus(book.status);
    setCurrentPage(book.currentPage);
    setTotalPages(book.totalPages);
    setRating(book.rating || 5);
    setCategory(book.category || 'رشد فردی');
    setNotes(book.notes || '');
    setCoverColor(book.coverColor || '#6366f1');
    setIsAddModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !author.trim()) return;

    if (editingBook) {
      onUpdateBook({
        ...editingBook,
        title: title.trim(),
        author: author.trim(),
        status,
        currentPage: Number(currentPage),
        totalPages: Number(totalPages),
        rating,
        category,
        notes: notes.trim(),
        coverColor
      });
    } else {
      onAddBook({
        title: title.trim(),
        author: author.trim(),
        status,
        currentPage: Number(currentPage),
        totalPages: Number(totalPages),
        rating,
        category,
        notes: notes.trim(),
        coverColor,
        startDate: status === 'reading' ? new Date().toISOString().split('T')[0] : undefined
      });
    }
    setIsAddModalOpen(false);
  };

  const handleQuickPageProgress = (book: Book, delta: number) => {
    const newPage = Math.min(book.totalPages, Math.max(0, book.currentPage + delta));
    const newStatus = newPage >= book.totalPages ? 'completed' : book.status;
    onUpdateBook({
      ...book,
      currentPage: newPage,
      status: newStatus
    });
  };

  const stats = {
    total: books.length,
    reading: books.filter(b => b.status === 'reading').length,
    completed: books.filter(b => b.status === 'completed').length,
    wishlist: books.filter(b => b.status === 'wishlist').length
  };

  return (
    <div className="space-y-6 pb-12 animate-fade-in" id="books-tab-container">
      {/* Header Banner */}
      <div className="glass-card p-6 rounded-2xl relative overflow-hidden border border-stone-200/60 dark:border-white/10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 z-10 relative">
          <div>
            <div className="flex items-center gap-2.5 text-lg md:text-xl font-black text-indigo-500">
              <BookMarked className="w-6 h-6" />
              <span>کتابخانه و یادداشت‌های مطالعه</span>
            </div>
          </div>

          <button
            onClick={handleOpenAddModal}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
          >
            <Plus className="w-4 h-4" />
            افزودن کتاب جدید
          </button>
        </div>

        {/* Stats Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-stone-200/50 dark:border-white/10">
          <div className="p-3 bg-stone-100/50 dark:bg-white/5 rounded-xl border border-stone-200/40 dark:border-white/5 flex items-center gap-3">
            <div className="p-2 bg-indigo-500/10 text-indigo-500 rounded-lg">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] text-stone-500 block font-semibold">کل کتاب‌ها</span>
              <span className="text-sm font-black text-stone-800 dark:text-stone-200">{stats.total} جلد</span>
            </div>
          </div>

          <div className="p-3 bg-stone-100/50 dark:bg-white/5 rounded-xl border border-stone-200/40 dark:border-white/5 flex items-center gap-3">
            <div className="p-2 bg-amber-500/10 text-amber-500 rounded-lg">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] text-stone-500 block font-semibold">در حال مطالعه</span>
              <span className="text-sm font-black text-amber-600 dark:text-amber-400">{stats.reading} جلد</span>
            </div>
          </div>

          <div className="p-3 bg-stone-100/50 dark:bg-white/5 rounded-xl border border-stone-200/40 dark:border-white/5 flex items-center gap-3">
            <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-lg">
              <CheckCircle className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] text-stone-500 block font-semibold">تکمیل شده</span>
              <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">{stats.completed} جلد</span>
            </div>
          </div>

          <div className="p-3 bg-stone-100/50 dark:bg-white/5 rounded-xl border border-stone-200/40 dark:border-white/5 flex items-center gap-3">
            <div className="p-2 bg-purple-500/10 text-purple-500 rounded-lg">
              <BookMarked className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] text-stone-500 block font-semibold">لیست انتظار</span>
              <span className="text-sm font-black text-purple-600 dark:text-purple-400">{stats.wishlist} جلد</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center p-1 bg-stone-200/60 dark:bg-white/5 rounded-xl border border-stone-300/50 dark:border-white/10 w-full sm:w-auto">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'all' ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs' : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
            }`}
          >
            همه ({stats.total})
          </button>
          <button
            onClick={() => setActiveTab('reading')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'reading' ? 'bg-amber-500 text-white shadow-xs' : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
            }`}
          >
            در حال مطالعه ({stats.reading})
          </button>
          <button
            onClick={() => setActiveTab('completed')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'completed' ? 'bg-emerald-500 text-white shadow-xs' : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
            }`}
          >
            تکمیل شده ({stats.completed})
          </button>
          <button
            onClick={() => setActiveTab('wishlist')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'wishlist' ? 'bg-purple-500 text-white shadow-xs' : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
            }`}
          >
            لیست انتظار ({stats.wishlist})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی عنوان، نویسنده..."
            className="w-full pr-9 pl-3 py-2 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Books Grid */}
      {filteredBooks.length === 0 ? (
        <div className="glass-card p-12 text-center rounded-2xl border border-stone-200/60 dark:border-white/10">
          <BookOpen className="w-12 h-12 text-stone-400 mx-auto mb-3 opacity-50" />
          <h3 className="text-base font-bold text-stone-700 dark:text-stone-300">هیچ کتابی در این بخش یافت نشد</h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">کتاب جدیدی اضافه کنید تا پیشرفت مطالعه‌تان ثبت شود.</p>
          <button
            onClick={handleOpenAddModal}
            className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            افزودن نخستین کتاب
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBooks.map((book) => {
            const progressPct = book.totalPages > 0 ? Math.min(100, Math.round((book.currentPage / book.totalPages) * 100)) : 0;
            return (
              <div
                key={book.id}
                className="glass-card p-5 rounded-2xl border border-stone-200/60 dark:border-white/10 flex flex-col justify-between hover:border-indigo-500/40 transition-all group relative"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-11 h-14 rounded-lg flex items-center justify-center text-white font-black text-sm shadow-md shrink-0"
                        style={{ backgroundColor: book.coverColor || '#6366f1' }}
                      >
                        <BookOpen className="w-6 h-6 opacity-80" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-stone-850 dark:text-stone-100 line-clamp-1">{book.title}</h4>
                        <span className="text-xs text-stone-500 dark:text-stone-400 block">{book.author}</span>
                        {book.category && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-stone-200/60 dark:bg-white/10 text-stone-600 dark:text-stone-300">
                            {book.category}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => handleOpenEditModal(book)}
                        className="p-1.5 hover:bg-stone-200 dark:hover:bg-white/10 text-stone-400 hover:text-stone-700 dark:hover:text-white rounded-lg cursor-pointer"
                        title="ویرایش"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteBook(book.id)}
                        className="p-1.5 hover:bg-rose-500/10 text-stone-400 hover:text-rose-500 rounded-lg cursor-pointer"
                        title="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="my-3 space-y-1">
                    <div className="flex justify-between text-[11px] font-bold text-stone-600 dark:text-stone-300">
                      <span>پیشرفت مطالعه ({progressPct}%)</span>
                      <span>{book.currentPage} از {book.totalPages} صفحه</span>
                    </div>
                    <div className="w-full h-2 bg-stone-200/80 dark:bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Rating if completed or custom */}
                  {book.rating && (
                    <div className="flex items-center gap-1 my-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-3.5 h-3.5 ${
                            star <= (book.rating || 0) ? 'fill-amber-400 text-amber-400' : 'text-stone-300 dark:text-stone-700'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  {/* Notes snippet */}
                  {book.notes && (
                    <p className="text-xs text-stone-600 dark:text-stone-400 bg-stone-100/60 dark:bg-black/20 p-2.5 rounded-xl border border-stone-200/40 dark:border-white/5 line-clamp-2 mt-2">
                      "{book.notes}"
                    </p>
                  )}
                </div>

                {/* Quick actions footer */}
                <div className="pt-3 mt-3 border-t border-stone-200/50 dark:border-white/5 flex items-center justify-between">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    book.status === 'reading' ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20' :
                    book.status === 'completed' ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20' :
                    'bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/20'
                  }`}>
                    {book.status === 'reading' ? 'در حال مطالعه' : book.status === 'completed' ? 'تکمیل شده' : 'لیست انتظار'}
                  </span>

                  {book.status === 'reading' && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleQuickPageProgress(book, 10)}
                        className="px-2 py-1 bg-stone-200 dark:bg-white/10 hover:bg-stone-300 text-stone-800 dark:text-stone-200 text-[10px] font-bold rounded-lg cursor-pointer"
                      >
                        ۱۰+ صفحه
                      </button>
                      <button
                        onClick={() => handleQuickPageProgress(book, book.totalPages)}
                        className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                      >
                        پایان کتاب
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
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
              {editingBook ? 'ویرایش اطلاعات کتاب' : 'افزودن کتاب جدید'}
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">عنوان کتاب *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثلا: انسان در جستجوی معنی"
                  className="w-full px-3 py-2 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">نام نویسنده *</label>
                <input
                  type="text"
                  required
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="مثلا: ویکتور فرانکل"
                  className="w-full px-3 py-2 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">وضعیت مطالعه</label>
                  <select
                    value={status}
                    onChange={(e: any) => setStatus(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-stone-800 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="reading">در حال مطالعه</option>
                    <option value="completed">تکمیل شده</option>
                    <option value="wishlist">لیست انتظار</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">دسته‌بندی</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="روانشناسی، فلسفه..."
                    className="w-full px-3 py-2 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">صفحه فعلی</label>
                  <input
                    type="number"
                    min="0"
                    value={currentPage}
                    onChange={(e) => setCurrentPage(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">تعداد کل صفحات</label>
                  <input
                    type="number"
                    min="1"
                    value={totalPages}
                    onChange={(e) => setTotalPages(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">امتیاز (۱ تا ۵)</label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRating(s)}
                      className="p-1 cursor-pointer"
                    >
                      <Star className={`w-5 h-5 ${s <= rating ? 'fill-amber-400 text-amber-400' : 'text-stone-300 dark:text-stone-700'}`} />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">نکات و نقل‌قول‌های کلیدی</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="مهم‌ترین پیام کتاب یا یادداشت شخصی شما..."
                  className="w-full px-3 py-2 bg-white/50 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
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
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-md"
                >
                  {editingBook ? 'ذخیره تغییرات' : 'افزودن کتاب'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
