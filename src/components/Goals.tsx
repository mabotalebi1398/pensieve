import React, { useState, useRef } from 'react';
import { 
  Target, Plus, CheckCircle2, Circle, Calendar, Trophy, Trash2, Edit3, X, Flag,
  Link2, GraduationCap, Mic, MicOff, Play, Pause, ExternalLink, Volume2, Paperclip, Music, ArrowUpDown,
  Briefcase, User, Heart, BookOpen, Wallet, LayoutGrid, Pin
} from 'lucide-react';
import { Goal, GoalMilestone, GoalResourceTag } from '../types';
import PersianDatePicker from './PersianDatePicker';

interface GoalsProps {
  goals: Goal[];
  onAddGoal: (goal: Omit<Goal, 'id'>) => void;
  onUpdateGoal: (goal: Goal) => void;
  onDeleteGoal: (id: string) => void;
}

export default function Goals({ goals = [], onAddGoal, onUpdateGoal, onDeleteGoal }: GoalsProps) {
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [sortField, setSortField] = useState<'targetDate' | 'progress' | 'title' | 'category' | 'milestones'>('targetDate');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'career' | 'personal' | 'financial' | 'health' | 'learning'>('personal');
  const [targetDate, setTargetDate] = useState('');
  const [milestonesInput, setMilestonesInput] = useState<string[]>(['']);
  const [color, setColor] = useState('#6366f1');
  const [tagsInput, setTagsInput] = useState<GoalResourceTag[]>([]);

  // Tag creation modal/fields
  const [newTagType, setNewTagType] = useState<'link' | 'course' | 'voice'>('link');
  const [newTagTitle, setNewTagTitle] = useState('');
  const [newTagUrl, setNewTagUrl] = useState('');
  const [showAddTagRow, setShowAddTagRow] = useState(false);

  // Voice recording state for goal modal
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedVoiceData, setRecordedVoiceData] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<any>(null);

  // Audio playback on goal cards
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  const filteredGoals = goals.filter(g => filterCategory === 'all' || g.category === filterCategory);

  const sortedGoals = [...filteredGoals].sort((a, b) => {
    let cmp = 0;
    if (sortField === 'targetDate') {
      const timeA = new Date(a.targetDate || 0).getTime();
      const timeB = new Date(b.targetDate || 0).getTime();
      cmp = timeB - timeA;
    } else if (sortField === 'progress') {
      cmp = (b.progress || 0) - (a.progress || 0);
    } else if (sortField === 'title') {
      cmp = a.title.localeCompare(b.title, 'fa');
    } else if (sortField === 'category') {
      cmp = (categoryLabels[a.category] || a.category).localeCompare(categoryLabels[b.category] || b.category, 'fa');
    } else if (sortField === 'milestones') {
      cmp = (b.milestones?.length || 0) - (a.milestones?.length || 0);
    }
    return sortOrder === 'asc' ? -cmp : cmp;
  });

  const handleStartRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          setRecordedVoiceData(reader.result as string);
        };
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecordingVoice(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds(s => s + 1);
      }, 1000);
    } catch (err) {
      alert('دسترسی به میکروفون امکان‌پذیر نیست.');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && isRecordingVoice) {
      mediaRecorderRef.current.stop();
      setIsRecordingVoice(false);
      clearInterval(recordingTimerRef.current);
    }
  };

  const handleAddTag = () => {
    if (!newTagTitle.trim()) return;

    const newTag: GoalResourceTag = {
      id: 'tag_' + Date.now(),
      type: newTagType,
      title: newTagTitle.trim(),
      url: newTagUrl.trim() || undefined,
      voiceUrl: newTagType === 'voice' ? (recordedVoiceData || undefined) : undefined
    };

    setTagsInput([...tagsInput, newTag]);
    setNewTagTitle('');
    setNewTagUrl('');
    setRecordedVoiceData(null);
    setShowAddTagRow(false);
  };

  const handleRemoveTag = (tagId: string) => {
    setTagsInput(tagsInput.filter(t => t.id !== tagId));
  };

  const handleOpenAddModal = () => {
    setEditingGoal(null);
    setTitle('');
    setDescription('');
    setCategory('personal');
    setTargetDate(new Date().toISOString().split('T')[0]);
    setMilestonesInput(['مرحله اول']);
    setColor('#6366f1');
    setTagsInput([]);
    setShowAddTagRow(false);
    setRecordedVoiceData(null);
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (goal: Goal) => {
    setEditingGoal(goal);
    setTitle(goal.title);
    setDescription(goal.description || '');
    setCategory(goal.category);
    setTargetDate(goal.targetDate);
    setMilestonesInput(goal.milestones.map(m => m.title));
    setColor(goal.color || '#6366f1');
    setTagsInput(goal.tags || []);
    setShowAddTagRow(false);
    setRecordedVoiceData(null);
    setIsAddModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const milestones: GoalMilestone[] = milestonesInput
      .filter(m => m.trim().length > 0)
      .map((m, idx) => ({
        id: 'm_' + Date.now() + '_' + idx,
        title: m.trim(),
        completed: false
      }));

    if (editingGoal) {
      const updatedMilestones: GoalMilestone[] = milestonesInput
        .filter(m => m.trim().length > 0)
        .map((mTitle, idx) => {
          const existing = editingGoal.milestones.find(m => m.title === mTitle.trim());
          return {
            id: existing ? existing.id : 'm_' + Date.now() + '_' + idx,
            title: mTitle.trim(),
            completed: existing ? existing.completed : false
          };
        });

      const completedCount = updatedMilestones.filter(m => m.completed).length;
      const progress = updatedMilestones.length > 0 ? Math.round((completedCount / updatedMilestones.length) * 100) : editingGoal.progress;

      onUpdateGoal({
        ...editingGoal,
        title: title.trim(),
        description: description.trim(),
        category,
        targetDate,
        color,
        milestones: updatedMilestones,
        tags: tagsInput,
        progress,
        status: progress >= 100 ? 'completed' : 'in_progress'
      });
    } else {
      onAddGoal({
        title: title.trim(),
        description: description.trim(),
        category,
        targetDate,
        progress: 0,
        status: 'in_progress',
        color,
        milestones,
        tags: tagsInput
      });
    }

    setIsAddModalOpen(false);
  };

  const handleToggleMilestone = (goal: Goal, milestoneId: string) => {
    const updatedMilestones = goal.milestones.map(m => 
      m.id === milestoneId ? { ...m, completed: !m.completed } : m
    );
    const completedCount = updatedMilestones.filter(m => m.completed).length;
    const progress = updatedMilestones.length > 0 ? Math.round((completedCount / updatedMilestones.length) * 100) : 0;

    onUpdateGoal({
      ...goal,
      milestones: updatedMilestones,
      progress,
      status: progress >= 100 ? 'completed' : 'in_progress'
    });
  };

  const handlePlayVoiceTag = (tag: GoalResourceTag) => {
    if (!tag.voiceUrl) return;

    if (playingAudioId === tag.id) {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      setPlayingAudioId(null);
      return;
    }

    if (audioPlayerRef.current) {
      audioPlayerRef.current.src = tag.voiceUrl;
      audioPlayerRef.current.play();
      setPlayingAudioId(tag.id);
    }
  };

  const categoryLabels: Record<string, string> = {
    personal: 'شخصی',
    career: 'شغلی و حرفه‌ای',
    learning: 'آموزشی و یادگیری',
    health: 'سلامتی و ورزش',
    financial: 'مالی و سرمایه‌گذاری'
  };

  const categoryConfig: Record<string, { label: string; icon: any }> = {
    personal: { label: 'شخصی', icon: User },
    career: { label: 'شغلی و حرفه‌ای', icon: Briefcase },
    learning: { label: 'آموزشی و یادگیری', icon: BookOpen },
    health: { label: 'سلامتی و ورزش', icon: Heart },
    financial: { label: 'مالی و سرمایه‌گذاری', icon: Wallet }
  };

  const completedGoals = goals.filter(g => g.progress >= 100).length;
  const avgProgress = goals.length > 0 ? Math.round(goals.reduce((acc, g) => acc + g.progress, 0) / goals.length) : 0;

  return (
    <div className="space-y-6 pb-12 animate-fade-in" id="goals-tab-container">
      {/* Header Banner */}
      <div className="glass-card p-6 rounded-2xl relative overflow-hidden border border-stone-200/60 dark:border-white/10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 z-10 relative">
          <div>
            <div className="flex items-center gap-2.5 text-lg md:text-xl font-black text-emerald-500">
              <Target className="w-6 h-6" />
              <span>مدیریت اهداف و گام‌های دستیابی</span>
            </div>
          </div>

          <button
            onClick={handleOpenAddModal}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-95 shrink-0"
          >
            <Plus className="w-4 h-4" />
            تعریف هدف جدید
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6 pt-6 border-t border-stone-200/50 dark:border-white/10">
          <div className="p-3.5 bg-stone-100/50 dark:bg-white/5 rounded-xl border border-stone-200/40 dark:border-white/5 flex items-center gap-3">
            <div className="p-2.5 bg-indigo-500/10 text-indigo-500 rounded-xl">
              <Flag className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs text-stone-500 block font-semibold">کل اهداف فعال</span>
              <span className="text-base font-black text-stone-850 dark:text-stone-100">{goals.length} هدف</span>
            </div>
          </div>

          <div className="p-3.5 bg-stone-100/50 dark:bg-white/5 rounded-xl border border-stone-200/40 dark:border-white/5 flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/10 text-emerald-500 rounded-xl">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs text-stone-500 block font-semibold">اهداف محقق شده</span>
              <span className="text-base font-black text-emerald-600 dark:text-emerald-400">{completedGoals} هدف</span>
            </div>
          </div>

          <div className="p-3.5 bg-stone-100/50 dark:bg-white/5 rounded-xl border border-stone-200/40 dark:border-white/5 flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/10 text-amber-500 rounded-xl">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs text-stone-500 block font-semibold">میانگین پیشرفت کل</span>
              <span className="text-base font-black text-amber-600 dark:text-amber-400">{avgProgress}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Category Pills and Sort Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar flex-1">
          <button
            onClick={() => setFilterCategory('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
              filterCategory === 'all'
                ? 'bg-white shadow-xs font-black'
                : 'bg-white/60 dark:bg-white/5 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-white/10'
            }`}
            style={filterCategory === 'all' ? { color: '#132E35', backgroundColor: '#FFFFFF' } : undefined}
          >
            <LayoutGrid className="w-3.5 h-3.5" style={filterCategory === 'all' ? { color: '#132E35' } : undefined} />
            <span style={filterCategory === 'all' ? { color: '#132E35' } : undefined}>همه اهداف ({goals.length})</span>
          </button>
          {Object.entries(categoryConfig).map(([catKey, config]) => {
            const IconComponent = config.icon;
            const isSelected = filterCategory === catKey;

            return (
              <button
                key={catKey}
                onClick={() => setFilterCategory(catKey)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-white shadow-xs font-black'
                    : 'bg-white/60 dark:bg-white/5 text-stone-600 dark:text-stone-400 hover:bg-stone-200 dark:hover:bg-white/10'
                }`}
                style={isSelected ? { color: '#132E35', backgroundColor: '#FFFFFF' } : undefined}
              >
                <IconComponent className="w-3.5 h-3.5" style={isSelected ? { color: '#132E35' } : undefined} />
                <span style={isSelected ? { color: '#132E35' } : undefined}>{config.label}</span>
              </button>
            );
          })}
        </div>

        {/* Sort Controls */}
        <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
          <select
            value={sortField}
            onChange={(e) => setSortField(e.target.value as any)}
            className="px-3 py-2 bg-white/60 dark:bg-white/5 border border-stone-200/70 dark:border-white/10 rounded-xl text-xs font-bold text-stone-700 dark:text-stone-200 cursor-pointer"
          >
            <option value="targetDate" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: تاریخ موعد</option>
            <option value="progress" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: درصد پیشرفت</option>
            <option value="title" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: عنوان (الفبا)</option>
            <option value="category" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: دسته‌بندی</option>
            <option value="milestones" className="bg-stone-100 dark:bg-stone-900">مرتب‌سازی: تعداد مراحل</option>
          </select>

          <button
            type="button"
            onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
            className="p-2 bg-white/60 dark:bg-white/5 border border-stone-200/70 dark:border-white/10 rounded-xl text-xs font-bold text-stone-700 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-white/10 flex items-center gap-1 cursor-pointer transition-all active:scale-95"
            title={sortOrder === 'desc' ? 'از آخر به اول (بیشترین / نزولی)' : 'از اول به آخر (کمترین / صعودی)'}
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-emerald-500" />
            <span className="text-[10px] hidden sm:inline">
              {sortOrder === 'desc' ? 'از آخر به اول' : 'از اول به آخر'}
            </span>
          </button>
        </div>
      </div>

      {/* Goals Masonry Image-Gallery Style Grid */}
      {sortedGoals.length === 0 ? (
        <div className="glass-card p-12 text-center rounded-2xl border border-stone-200/60 dark:border-white/10">
          <Target className="w-12 h-12 text-stone-400 mx-auto mb-3 opacity-50" />
          <h3 className="text-base font-bold text-stone-700 dark:text-stone-300">هیچ هدفی در این بخش یافت نشد</h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">یک هدف جدید اضافه کنید تا مسیر موفقتان روشن شود.</p>
          <button
            onClick={handleOpenAddModal}
            className="mt-4 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            تعریف هدف جدید
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-start">
          {[0, 1, 2].map((colIdx) => {
            const colGoals = sortedGoals.filter((_, idx) => idx % 3 === colIdx);
            const orderedColGoals = [
              ...colGoals.filter((g) => g.pinned),
              ...colGoals.filter((g) => !g.pinned),
            ];
            return (
              <div key={colIdx} className="flex flex-col gap-5">
                {orderedColGoals.map((goal) => {
                  return (
                    <div
                      key={goal.id}
                      className={`glass-card p-5 rounded-2xl border flex flex-col justify-between transition-all group shadow-sm ${
                        goal.pinned
                          ? 'border-amber-400/60 dark:border-amber-400/40 ring-1 ring-amber-400/20'
                          : 'border-stone-200/60 dark:border-white/10 hover:border-emerald-500/40'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-3 h-8 rounded-full shrink-0"
                              style={{ backgroundColor: goal.color || '#6366f1' }}
                            />
                            <div>
                              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block">
                                {categoryLabels[goal.category] || goal.category}
                              </span>
                              <h4 className="font-bold text-sm text-stone-850 dark:text-stone-100">{goal.title}</h4>
                            </div>
                          </div>

                          <div className={`flex items-center gap-1 transition-opacity ${goal.pinned ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                            <button
                              onClick={() => onUpdateGoal({ ...goal, pinned: !goal.pinned })}
                              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                                goal.pinned
                                  ? 'bg-amber-500/15 text-amber-500 hover:bg-amber-500/25'
                                  : 'hover:bg-stone-200 dark:hover:bg-white/10 text-stone-400 hover:text-amber-500'
                              }`}
                              title={goal.pinned ? 'برداشتن پین' : 'پین به بالای ستون'}
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleOpenEditModal(goal)}
                              className="p-1.5 hover:bg-stone-200 dark:hover:bg-white/10 text-stone-400 hover:text-stone-700 dark:hover:text-white rounded-lg cursor-pointer"
                              title="ویرایش"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => onDeleteGoal(goal.id)}
                              className="p-1.5 hover:bg-rose-500/10 text-stone-400 hover:text-rose-500 rounded-lg cursor-pointer"
                              title="حذف"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                  {goal.description && (
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 mb-3 leading-relaxed">
                      {goal.description}
                    </p>
                  )}

                  {/* Goal Tags (Link, Course, Voice) */}
                  {goal.tags && goal.tags.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap my-2.5">
                      {goal.tags.map((tag) => {
                        if (tag.type === 'link') {
                          return (
                            <a
                              key={tag.id}
                              href={tag.url || '#'}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => {
                                if (!tag.url) e.preventDefault();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/20 transition-all cursor-pointer"
                              title={tag.url ? `باز کردن لینک: ${tag.url}` : tag.title}
                            >
                              <Link2 className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[120px]">{tag.title}</span>
                              <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                            </a>
                          );
                        }

                        if (tag.type === 'course') {
                          return (
                            <a
                              key={tag.id}
                              href={tag.url || '#'}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => {
                                if (!tag.url) e.preventDefault();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/20 transition-all cursor-pointer"
                              title={tag.url ? `مشاهده دوره: ${tag.url}` : tag.title}
                            >
                              <GraduationCap className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[120px]">دوره: {tag.title}</span>
                              {tag.url && <ExternalLink className="w-2.5 h-2.5 opacity-70" />}
                            </a>
                          );
                        }

                        if (tag.type === 'voice') {
                          const isPlayingThis = playingAudioId === tag.id;
                          return (
                            <button
                              key={tag.id}
                              type="button"
                              onClick={() => handlePlayVoiceTag(tag)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border ${
                                isPlayingThis
                                  ? 'bg-rose-500 text-white border-rose-600 shadow-sm animate-pulse'
                                  : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/20'
                              }`}
                              title={isPlayingThis ? 'توقف پخش ویس' : 'پخش ویس صوتی'}
                            >
                              {isPlayingThis ? (
                                <Pause className="w-3 h-3 shrink-0" />
                              ) : (
                                <Play className="w-3 h-3 shrink-0" />
                              )}
                              <span className="truncate max-w-[110px]">{tag.title || 'ویس صوتی'}</span>
                            </button>
                          );
                        }

                        return null;
                      })}
                    </div>
                  )}

                  {/* Progress bar */}
                  <div className="my-3 space-y-1">
                    <div className="flex justify-between text-[11px] font-bold text-stone-600 dark:text-stone-300">
                      <span>پیشرفت کلی</span>
                      <span className="text-emerald-600 dark:text-emerald-400">{goal.progress}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-stone-200/80 dark:bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                        style={{ width: `${goal.progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Milestones list */}
                  {goal.milestones && goal.milestones.length > 0 && (
                    <div className="space-y-1.5 my-3 bg-stone-100/50 dark:bg-black/20 p-3 rounded-xl border border-stone-200/40 dark:border-white/5">
                      <span className="text-[10px] font-bold text-stone-400 block mb-1">مراحل و گام‌های اجرایی:</span>
                      {goal.milestones.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => handleToggleMilestone(goal, m.id)}
                          className="w-full flex items-center gap-2 text-right p-1 rounded-lg hover:bg-stone-200/50 dark:hover:bg-white/5 cursor-pointer text-xs transition-all"
                        >
                          {m.completed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-stone-400 shrink-0" />
                          )}
                          <span className={`line-clamp-1 ${m.completed ? 'line-through text-stone-400' : 'text-stone-700 dark:text-stone-200 font-medium'}`}>
                            {m.title}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 mt-2 border-t border-stone-200/50 dark:border-white/5 flex items-center justify-between text-[10px] font-semibold text-stone-400">
                  <div className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>مهلت تحقق: {goal.targetDate || 'تعیین نشده'}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md font-bold ${
                    goal.progress >= 100 ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-stone-500/15 text-stone-500'
                  }`}>
                    {goal.progress >= 100 ? 'تکمیل شده' : 'در حال اجرا'}
                  </span>
                </div>
              </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {/* Hidden Audio Player */}
      <audio 
        ref={audioPlayerRef} 
        onEnded={() => setPlayingAudioId(null)} 
        onError={() => setPlayingAudioId(null)}
        className="hidden" 
      />

      {/* Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 modal-backdrop-blur flex items-center justify-center p-4 overflow-y-auto">
          <div className="modal-card bg-white dark:bg-[#18181b] w-full max-w-lg p-6 rounded-3xl border border-stone-200 dark:border-white/15 shadow-2xl relative animate-scale-up max-h-[90vh] overflow-y-auto my-6">
            <button
              onClick={() => {
                if (isRecordingVoice) handleStopRecording();
                setIsAddModalOpen(false);
              }}
              className="absolute left-4 top-4 p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-stone-850 dark:text-stone-100 mb-4">
              {editingGoal ? 'ویرایش هدف' : 'تعریف هدف جدید'}
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">عنوان هدف *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثلا: یادگیری زبان انگلیسی یا راه‌اندازی استارتاپ"
                  className="w-full px-3 py-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">توضیحات تکمیلی</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="چرا این هدف برای شما بااهمیت است؟"
                  className="w-full px-3 py-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">دسته‌بندی</label>
                  <select
                    value={category}
                    onChange={(e: any) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="personal">شخصی</option>
                    <option value="career">شغلی و حرفه‌ای</option>
                    <option value="learning">آموزشی و یادگیری</option>
                    <option value="health">سلامتی و ورزش</option>
                    <option value="financial">مالی و سرمایه‌گذاری</option>
                  </select>
                </div>

                <div className="col-span-1 md:col-span-2">
                  <PersianDatePicker
                    value={targetDate}
                    onChange={setTargetDate}
                    label="تاریخ هدف (شمسی)"
                    id="goal-persian-date-input"
                  />
                </div>
              </div>

              {/* Tag Builder Section (Link, Course, Voice) */}
              <div className="p-3.5 bg-stone-100/70 dark:bg-stone-850 rounded-2xl border border-stone-200/80 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-emerald-500" />
                    <span>تگ‌ها و منابع هدف (لینک، دوره، ویس)</span>
                  </label>
                  
                  {!showAddTagRow && (
                    <button
                      type="button"
                      onClick={() => setShowAddTagRow(true)}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-xs"
                    >
                      <Plus className="w-3 h-3" />
                      افزودن تگ جدید
                    </button>
                  )}
                </div>

                {/* Tags List */}
                {tagsInput.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {tagsInput.map(tag => (
                      <div
                        key={tag.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 shadow-xs"
                      >
                        {tag.type === 'link' && <Link2 className="w-3 h-3 text-sky-500" />}
                        {tag.type === 'course' && <GraduationCap className="w-3 h-3 text-purple-500" />}
                        {tag.type === 'voice' && <Mic className="w-3 h-3 text-rose-500" />}
                        <span className="text-stone-800 dark:text-stone-200">{tag.title}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag.id)}
                          className="p-0.5 hover:bg-rose-500/10 text-stone-400 hover:text-rose-500 rounded-md cursor-pointer ml-1"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add Tag Form */}
                {showAddTagRow && (
                  <div className="p-3 bg-white dark:bg-stone-800 rounded-xl border border-stone-200 dark:border-white/10 space-y-2.5 animate-fade-in">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-stone-500">نوع تگ:</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setNewTagType('link')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all flex items-center gap-1 ${
                            newTagType === 'link'
                              ? 'bg-sky-500 text-white shadow-xs'
                              : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          <Link2 className="w-3 h-3" />
                          لینک
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewTagType('course')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all flex items-center gap-1 ${
                            newTagType === 'course'
                              ? 'bg-purple-500 text-white shadow-xs'
                              : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          <GraduationCap className="w-3 h-3" />
                          دوره آموزشی
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewTagType('voice')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all flex items-center gap-1 ${
                            newTagType === 'voice'
                              ? 'bg-rose-500 text-white shadow-xs'
                              : 'bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          <Mic className="w-3 h-3" />
                          ویس صوتی
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newTagTitle}
                        onChange={(e) => setNewTagTitle(e.target.value)}
                        placeholder={
                          newTagType === 'link' 
                            ? 'عنوان لینک (مثلا: داکیومنت، سایت مرجع)' 
                            : newTagType === 'course' 
                            ? 'نام دوره (مثلا: بوت‌کمپ پایتون)' 
                            : 'عنوان ویس (مثلا: یادداشت صوتی هدف)'
                        }
                        className="px-3 py-1.5 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-lg text-xs"
                      />

                      {newTagType !== 'voice' ? (
                        <input
                          type="url"
                          value={newTagUrl}
                          onChange={(e) => setNewTagUrl(e.target.value)}
                          placeholder="آدرس اینترنتی (URL) اختیاری"
                          className="px-3 py-1.5 bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-lg text-xs font-mono"
                        />
                      ) : (
                        <div className="flex items-center gap-2">
                          {!isRecordingVoice ? (
                            <button
                              type="button"
                              onClick={handleStartRecording}
                              className="px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                            >
                              <Mic className="w-3.5 h-3.5" />
                              <span>{recordedVoiceData ? 'ضبط مجدد ویس' : 'شروع ضبط ویس'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={handleStopRecording}
                              className="px-3 py-1.5 bg-stone-900 dark:bg-white dark:text-stone-900 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer animate-pulse"
                            >
                              <MicOff className="w-3.5 h-3.5 text-rose-500" />
                              <span>توقف ضبط ({recordingSeconds}s)</span>
                            </button>
                          )}
                          {recordedVoiceData && !isRecordingVoice && (
                            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              ویس آماده است
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (isRecordingVoice) handleStopRecording();
                          setShowAddTagRow(false);
                        }}
                        className="px-3 py-1 text-xs text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-700 rounded-lg cursor-pointer"
                      >
                        انصراف
                      </button>
                      <button
                        type="button"
                        onClick={handleAddTag}
                        disabled={!newTagTitle.trim()}
                        className="px-3.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 shadow-xs"
                      >
                        ثبت تگ
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">مراحل و مایلستون‌های تحقق هدف</label>
                <div className="space-y-2">
                  {milestonesInput.map((m, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={m}
                        onChange={(e) => {
                          const newM = [...milestonesInput];
                          newM[idx] = e.target.value;
                          setMilestonesInput(newM);
                        }}
                        placeholder={`گام ${idx + 1}`}
                        className="flex-1 px-3 py-1.5 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      {milestonesInput.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setMilestonesInput(milestonesInput.filter((_, i) => i !== idx))}
                          className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setMilestonesInput([...milestonesInput, ''])}
                    className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer mt-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    افزودن گام جدید
                  </button>
                </div>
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
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-md"
                >
                  {editingGoal ? 'ذخیره تغییرات' : 'ایجاد هدف'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
