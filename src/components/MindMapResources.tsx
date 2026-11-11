import React, { useState, useRef, useEffect } from 'react';
import {
  Mic, Music, Youtube, FileText, AlignLeft, Link2, Plus, Trash2,
  Play, Pause, Volume2, ExternalLink, Copy, Check, Search, Filter,
  BookOpen, Clock, Tag, X, ChevronDown, ChevronUp, AlertCircle,
  Radio, Sparkles, Folder, ArrowRight
} from 'lucide-react';
import { MindMap, MindMapNode, MindMapResource, MindMapResourceType } from '../types';
import { saveMindMapAudio, getMindMapAudio } from '../utils/audioStorage';

interface MindMapResourcesProps {
  mindMap: MindMap;
  selectedNodeId: string | null;
  onUpdateMindMap: (updatedMap: MindMap) => void;
  onSelectNode?: (nodeId: string) => void;
}

const RESOURCE_TYPE_CONFIG: Record<MindMapResourceType, { label: string; icon: any; color: string; bgColor: string; borderColor: string }> = {
  voice: {
    label: 'ویس و ضبط صدا',
    icon: Mic,
    color: 'text-rose-500',
    bgColor: 'bg-rose-500/10',
    borderColor: 'border-rose-500/20'
  },
  audio: {
    label: 'موسیقی و صوت',
    icon: Music,
    color: 'text-indigo-500',
    bgColor: 'bg-indigo-500/10',
    borderColor: 'border-indigo-500/20'
  },
  youtube: {
    label: 'لینک و ویدیوی یوتیوب',
    icon: Youtube,
    color: 'text-red-500',
    bgColor: 'bg-red-500/10',
    borderColor: 'border-red-500/20'
  },
  document: {
    label: 'جزوه و اسناد',
    icon: FileText,
    color: 'text-emerald-500',
    bgColor: 'bg-emerald-500/10',
    borderColor: 'border-emerald-500/20'
  },
  note: {
    label: 'توضیحات و یادداشت',
    icon: AlignLeft,
    color: 'text-amber-500',
    bgColor: 'bg-amber-500/10',
    borderColor: 'border-amber-500/20'
  },
  video: {
    label: 'ویدیو',
    icon: Play,
    color: 'text-amber-500',
    bgColor: 'bg-amber-500/10',
    borderColor: 'border-amber-500/20'
  },
  link: {
    label: 'لینک وب و رفرنس',
    icon: Link2,
    color: 'text-sky-500',
    bgColor: 'bg-sky-500/10',
    borderColor: 'border-sky-500/20'
  }
};

// Helper to extract YouTube Video ID
function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  return (match && /^[A-Za-z0-9_-]{11}$/.test(match[2])) ? match[2] : null;
}

export default function MindMapResources({
  mindMap,
  selectedNodeId,
  onUpdateMindMap,
  onSelectNode
}: MindMapResourcesProps) {
  const [activeTabFilter, setActiveTabFilter] = useState<'all' | MindMapResourceType>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'selected_node'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [activeReaderResource, setActiveReaderResource] = useState<MindMapResource | null>(null);
  const [expandedPamphletIds, setExpandedPamphletIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const toggleExpandPamphlet = (id: string) => {
    setExpandedPamphletIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Audio Playback State
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Voice Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordedAudioBlob, setRecordedAudioBlob] = useState<Blob | null>(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<any>(null);

  // Form State for Add Resource Modal
  const [formType, setFormType] = useState<MindMapResourceType>('voice');
  const [formTitle, setFormTitle] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formAuthor, setFormAuthor] = useState('');
  const [formTargetNodeId, setFormTargetNodeId] = useState<string>(selectedNodeId || 'root_map');

  // Update target node if selectedNodeId changes
  useEffect(() => {
    if (selectedNodeId) {
      setFormTargetNodeId(selectedNodeId);
    }
  }, [selectedNodeId]);

  // Audio Player Listeners
  useEffect(() => {
    if (!audioPlayerRef.current) {
      audioPlayerRef.current = new Audio();
      audioPlayerRef.current.onended = () => setPlayingAudioId(null);
      audioPlayerRef.current.onpause = () => setPlayingAudioId(null);
    }
    return () => {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
    };
  }, []);

  // Collect all resources from mind map and all its nodes
  const allResourcesWithLocation = React.useMemo(() => {
    const list: Array<{ resource: MindMapResource; node: MindMapNode | null }> = [];

    // Map-level resources
    if (mindMap.resources) {
      mindMap.resources.forEach(r => {
        list.push({ resource: r, node: null });
      });
    }

    // Node-level resources
    mindMap.nodes.forEach(node => {
      if (node.resources) {
        node.resources.forEach(r => {
          list.push({ resource: r, node });
        });
      }
    });

    return list;
  }, [mindMap]);

  // Filter resources
  const filteredResources = allResourcesWithLocation.filter(item => {
    // Scope filter
    if (scopeFilter === 'selected_node') {
      if (selectedNodeId) {
        if (item.node?.id !== selectedNodeId) return false;
      }
    }

    // Type filter
    if (activeTabFilter !== 'all' && item.resource.type !== activeTabFilter) {
      return false;
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = item.resource.title.toLowerCase().includes(q);
      const matchContent = item.resource.content?.toLowerCase().includes(q);
      const matchAuthor = item.resource.author?.toLowerCase().includes(q);
      const matchNode = item.node?.title.toLowerCase().includes(q);
      if (!matchTitle && !matchContent && !matchAuthor && !matchNode) {
        return false;
      }
    }

    return true;
  });

  // Start Live Microphone Recording
  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert('اپلیکیشن در این دستگاه از قابلیت ضبط صدا پشتیبانی نمی‌کند.');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(audioBlob);
        setRecordedAudioBlob(audioBlob);
        setRecordedAudioUrl(url);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);

      recordingTimerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Error accessing microphone:', err);
      alert('دسترسی به میکروفون امکان‌پذیر نشد. لطفا مجوز دسترسی به میکروفون را فعال نمایید.');
    }
  };

  // Stop Recording
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
    }
  };

  // Play / Pause Audio
  const togglePlayAudio = (resource: MindMapResource) => {
    if (!audioPlayerRef.current) return;

    if (playingAudioId === resource.id) {
      audioPlayerRef.current.pause();
      setPlayingAudioId(null);
    } else {
      if (resource.url) {
        audioPlayerRef.current.src = resource.url;
        audioPlayerRef.current.play().then(() => {
          setPlayingAudioId(resource.id);
        }).catch(err => {
          console.warn('Audio playback error:', err);
        });
      }
    }
  };

  // Copy text to clipboard
  const handleCopyContent = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Format seconds to mm:ss
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Save new resource
  const handleSaveResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;

    const resourceId = 'res_' + Date.now();
    let finalUrl = formUrl.trim();
    let duration = 0;

    // If recorded voice, save to IndexedDB audio vault
    if (formType === 'voice' && recordedAudioBlob) {
      finalUrl = await saveMindMapAudio(resourceId, recordedAudioBlob, formTitle);
      duration = recordingTime;
    }

    const newResource: MindMapResource = {
      id: resourceId,
      type: formType,
      title: formTitle.trim(),
      url: finalUrl || undefined,
      content: formContent.trim() || undefined,
      author: formAuthor.trim() || undefined,
      duration: duration || undefined,
      createdAt: new Date().toISOString()
    };

    if (formTargetNodeId === 'root_map') {
      // Add to Map level
      const currentMapResources = mindMap.resources || [];
      onUpdateMindMap({
        ...mindMap,
        resources: [newResource, ...currentMapResources],
        updatedAt: new Date().toISOString()
      });
    } else {
      // Add to specific Node
      const updatedNodes = mindMap.nodes.map(node => {
        if (node.id === formTargetNodeId) {
          const currentResources = node.resources || [];
          return {
            ...node,
            resources: [newResource, ...currentResources]
          };
        }
        return node;
      });

      onUpdateMindMap({
        ...mindMap,
        nodes: updatedNodes,
        updatedAt: new Date().toISOString()
      });
    }

    // Reset Form Modal
    setFormTitle('');
    setFormUrl('');
    setFormContent('');
    setFormAuthor('');
    setRecordedAudioBlob(null);
    setRecordedAudioUrl(null);
    setRecordingTime(0);
    setIsAddModalOpen(false);
  };

  // Delete Resource
  const handleDeleteResource = (resourceId: string, nodeId: string | null) => {
    if (nodeId) {
      // Delete from node
      const updatedNodes = mindMap.nodes.map(node => {
        if (node.id === nodeId) {
          return {
            ...node,
            resources: (node.resources || []).filter(r => r.id !== resourceId)
          };
        }
        return node;
      });
      onUpdateMindMap({
        ...mindMap,
        nodes: updatedNodes,
        updatedAt: new Date().toISOString()
      });
    } else {
      // Delete from map
      onUpdateMindMap({
        ...mindMap,
        resources: (mindMap.resources || []).filter(r => r.id !== resourceId),
        updatedAt: new Date().toISOString()
      });
    }

    if (playingAudioId === resourceId && audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      setPlayingAudioId(null);
    }
  };

  const selectedNode = mindMap.nodes.find(n => n.id === selectedNodeId);

  return (
    <div className="glass-card rounded-2xl border border-stone-200/70 dark:border-white/10 p-5 space-y-5" id="mindmap-resources-section">
      {/* HEADER WITH SUMMARY & CONTROLS */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-stone-200/60 dark:border-white/10">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-black text-sm md:text-base text-stone-850 dark:text-white">
                منابع
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-600 dark:text-purple-300">
                {allResourcesWithLocation.length}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end flex-wrap">
          {/* Node Scope Toggle */}
          {selectedNode && (
            <button
              type="button"
              onClick={() => setScopeFilter(prev => prev === 'all' ? 'selected_node' : 'all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                scopeFilter === 'selected_node'
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-stone-100 dark:bg-white/5 text-stone-700 dark:text-stone-300 hover:bg-stone-200/70'
              }`}
            >
              <Folder className="w-3.5 h-3.5" />
              {scopeFilter === 'selected_node' ? `فقط نود: ${selectedNode.title}` : 'همه نودها'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            افزودن منبع جدید
          </button>
        </div>
      </div>

      {/* FILTER TABS & SEARCH */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Type Filter Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTabFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              activeTabFilter === 'all'
                ? 'bg-stone-850 text-white dark:bg-white dark:text-stone-900 shadow-sm'
                : 'bg-stone-100 dark:bg-white/5 text-stone-600 dark:text-stone-400 hover:bg-stone-200/60'
            }`}
          >
            همه ({allResourcesWithLocation.length})
          </button>

          {(Object.keys(RESOURCE_TYPE_CONFIG) as MindMapResourceType[]).map((type) => {
            const config = RESOURCE_TYPE_CONFIG[type];
            const Icon = config.icon;
            const count = allResourcesWithLocation.filter(r => r.resource.type === type).length;
            const isActive = activeTabFilter === type;

            return (
              <button
                key={type}
                type="button"
                onClick={() => setActiveTabFilter(type)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1.5 ${
                  isActive
                    ? `${config.bgColor} ${config.color} ring-2 ring-purple-500/50 shadow-sm`
                    : 'bg-stone-100 dark:bg-white/5 text-stone-600 dark:text-stone-400 hover:bg-stone-200/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{config.label.split(' ')[0]}</span>
                <span className="text-[10px] opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Search Box */}
        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو در متن جزوات، ویس‌ها و عناوین..."
            className="w-full pl-3 pr-9 py-1.5 text-xs bg-stone-100 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* FULL-WIDTH PAMPHLET VIEWER SECTION (TAKES FULL PARENT SPACE) */}
      {activeReaderResource && (
        <div className="w-full rounded-2xl border-2 border-purple-500/40 bg-gradient-to-b from-purple-500/10 to-indigo-500/5 dark:from-purple-950/30 dark:to-stone-900/40 p-4 md:p-5 space-y-3 shadow-lg">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-purple-500/20">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-purple-600 text-white shadow-sm">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] font-bold text-purple-600 dark:text-purple-300 block">
                  مطالعه جزوه (تمام فضای بخش)
                </span>
                <h3 className="font-black text-sm md:text-base text-stone-850 dark:text-white">
                  {activeReaderResource.title}
                </h3>
                {activeReaderResource.author && (
                  <span className="text-[11px] text-stone-400">نویسنده/منبع: {activeReaderResource.author}</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopyContent(activeReaderResource.content || '', activeReaderResource.id)}
                className="px-3 py-1.5 bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 text-stone-700 dark:text-stone-200 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-all shadow-xs"
              >
                {copiedId === activeReaderResource.id ? (
                  <span className="text-emerald-500 font-bold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> کپی شد
                  </span>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> کپی متن
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveReaderResource(null)}
                className="p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-white rounded-xl cursor-pointer"
                title="بستن پنجره مطالعه"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="w-full max-h-[350px] overflow-y-auto custom-scrollbar p-4 rounded-xl bg-white/80 dark:bg-stone-900/80 border border-stone-200/60 dark:border-white/10 text-xs md:text-sm text-stone-850 dark:text-stone-100 leading-loose font-sans whitespace-pre-wrap select-text">
            {activeReaderResource.content}
          </div>
        </div>
      )}

      {/* RESOURCES LIST (STACKED VERTICALLY UNDERNEATH) */}
      {filteredResources.length === 0 ? (
        <div className="text-center py-12 px-4 rounded-xl border border-dashed border-stone-200 dark:border-white/10 bg-stone-50/50 dark:bg-white/[0.02]">
          <div className="w-12 h-12 rounded-2xl bg-purple-500/10 text-purple-500 flex items-center justify-center mx-auto mb-3">
            <BookOpen className="w-6 h-6 opacity-60" />
          </div>
          <h4 className="text-xs md:text-sm font-bold text-stone-700 dark:text-stone-300">
            {searchQuery || activeTabFilter !== 'all' || scopeFilter === 'selected_node'
              ? 'موردی با فیلترهای انتخابی یافت نشد'
              : 'هنوز منبع یا ضمیمه‌ای به این نقشه اضافه نشده است'}
          </h4>
          <p className="text-xs text-stone-400 mt-1 max-w-md mx-auto">
            می‌توانید برای هر نود، فایل صوتی، ویس ضبط‌شده، ویدیوی یوتیوب، جزوه متنی و توضیحات اضافه کنید.
          </p>
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="mt-4 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            افزودن اولین منبع
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5 w-full">
          {filteredResources.map(({ resource, node }) => {
            const config = RESOURCE_TYPE_CONFIG[resource.type];
            const Icon = config.icon;
            const isAudioType = resource.type === 'voice' || resource.type === 'audio';
            const isPlaying = playingAudioId === resource.id;
            const youtubeId = resource.type === 'youtube' && resource.url ? extractYouTubeId(resource.url) : null;
            const isPamphletExpanded = expandedPamphletIds.has(resource.id);

            return (
              <div
                key={resource.id}
                className={`p-4 rounded-2xl border ${config.borderColor} bg-white/70 dark:bg-stone-900/60 backdrop-blur-xs flex flex-col justify-between gap-3 shadow-xs hover:shadow-md transition-all relative group w-full`}
              >
                {/* TOP ROW: ICON + TITLE + NODE BADGE */}
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-xl ${config.bgColor} ${config.color} shrink-0`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="font-bold text-xs md:text-sm text-stone-850 dark:text-white">
                          {resource.title}
                        </h4>
                        <div className="flex items-center gap-1.5 text-[10px] text-stone-400 mt-0.5">
                          <span>{config.label}</span>
                          {resource.author && <span>• {resource.author}</span>}
                          {resource.duration ? <span>• {formatTime(resource.duration)}</span> : null}
                        </div>
                      </div>
                    </div>

                    {/* Delete button */}
                    <button
                      type="button"
                      onClick={() => handleDeleteResource(resource.id, node?.id || null)}
                      className="p-1.5 text-stone-400 hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                      title="حذف این منبع"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Node attachment badge */}
                  {node && (
                    <div
                      onClick={() => onSelectNode && onSelectNode(node.id)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-purple-500/10 text-purple-600 dark:text-purple-300 border border-purple-500/20 mb-2 cursor-pointer hover:bg-purple-500/20"
                      title="کلیک برای فوکوس روی نود"
                    >
                      <Tag className="w-2.5 h-2.5" />
                      <span>متصل به نود: {node.title}</span>
                    </div>
                  )}

                  {/* CONTENT PREVIEWS BY TYPE */}

                  {/* 1. Voice / Audio Player */}
                  {isAudioType && resource.url && (
                    <div className="p-3 rounded-xl bg-stone-100/70 dark:bg-white/5 border border-stone-200/50 dark:border-white/10 flex items-center justify-between gap-3 mt-2 w-full">
                      <button
                        type="button"
                        onClick={() => togglePlayAudio(resource)}
                        className={`p-2.5 rounded-xl font-bold transition-all cursor-pointer flex items-center justify-center ${
                          isPlaying
                            ? 'bg-rose-500 text-white shadow-md animate-pulse'
                            : 'bg-purple-600 hover:bg-purple-700 text-white shadow-sm'
                        }`}
                        title={isPlaying ? 'پاز صوت' : 'پخش صوت یا ویس'}
                      >
                        {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-stone-600 dark:text-stone-300 mb-1">
                          <span>{isPlaying ? 'در حال پخش...' : 'آماده پخش'}</span>
                          {resource.duration ? <span>{formatTime(resource.duration)}</span> : null}
                        </div>
                        {/* Fake / real sound visualizer bars */}
                        <div className="flex items-center gap-0.5 h-4">
                          {Array.from({ length: 24 }).map((_, i) => (
                            <div
                              key={i}
                              className={`flex-1 rounded-full transition-all ${
                                isPlaying
                                  ? 'bg-purple-500 dark:bg-purple-400 animate-pulse'
                                  : 'bg-stone-300 dark:bg-stone-700'
                              }`}
                              style={{
                                height: isPlaying ? `${Math.max(20, (Math.sin(i * 0.8) + 1) * 50)}%` : '20%'
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 2. YouTube Video Embed / Card */}
                  {resource.type === 'youtube' && resource.url && (
                    <div className="mt-2 space-y-2 w-full">
                      {youtubeId ? (
                        <div className="relative aspect-video rounded-xl overflow-hidden shadow-xs border border-stone-200 dark:border-white/10">
                          <iframe
                            src={`https://www.youtube-nocookie.com/embed/${youtubeId}`}
                            title={resource.title}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="w-full h-full border-0"
                          />
                        </div>
                      ) : (
                        <a
                          href={resource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/20 flex items-center justify-between text-xs font-bold transition-all"
                        >
                          <span className="truncate">{resource.url}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      )}
                    </div>
                  )}

                  {/* 3. Pamphlet / Document / Notes (Takes Full Parent Space) */}
                  {(resource.type === 'document' || resource.type === 'note') && resource.content && (
                    <div className="mt-2 p-3.5 rounded-xl bg-stone-50 dark:bg-white/[0.03] border border-stone-200/50 dark:border-white/10 w-full">
                      <div className={`text-xs md:text-sm text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-wrap font-sans ${
                        isPamphletExpanded ? 'max-h-[500px] overflow-y-auto custom-scrollbar p-1' : 'line-clamp-4'
                      }`}>
                        {resource.content}
                      </div>
                      <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-stone-200/40 dark:border-white/5 flex-wrap gap-2">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => toggleExpandPamphlet(resource.id)}
                            className="text-[11px] font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <BookOpen className="w-3 h-3" />
                            {isPamphletExpanded ? 'بستن متن جزوه' : 'مشاهده تمام متن جزوه'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveReaderResource(resource)}
                            className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <span>مطالعه در بالای صفحه</span>
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyContent(resource.content!, resource.id)}
                          className="text-[11px] text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 flex items-center gap-1 cursor-pointer"
                          title="کپی متن"
                        >
                          {copiedId === resource.id ? (
                            <span className="text-emerald-500 font-bold flex items-center gap-0.5">
                              <Check className="w-3 h-3" /> کپی شد
                            </span>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> کپی
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 4. Web Link */}
                  {resource.type === 'link' && resource.url && (
                    <div className="mt-2 w-full">
                      <a
                        href={resource.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/20 flex items-center justify-between text-xs font-bold transition-all"
                      >
                        <span className="truncate">{resource.url}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>
                  )}
                </div>

                {/* BOTTOM META INFO */}
                <div className="flex items-center justify-between pt-2 border-t border-stone-100 dark:border-white/5 text-[10px] text-stone-400">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(resource.createdAt).toLocaleDateString('fa-IR')}
                  </span>
                  {resource.type === 'document' && resource.content && (
                    <span>{resource.content.length} کاراکتر</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* FULL PAMPHLET READER MODAL */}
      {activeReaderResource && (
        <div className="fixed inset-0 z-50 modal-backdrop-blur flex items-center justify-center p-4">
          <div className="modal-card w-full max-w-2xl max-h-[85vh] p-6 rounded-2xl border border-stone-200 dark:border-white/15 shadow-2xl flex flex-col relative animate-scale-up">
            <div className="flex items-start justify-between pb-4 border-b border-stone-200 dark:border-white/10 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-stone-850 dark:text-white">
                    {activeReaderResource.title}
                  </h3>
                  <div className="flex items-center gap-2 text-xs text-stone-400 mt-0.5">
                    <span>{RESOURCE_TYPE_CONFIG[activeReaderResource.type]?.label}</span>
                    {activeReaderResource.author && <span>• نویسنده/منبع: {activeReaderResource.author}</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyContent(activeReaderResource.content || '', activeReaderResource.id)}
                  className="px-3 py-1.5 bg-stone-100 dark:bg-white/10 hover:bg-stone-200 text-stone-700 dark:text-stone-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedId === activeReaderResource.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      کپی شد
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      کپی متن
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveReaderResource(null)}
                  className="p-2 text-stone-400 hover:text-stone-700 dark:hover:text-white rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto py-4 text-xs md:text-sm text-stone-800 dark:text-stone-200 leading-loose whitespace-pre-wrap font-sans">
              {activeReaderResource.content}
            </div>

            <div className="pt-3 border-t border-stone-200 dark:border-white/10 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setActiveReaderResource(null)}
                className="px-4 py-2 bg-stone-850 dark:bg-white text-white dark:text-stone-900 font-bold rounded-xl text-xs cursor-pointer"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD RESOURCE MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 modal-backdrop-blur flex items-center justify-center p-4">
          <div className="modal-card w-full max-w-lg max-h-[90vh] p-6 rounded-2xl border border-stone-200 dark:border-white/15 shadow-2xl flex flex-col relative animate-scale-up">
            <button
              type="button"
              onClick={() => {
                if (isRecording) stopRecording();
                setIsAddModalOpen(false);
              }}
              className="absolute left-4 top-4 p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base font-black text-stone-850 dark:text-white mb-3">
              افزودن منبع و ضمیمه به مایند مپ
            </h3>

            {/* RESOURCE TYPE SELECTOR PILLS */}
            <div className="grid grid-cols-3 gap-2 mb-4 shrink-0">
              {(Object.keys(RESOURCE_TYPE_CONFIG) as MindMapResourceType[]).map((type) => {
                const config = RESOURCE_TYPE_CONFIG[type];
                const Icon = config.icon;
                const isSelected = formType === type;

                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setFormType(type)}
                    className={`p-2.5 rounded-xl text-xs font-bold flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? `${config.bgColor} ${config.color} ring-2 ring-purple-500/60 shadow-xs scale-102`
                        : 'bg-stone-100 dark:bg-white/5 text-stone-600 dark:text-stone-400 hover:bg-stone-200/60'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[11px]">{config.label.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>

            {/* FORM BODY */}
            <form onSubmit={handleSaveResource} className="space-y-4 overflow-y-auto pr-1 flex-1">
              {/* Target Selector */}
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  اتصال به کدام نود یا بخش؟ *
                </label>
                <select
                  value={formTargetNodeId}
                  onChange={(e) => setFormTargetNodeId(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-white/10 rounded-xl text-xs font-bold focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="root_map">کل نقشه ذهنی (عمومی)</option>
                  {mindMap.nodes.map(node => (
                    <option key={node.id} value={node.id}>
                      نود: {node.title} {node.id === selectedNodeId ? '(انتخاب شده)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  عنوان منبع / ویس / جزوه *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="مثلا: خلاصه فصل اول، ویس جلسه همفکری، تحلیل بازار..."
                  className="w-full px-3 py-2 bg-stone-100 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              {/* DYNAMIC FIELDS PER RESOURCE TYPE */}

              {/* 1. Voice Live Recording */}
              {formType === 'voice' && (
                <div className="p-4 rounded-xl bg-rose-500/5 border border-rose-500/20 space-y-3 text-center">
                  <div className="flex items-center justify-center gap-3">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer active:scale-95 transition-all"
                      >
                        <Mic className="w-4 h-4" />
                        {recordedAudioBlob ? 'ضبط مجدد ویس' : 'شروع ضبط زنده صدا'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="px-4 py-2.5 bg-stone-900 text-rose-400 rounded-xl text-xs font-bold flex items-center gap-2 shadow-md cursor-pointer animate-pulse"
                      >
                        <Radio className="w-4 h-4 text-rose-500" />
                        توقف ضبط ({formatTime(recordingTime)})
                      </button>
                    )}
                  </div>

                  {recordedAudioUrl && !isRecording && (
                    <div className="pt-2 flex flex-col items-center gap-2">
                      <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        صدا با مدت {formatTime(recordingTime)} با موفقیت ضبط شد.
                      </span>
                      <audio src={recordedAudioUrl} controls className="w-full h-8" />
                    </div>
                  )}

                  {/* Or upload audio file option */}
                  <div className="pt-2 border-t border-rose-500/20">
                    <label className="text-[11px] text-stone-500 dark:text-stone-400 block mb-1">
                      یا آدرس فایل صوتی / ویس ذخیره‌شده را وارد کنید:
                    </label>
                    <input
                      type="url"
                      value={formUrl}
                      onChange={(e) => setFormUrl(e.target.value)}
                      placeholder="https://.../voice.mp3"
                      className="w-full px-3 py-1.5 bg-white dark:bg-black/30 border border-stone-200 dark:border-white/10 rounded-xl text-xs text-left font-mono"
                    />
                  </div>
                </div>
              )}

              {/* 2. Music / Audio URL */}
              {formType === 'audio' && (
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                    لینک فایل صوتی یا موزیک (MP3 / Stream)
                  </label>
                  <input
                    type="url"
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="https://.../music.mp3"
                    className="w-full px-3 py-2 bg-stone-100 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs text-left font-mono focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}

              {/* 3. YouTube Link */}
              {formType === 'youtube' && (
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                    لینک ویدیوی یوتیوب (YouTube URL) *
                  </label>
                  <input
                    type="url"
                    required
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... یا https://youtu.be/..."
                    className="w-full px-3 py-2 bg-stone-100 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs text-left font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                  {formUrl && extractYouTubeId(formUrl) && (
                    <p className="text-[11px] text-emerald-500 font-bold mt-1">
                      ✅ شناسه ویدیو شناسایی شد و پلیر یوتیوب تعبیه خواهد شد.
                    </p>
                  )}
                </div>
              )}

              {/* 4. Document / Pamphlet / Description */}
              {(formType === 'document' || formType === 'note') && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                      نویسنده یا منبع جزوه (اختیاری)
                    </label>
                    <input
                      type="text"
                      value={formAuthor}
                      onChange={(e) => setFormAuthor(e.target.value)}
                      placeholder="مثلا: استاد دانشگاه، کتاب تفکر سریع و کند..."
                      className="w-full px-3 py-2 bg-stone-100 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                      متن جزوه، یادداشت و نکات کلیدی *
                    </label>
                    <textarea
                      required
                      rows={5}
                      value={formContent}
                      onChange={(e) => setFormContent(e.target.value)}
                      placeholder="نکات، جزوه، فرمول‌ها، خلاصه جلسات و توضیحات جامع را در اینجا بنویسید..."
                      className="w-full p-3 bg-stone-100 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                </>
              )}

              {/* 5. Web Link */}
              {formType === 'link' && (
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                    آدرس اینترنتی وب‌سایت (URL) *
                  </label>
                  <input
                    type="url"
                    required
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="https://example.com/article"
                    className="w-full px-3 py-2 bg-stone-100 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-xs text-left font-mono focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}

              {/* SUBMIT BUTTONS */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200 dark:border-white/10 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 bg-stone-200 dark:bg-white/10 hover:bg-stone-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-md"
                >
                  ذخیره منبع
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
