import React, { Component, useState, useRef, useEffect, useMemo } from 'react';
import { 
  Network, Plus, Trash2, Edit3, X, ZoomIn, ZoomOut, RotateCcw, 
  Sparkles, FolderPlus, Link2, Move, MousePointer, AlertCircle,
  Check, Unlink, CheckCircle2, Circle, CheckSquare, ListOrdered,
  Mic, Youtube, FileText, Music, BookOpen, Paperclip,
  Search, ArrowRight, LayoutGrid, Sliders, Eye, ChevronLeft, ChevronRight,
  Layers, Maximize2, ArrowLeft, Video, Globe, Copy, ExternalLink,
  Play, Pause, Square, Volume2, AlignLeft, ChevronDown, ChevronUp,
  Minimize2, Share2, Layers2
} from 'lucide-react';
import { MindMap as MindMapType, MindMapNode, MindMapResource, MindMapResourceType, MindMapConnection } from '../types';
import { saveMindMapAudio, getMindMapAudio } from '../utils/audioStorage';

interface MindMapProps {
  mindMaps: MindMapType[];
  onAddMindMap: (mindMap: Omit<MindMapType, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateMindMap: (mindMap: MindMapType) => void;
  onDeleteMindMap: (id: string) => void;
}

const COLOR_OPTIONS = [
  '#f1e05a', // Yellow (Subtopic 1)
  '#f0883e', // Orange (Subtopic 2)
  '#39c5bb', // Cyan / Turquoise (Subtopic 3)
  '#a371f7', // Purple / Violet (Subtopic 4)
  '#388bfd', // Modern Blue
  '#3fb950', // Emerald Green
  '#f778ba', // Pink Rose
  '#8b949e', // Steel Gray
];

// Helper: Extract YouTube video id
function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  return (match && /^[A-Za-z0-9_-]{11}$/.test(match[2])) ? match[2] : null;
}

// Helper to ensure nodes are acyclic, single-rooted, and resilient against any circular references
function sanitizeMindMapNodes(rawNodes: MindMapNode[]): MindMapNode[] {
  if (!rawNodes || rawNodes.length === 0) return [];

  // Deep clone to avoid in-place state mutation
  const cleanNodes: MindMapNode[] = rawNodes.map(n => ({ ...n }));

  // Find root: first node with parentId === null or index 0
  let rootIndex = cleanNodes.findIndex(n => n.parentId === null);
  if (rootIndex === -1) {
    rootIndex = 0;
    cleanNodes[0].parentId = null;
  }
  const rootId = cleanNodes[rootIndex].id;

  const allIds = new Set(cleanNodes.map(n => n.id));

  // Break cycles and ensure non-root nodes don't loop
  cleanNodes.forEach((node, idx) => {
    if (idx === rootIndex || node.id === rootId) {
      node.parentId = null;
      return;
    }

    if (!node.parentId || !allIds.has(node.parentId) || node.parentId === node.id) {
      // Orphan or invalid parent
      return;
    }

    // Walk up ancestry to detect any cycle
    let curr: MindMapNode | undefined = node;
    const path = new Set<string>([node.id]);
    let hasCycle = false;

    while (curr && curr.parentId) {
      if (path.has(curr.parentId)) {
        hasCycle = true;
        break;
      }
      path.add(curr.parentId);
      curr = cleanNodes.find(n => n.id === curr?.parentId);
    }

    if (hasCycle) {
      // Break cycle by resetting parent to root
      node.parentId = rootId;
    }
  });

  return cleanNodes;
}

// Cycle check logic: returns true if candidateChildId is already potentialAncestorId or a descendant of it
function isDescendantOf(nodes: MindMapNode[], candidateChildId: string, potentialAncestorId: string): boolean {
  if (!candidateChildId || !potentialAncestorId) return false;
  if (candidateChildId === potentialAncestorId) return true;

  let curr = nodes.find(n => n.id === candidateChildId);
  const seen = new Set<string>([candidateChildId]);

  while (curr && curr.parentId) {
    if (curr.parentId === potentialAncestorId) return true;
    if (seen.has(curr.parentId)) return false; // Cycle detected, break out safely
    seen.add(curr.parentId);
    curr = nodes.find(n => n.id === curr?.parentId);
  }

  return false;
}

// Smart connector anchor calculation for Mind Map capsule lines (Organic S-curves matching reference)
function getConnectorPath(
  parent: { x?: number; y?: number; isRoot?: boolean },
  node: { x?: number; y?: number }
): { path: string; sx: number; sy: number; tx: number; ty: number } {
  // Capsule dimensions: Root is wider, subnodes are sleek pills
  const pw = parent.isRoot ? 88 : 72;
  const cw = 72;

  const px = Number.isFinite(parent.x) ? (parent.x as number) : 700;
  const py = Number.isFinite(parent.y) ? (parent.y as number) : 400;
  const nx = Number.isFinite(node.x) ? (node.x as number) : 700;
  const ny = Number.isFinite(node.y) ? (node.y as number) : 400;

  const dx = nx - px;

  let sx: number, sy: number, tx: number, ty: number;
  let cx1: number, cy1: number, cx2: number, cy2: number;

  if (dx >= 0) {
    // Predominantly Right-side branch (classic horizontal Mind Map fan-out)
    sx = px + pw;
    sy = py;
    tx = nx - cw;
    ty = ny;
    const span = Math.max(45, tx - sx);
    cx1 = sx + span * 0.52;
    cy1 = sy;
    cx2 = tx - span * 0.52;
    cy2 = ty;
  } else {
    // Predominantly Left-side branch
    sx = px - pw;
    sy = py;
    tx = nx + cw;
    ty = ny;
    const span = Math.max(45, sx - tx);
    cx1 = sx - span * 0.52;
    cy1 = sy;
    cx2 = tx + span * 0.52;
    cy2 = ty;
  }

  const path = `M ${Math.round(sx)} ${Math.round(sy)} C ${Math.round(cx1)} ${Math.round(cy1)}, ${Math.round(cx2)} ${Math.round(cy2)}, ${Math.round(tx)} ${Math.round(ty)}`;
  return { path, sx, sy, tx, ty };
}

// Dotted arc curve calculation for cross-branch connections (like the "Connection" in the reference graphic)
function getCrossConnectionPath(
  source: { x?: number; y?: number },
  target: { x?: number; y?: number }
): { path: string; midX: number; midY: number } {
  const sx = Number.isFinite(source.x) ? (source.x as number) : 550;
  const sy = Number.isFinite(source.y) ? (source.y as number) : 250;
  const tx = Number.isFinite(target.x) ? (target.x as number) : 550;
  const ty = Number.isFinite(target.y) ? (target.y as number) : 250;

  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.sqrt(dx * dx + dy * dy);

  // Perpendicular curve arc
  const midX = (sx + tx) / 2;
  const midY = (sy + ty) / 2;
  const arcHeight = Math.min(65, Math.max(28, dist * 0.22));

  // Bow arc outward
  const safeDist = dist || 1;
  const cpX = midX + (dy / safeDist) * arcHeight;
  const cpY = midY - (dx / safeDist) * arcHeight;

  const safeCpX = Number.isFinite(cpX) ? Math.round(cpX) : Math.round(midX);
  const safeCpY = Number.isFinite(cpY) ? Math.round(cpY) : Math.round(midY);

  const path = `M ${Math.round(sx)} ${Math.round(sy)} Q ${safeCpX} ${safeCpY}, ${Math.round(tx)} ${Math.round(ty)}`;
  return { path, midX: safeCpX, midY: safeCpY };
}

// Calculate balanced two-sided Mind Map layout (radial / horizontal tree)
function calculateAutoLayout(rawNodes: MindMapNode[], canvasWidth = 1400, canvasHeight = 900): MindMapNode[] {
  if (!rawNodes || rawNodes.length === 0) return [];

  const nodes = sanitizeMindMapNodes(rawNodes);
  const root = nodes.find(n => n.parentId === null) || nodes[0];
  const nodeMap = new Map<string, MindMapNode>(nodes.map(n => [n.id, { ...n }]));

  // Auto-link any orphan nodes to the root ONLY in the layout representation
  nodes.forEach(n => {
    if (n.id !== root.id && (!n.parentId || !nodes.some(p => p.id === n.parentId))) {
      const nodeObj = nodeMap.get(n.id);
      if (nodeObj) nodeObj.parentId = root.id;
    }
  });

  const childrenMap = new Map<string, string[]>();
  nodeMap.forEach(n => {
    if (n.parentId && n.id !== root.id) {
      const list = childrenMap.get(n.parentId) || [];
      list.push(n.id);
      childrenMap.set(n.parentId, list);
    }
  });

  function getLeafCount(nodeId: string, visited = new Set<string>()): number {
    if (visited.has(nodeId)) return 1;
    visited.add(nodeId);
    const children = childrenMap.get(nodeId) || [];
    if (children.length === 0) return 1;
    return children.reduce((acc, cid) => acc + getLeafCount(cid, visited), 0);
  }

  const rootX = Math.round(canvasWidth / 2);
  const rootY = Math.round(canvasHeight / 2);
  const result: MindMapNode[] = [];

  // Position root in the center
  const rootObj = nodeMap.get(root.id) || root;
  result.push({
    ...rootObj,
    x: rootX,
    y: rootY,
    parentId: null
  });

  // Divide direct root children into right and left branches
  const directChildren = childrenMap.get(root.id) || [];
  const rightChildren = directChildren.filter((_, i) => i % 2 === 0);
  const leftChildren = directChildren.filter((_, i) => i % 2 === 1);

  const nodeHeight = 95;
  const levelSpacing = 270;

  function layoutSubtree(nodeId: string, currentX: number, topY: number, direction: 'right' | 'left', visited = new Set<string>()) {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);

    const node = nodeMap.get(nodeId);
    if (!node) return;

    const leaves = getLeafCount(nodeId);
    const totalHeight = leaves * nodeHeight;
    const centerY = topY + totalHeight / 2;

    result.push({
      ...node,
      x: Math.round(currentX),
      y: Math.round(centerY)
    });

    const children = childrenMap.get(nodeId) || [];
    let childTop = topY;
    const nextX = direction === 'right' ? currentX + levelSpacing : currentX - levelSpacing;

    children.forEach(cid => {
      const childLeaves = getLeafCount(cid);
      layoutSubtree(cid, nextX, childTop, direction, visited);
      childTop += childLeaves * nodeHeight;
    });
  }

  // Layout Right side
  const rightTotalLeaves = rightChildren.reduce((acc, cid) => acc + getLeafCount(cid), 0);
  let rightTop = rootY - (rightTotalLeaves * nodeHeight) / 2;
  rightChildren.forEach(cid => {
    const leaves = getLeafCount(cid);
    layoutSubtree(cid, rootX + levelSpacing, rightTop, 'right');
    rightTop += leaves * nodeHeight;
  });

  // Layout Left side
  const leftTotalLeaves = leftChildren.reduce((acc, cid) => acc + getLeafCount(cid), 0);
  let leftTop = rootY - (leftTotalLeaves * nodeHeight) / 2;
  leftChildren.forEach(cid => {
    const leaves = getLeafCount(cid);
    layoutSubtree(cid, rootX - levelSpacing, leftTop, 'left');
    leftTop += leaves * nodeHeight;
  });

  // Catch any remaining unpositioned nodes
  nodes.forEach(n => {
    if (!result.some(r => r.id === n.id)) {
      const unplaced = nodeMap.get(n.id) || n;
      result.push({
        ...unplaced,
        x: rootX + levelSpacing,
        y: rootY + 120
      });
    }
  });

  return result;
}

function MindMapContent({ mindMaps = [], onAddMindMap, onUpdateMindMap, onDeleteMindMap }: MindMapProps) {
  // Navigation: 'gallery' (Screen 1 - list of all maps) or 'canvas' (Screen 2 - 80% canvas + 20% resources with bottom toolbar)
  const [viewMode, setViewMode] = useState<'gallery' | 'canvas'>('gallery');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMindMapId, setSelectedMindMapId] = useState<string>(mindMaps[0]?.id || '');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // New Map Modal
  const [isNewMapModalOpen, setIsNewMapModalOpen] = useState(false);
  const [newMapTitle, setNewMapTitle] = useState('');
  const [newMapRootNodeTitle, setNewMapRootNodeTitle] = useState('');
  const [newMapColor, setNewMapColor] = useState('#69818D');

  // Delete Map Modal
  const [isDeleteMapModalOpen, setIsDeleteMapModalOpen] = useState(false);
  const [mapToDeleteId, setMapToDeleteId] = useState<string | null>(null);

  // Rename Map Modal
  const [isRenameMapModalOpen, setIsRenameMapModalOpen] = useState(false);
  const [renameMapTitle, setRenameMapTitle] = useState('');

  // Node editing state
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingNodeTitle, setEditingNodeTitle] = useState('');

  // Click to connect state
  const [isConnectMode, setIsConnectMode] = useState(false);
  const [connectSourceNodeId, setConnectSourceNodeId] = useState<string | null>(null);
  const [dragConnectingNodeId, setDragConnectingNodeId] = useState<string | null>(null);
  const [mouseCanvasPos, setMouseCanvasPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Canvas Viewport (Pan & Zoom)
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanningCanvas, setIsPanningCanvas] = useState(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const canvasRef = useRef<HTMLDivElement>(null);

  // Dragging node state
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [dragStartPos, setDragStartPos] = useState<{ mouseX: number; mouseY: number; nodeX: number; nodeY: number }>({
    mouseX: 0, mouseY: 0, nodeX: 0, nodeY: 0
  });

  // Resources state & 20% panel controls
  const [isResourcesPanelOpen, setIsResourcesPanelOpen] = useState(true);
  const [resourceFilter, setResourceFilter] = useState<'all' | MindMapResourceType>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'selected' | 'all_nodes_only' | 'map_only'>('all');
  
  // Accordion Expand/Collapse state: Set of resource IDs currently expanded
  // Defaults to empty set so cards start in collapsed state (as requested by user)
  const [expandedResourceIds, setExpandedResourceIds] = useState<Set<string>>(new Set());

  // Add Resource Modal state
  const [isAddResourceModalOpen, setIsAddResourceModalOpen] = useState(false);
  const [resourceFormType, setResourceFormType] = useState<MindMapResourceType>('link');
  const [resourceFormTitle, setResourceFormTitle] = useState('');
  const [resourceFormUrl, setResourceFormUrl] = useState('');
  const [resourceFormContent, setResourceFormContent] = useState('');
  const [resourceFormAuthor, setResourceFormAuthor] = useState('');
  
  // Target node attachment choice: 'all_nodes' | 'map' | specific nodeId
  const [resourceFormTarget, setResourceFormTarget] = useState<string>('all_nodes');

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<any>(null);

  // Audio Playback
  const [playingResourceId, setPlayingResourceId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Document / Pamphlet Reader Modal
  const [activeReadingResource, setActiveReadingResource] = useState<MindMapResource | null>(null);
  const [copiedResourceId, setCopiedResourceId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const activeMap = useMemo(() => {
    const rawMap = mindMaps.find(m => m.id === selectedMindMapId) || mindMaps[0] || null;
    if (!rawMap) return null;
    return {
      ...rawMap,
      nodes: sanitizeMindMapNodes(rawMap.nodes || [])
    };
  }, [mindMaps, selectedMindMapId]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Auto-heal any circular references or orphaned cycles in persisted mind map nodes to protect React rendering
  useEffect(() => {
    if (!activeMap || activeMap.nodes.length <= 1) return;
    const cleanNodes = sanitizeMindMapNodes(activeMap.nodes);
    const hasDiff = cleanNodes.some((n, i) => n.parentId !== activeMap.nodes[i]?.parentId);
    if (hasDiff) {
      onUpdateMindMap({
        ...activeMap,
        nodes: cleanNodes,
        updatedAt: new Date().toISOString()
      });
    }
  }, [activeMap?.id, activeMap?.nodes?.length]);

  // Sync Audio player on unmount
  useEffect(() => {
    if (!audioPlayerRef.current) {
      audioPlayerRef.current = new Audio();
      audioPlayerRef.current.onended = () => setPlayingResourceId(null);
      audioPlayerRef.current.onpause = () => setPlayingResourceId(null);
    }
    return () => {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
    };
  }, []);

  // Update target when selected node changes
  useEffect(() => {
    if (selectedNodeId) {
      setResourceFormTarget(selectedNodeId);
    }
  }, [selectedNodeId]);

  // Filtered mind maps for gallery search
  const filteredMindMaps = useMemo(() => {
    if (!searchQuery.trim()) return mindMaps;
    return mindMaps.filter(m => m.title.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [mindMaps, searchQuery]);

  // Selected node object
  const selectedNode = useMemo(() => {
    if (!activeMap || !selectedNodeId) return null;
    return activeMap.nodes.find(n => n.id === selectedNodeId) || null;
  }, [activeMap, selectedNodeId]);

  // Auto-layout nodes computation
  const layoutNodes = useMemo(() => {
    if (!activeMap) return [];
    return calculateAutoLayout(activeMap.nodes);
  }, [activeMap]);

  // Centralized list of all resources across map and nodes
  const allMapResources = useMemo(() => {
    if (!activeMap) return [];
    const mapRes = activeMap.resources || [];
    
    // Also include any resources on nodes that aren't yet in mapRes
    const existingIds = new Set(mapRes.map(r => r.id));
    const extraFromNodes: MindMapResource[] = [];
    activeMap.nodes.forEach(node => {
      if (node.resources) {
        node.resources.forEach(r => {
          if (!existingIds.has(r.id)) {
            existingIds.add(r.id);
            extraFromNodes.push({
              ...r,
              targetNodeId: r.targetNodeId || node.id
            });
          }
        });
      }
    });

    return [...mapRes, ...extraFromNodes];
  }, [activeMap]);

  // Resources list for 20% panel with filtering
  const currentPanelResources = useMemo(() => {
    if (!activeMap) return [];

    return allMapResources.filter(r => {
      // Type filter
      if (resourceFilter !== 'all' && r.type !== resourceFilter) return false;

      // Scope filter
      if (scopeFilter === 'selected' && selectedNodeId) {
        // Show resources assigned to this specific node OR to 'all_nodes'
        return r.targetNodeId === selectedNodeId || r.targetNodeId === 'all_nodes';
      }
      if (scopeFilter === 'all_nodes_only') {
        return r.targetNodeId === 'all_nodes';
      }
      if (scopeFilter === 'map_only') {
        return !r.targetNodeId || r.targetNodeId === 'map';
      }

      return true;
    });
  }, [allMapResources, resourceFilter, scopeFilter, selectedNodeId]);

  // Helper to count resources assigned to a specific node (including all_nodes)
  const getNodeResourceCount = (nodeId: string) => {
    return allMapResources.filter(r => r.targetNodeId === nodeId || r.targetNodeId === 'all_nodes').length;
  };

  // Toggle single card expand/collapse
  const toggleExpandResource = (id: string) => {
    setExpandedResourceIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Expand all cards in current view
  const handleExpandAll = () => {
    const allIds = currentPanelResources.map(r => r.id);
    setExpandedResourceIds(new Set(allIds));
    showToast('همه کارت‌های منابع باز شدند');
  };

  // Collapse all cards in current view
  const handleCollapseAll = () => {
    setExpandedResourceIds(new Set());
    showToast('همه کارت‌های منابع بسته شدند');
  };

  // Handle Create New Mind Map
  const handleCreateNewMapSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMapTitle.trim()) return;

    const rootTitle = newMapRootNodeTitle.trim() || newMapTitle.trim();
    const newRootNode: MindMapNode = {
      id: 'node_' + Date.now(),
      title: rootTitle,
      parentId: null,
      color: newMapColor,
      x: 550,
      y: 100,
      completed: false,
      resources: []
    };

    onAddMindMap({
      title: newMapTitle.trim(),
      nodes: [newRootNode],
      resources: []
    });

    setNewMapTitle('');
    setNewMapRootNodeTitle('');
    setIsNewMapModalOpen(false);
    showToast('نقشه ذهنی جدید با موفقیت ساخته شد');
  };

  // Node operations
  const handleToggleNodeComplete = (nodeId: string) => {
    if (!activeMap) return;
    const updatedNodes = activeMap.nodes.map(n => {
      if (n.id === nodeId) {
        return { ...n, completed: !n.completed };
      }
      return n;
    });
    onUpdateMindMap({
      ...activeMap,
      nodes: updatedNodes,
      updatedAt: new Date().toISOString()
    });
  };

  const handleAddChildNode = (parentId: string | null = null) => {
    if (!activeMap) return;
    const rootNode = activeMap.nodes.find(n => n.parentId === null) || activeMap.nodes[0];
    const effectiveParentId = parentId || selectedNodeId || rootNode?.id || null;
    const targetParent = effectiveParentId ? activeMap.nodes.find(n => n.id === effectiveParentId) : null;
    const parentX = targetParent?.x ?? 550;
    const parentY = targetParent?.y ?? 250;

    const siblings = activeMap.nodes.filter(n => n.parentId === effectiveParentId);
    const sibCount = siblings.length;

    let newX: number;
    let newY: number;

    if (!targetParent || targetParent.parentId === null) {
      // Branching directly off root: alternate right and left (classic Mind Map)
      const isRight = sibCount % 2 === 0;
      const verticalIndex = Math.floor(sibCount / 2);
      newX = parentX + (isRight ? 260 : -260);
      newY = parentY + (verticalIndex * 110) - (verticalIndex > 0 ? 30 : 0);
    } else {
      // Branching off sub-node: continue in the parent branch's direction
      const isParentRight = parentX >= (rootNode?.x ?? 550);
      newX = parentX + (isParentRight ? 240 : -240);
      newY = parentY + (sibCount * 90) - (sibCount > 0 ? 20 : 0);
    }

    const branchColors = ['#388bfd', '#3fb950', '#a371f7', '#f0883e', '#d29922', '#58a6ff', '#2ea043'];
    const assignedColor = targetParent?.color && targetParent.color !== '#69818D' 
      ? targetParent.color 
      : branchColors[activeMap.nodes.length % branchColors.length];

    const newNodeId = 'node_' + Date.now();
    const newNode: MindMapNode = {
      id: newNodeId,
      title: 'شاخه جدید',
      parentId: effectiveParentId,
      color: assignedColor,
      x: Math.round(newX),
      y: Math.round(newY),
      completed: false,
      resources: []
    };

    onUpdateMindMap({
      ...activeMap,
      nodes: [...activeMap.nodes, newNode],
      updatedAt: new Date().toISOString()
    });

    setSelectedNodeId(newNodeId);
    setEditingNodeId(newNodeId);
    setEditingNodeTitle('شاخه جدید');
    showToast('شاخه جدید متصل به نود اضافه شد');
  };

  const handleSaveNodeTitle = (nodeId: string) => {
    if (!activeMap) return;
    const trimmed = editingNodeTitle.trim() || 'شاخه';
    const updated = activeMap.nodes.map(n => n.id === nodeId ? { ...n, title: trimmed } : n);
    onUpdateMindMap({
      ...activeMap,
      nodes: updated,
      updatedAt: new Date().toISOString()
    });
    setEditingNodeId(null);
  };

  const handleSetNodeColor = (nodeId: string, color: string) => {
    if (!activeMap) return;
    const updated = activeMap.nodes.map(n => n.id === nodeId ? { ...n, color } : n);
    onUpdateMindMap({
      ...activeMap,
      nodes: updated,
      updatedAt: new Date().toISOString()
    });
  };

  const handleDeleteNode = (nodeId: string) => {
    if (!activeMap) return;
    const target = activeMap.nodes.find(n => n.id === nodeId);
    if (!target) return;
    if (target.parentId === null && activeMap.nodes.length <= 1) {
      showToast('حداقل یک نود باید در نقشه باقی بماند');
      return;
    }

    const idsToDelete = new Set<string>();
    function collectDescendants(id: string) {
      idsToDelete.add(id);
      activeMap!.nodes.filter(n => n.parentId === id).forEach(child => collectDescendants(child.id));
    }
    collectDescendants(nodeId);

    const updated = activeMap.nodes.filter(n => !idsToDelete.has(n.id));
    onUpdateMindMap({
      ...activeMap,
      nodes: updated,
      updatedAt: new Date().toISOString()
    });
    if (selectedNodeId && idsToDelete.has(selectedNodeId)) {
      setSelectedNodeId(null);
    }
    showToast('نود و زیرشاخه‌های آن حذف شدند');
  };

  const createOrNotifyCrossConnection = (fromId: string, toId: string) => {
    if (!activeMap) return;
    const existing = (activeMap.connections || []).find(
      c => (c.fromId === fromId && c.toId === toId) || (c.fromId === toId && c.toId === fromId)
    );
    if (existing) {
      showToast('این دو نود قبلاً متصل شده‌اند');
    } else {
      const newConnection: MindMapConnection = {
        id: 'conn_' + Date.now(),
        fromId,
        toId,
        label: 'اتصال'
      };
      onUpdateMindMap({
        ...activeMap,
        connections: [...(activeMap.connections || []), newConnection],
        updatedAt: new Date().toISOString()
      });
      showToast('اتصال متقاطع بین‌شاخه‌ای برقرار شد');
    }
  };

  const handleConnectNodes = (sourceId: string, targetId: string) => {
    if (!activeMap || sourceId === targetId) {
      setIsConnectMode(false);
      setConnectSourceNodeId(null);
      return;
    }

    const sourceNode = activeMap.nodes.find(n => n.id === sourceId);
    const targetNode = activeMap.nodes.find(n => n.id === targetId);
    if (!sourceNode || !targetNode) {
      setIsConnectMode(false);
      setConnectSourceNodeId(null);
      return;
    }

    const rootNode = activeMap.nodes.find(n => n.parentId === null) || activeMap.nodes[0];

    // Case 1: Target is root -> Source attaches to Target (Root cannot be child)
    if (targetNode.id === rootNode?.id) {
      if (sourceNode.parentId !== targetNode.id) {
        const updated = activeMap.nodes.map(n => n.id === sourceId ? { ...n, parentId: targetId } : n);
        onUpdateMindMap({
          ...activeMap,
          nodes: updated,
          updatedAt: new Date().toISOString()
        });
        showToast(`شاخه «${sourceNode.title}» به «${targetNode.title}» متصل شد`);
      } else {
        createOrNotifyCrossConnection(sourceId, targetId);
      }
    }
    // Case 2: Target is not root and attaching under source creates NO cycle
    else if (!isDescendantOf(activeMap.nodes, sourceId, targetId)) {
      if (targetNode.parentId !== sourceId) {
        const updated = activeMap.nodes.map(n => n.id === targetId ? { ...n, parentId: sourceId } : n);
        onUpdateMindMap({
          ...activeMap,
          nodes: updated,
          updatedAt: new Date().toISOString()
        });
        showToast(`شاخه «${targetNode.title}» به «${sourceNode.title}» متصل شد`);
      } else {
        createOrNotifyCrossConnection(sourceId, targetId);
      }
    }
    // Case 3: Reverse direction avoids cycle
    else if (sourceNode.id !== rootNode?.id && !isDescendantOf(activeMap.nodes, targetId, sourceId)) {
      if (sourceNode.parentId !== targetId) {
        const updated = activeMap.nodes.map(n => n.id === sourceId ? { ...n, parentId: targetId } : n);
        onUpdateMindMap({
          ...activeMap,
          nodes: updated,
          updatedAt: new Date().toISOString()
        });
        showToast(`شاخه «${sourceNode.title}» به «${targetNode.title}» متصل شد`);
      } else {
        createOrNotifyCrossConnection(sourceId, targetId);
      }
    }
    // Case 4: Cross-branch connection
    else {
      createOrNotifyCrossConnection(sourceId, targetId);
    }

    setIsConnectMode(false);
    setConnectSourceNodeId(null);
  };

  const handleDeleteConnection = (connId: string) => {
    if (!activeMap || !activeMap.connections) return;
    onUpdateMindMap({
      ...activeMap,
      connections: activeMap.connections.filter(c => c.id !== connId),
      updatedAt: new Date().toISOString()
    });
    showToast('اتصال متقاطع حذف شد');
  };

  const handleDisconnectNode = (nodeId: string) => {
    if (!activeMap) return;
    const updated = activeMap.nodes.map(n => n.id === nodeId ? { ...n, parentId: null } : n);
    onUpdateMindMap({
      ...activeMap,
      nodes: updated,
      updatedAt: new Date().toISOString()
    });
    showToast('اتصال والد قطع شد (نود مستقل شد)');
  };

  const handleResetAutoLayout = () => {
    if (!activeMap) return;
    const reordered = calculateAutoLayout(activeMap.nodes);
    onUpdateMindMap({
      ...activeMap,
      nodes: reordered,
      updatedAt: new Date().toISOString()
    });
    setPanOffset({ x: 0, y: 0 });
    setZoom(1);
    showToast('چیدمان خودکار با موفقیت اعمال شد');
  };

  // Canvas Pan Handlers
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.mindmap-node-pill') || 
        (e.target as HTMLElement).closest('.mindmap-toolbar') ||
        (e.target as HTMLElement).closest('.mindmap-resources-panel')) {
      return;
    }
    setIsPanningCanvas(true);
    setPanStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
  };

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    const offsetX = rect ? rect.left : 0;
    const offsetY = rect ? rect.top : 0;
    const canvasX = Math.round((e.clientX - offsetX - panOffset.x) / zoom);
    const canvasY = Math.round((e.clientY - offsetY - panOffset.y) / zoom);
    setMouseCanvasPos({ x: canvasX, y: canvasY });

    if (isPanningCanvas) {
      setPanOffset({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y
      });
    } else if (draggingNodeId && activeMap) {
      const dx = (e.clientX - dragStartPos.mouseX) / zoom;
      const dy = (e.clientY - dragStartPos.mouseY) / zoom;
      const newX = Math.round(dragStartPos.nodeX + dx);
      const newY = Math.round(dragStartPos.nodeY + dy);

      const updated = activeMap.nodes.map(n => n.id === draggingNodeId ? { ...n, x: newX, y: newY } : n);
      onUpdateMindMap({
        ...activeMap,
        nodes: updated
      });
    }
  };

  const handleCanvasMouseUp = () => {
    setIsPanningCanvas(false);
    setDraggingNodeId(null);
    if (dragConnectingNodeId) {
      setDragConnectingNodeId(null);
      setIsConnectMode(false);
      setConnectSourceNodeId(null);
    }
  };

  // Node Drag Start / Click Handlers
  const handleNodeMouseDown = (e: React.MouseEvent, node: MindMapNode) => {
    e.stopPropagation();
    if (isConnectMode) {
      if (!connectSourceNodeId) {
        setConnectSourceNodeId(node.id);
        showToast(`نود مبدأ «${node.title}» انتخاب شد. حالا روی نود مقصد کلیک کنید`);
      } else if (connectSourceNodeId === node.id) {
        setIsConnectMode(false);
        setConnectSourceNodeId(null);
        setDragConnectingNodeId(null);
        showToast('حالت اتصال لغو شد');
      } else {
        handleConnectNodes(connectSourceNodeId, node.id);
      }
      return;
    }

    setSelectedNodeId(node.id);
    setDraggingNodeId(node.id);
    setDragStartPos({
      mouseX: e.clientX,
      mouseY: e.clientY,
      nodeX: node.x ?? 700,
      nodeY: node.y ?? 400
    });
  };

  // Voice recording handlers
  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setRecordedBlob(audioBlob);
        const url = URL.createObjectURL(audioBlob);
        setRecordedAudioUrl(url);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds(sec => sec + 1);
      }, 1000);
    } catch (err) {
      console.error(err);
      showToast('دسترسی به میکروفون امکان‌پذیر نیست');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    }
  };

  // Add Resource Submit
  const handleAddResourceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMap || !resourceFormTitle.trim()) return;

    let finalUrl = resourceFormUrl.trim();

    // If voice recording
    if (resourceFormType === 'voice' && recordedBlob) {
      const voiceId = 'voice_' + Date.now();
      finalUrl = await saveMindMapAudio(voiceId, recordedBlob, resourceFormTitle.trim());
    }

    const newResource: MindMapResource = {
      id: 'res_' + Date.now(),
      type: resourceFormType,
      title: resourceFormTitle.trim(),
      url: finalUrl || undefined,
      content: resourceFormContent.trim() || undefined,
      author: resourceFormAuthor.trim() || undefined,
      duration: resourceFormType === 'voice' ? recordingSeconds : undefined,
      targetNodeId: resourceFormTarget,
      createdAt: new Date().toISOString()
    };

    // Save to map resources centrally
    const updatedMapResources = [...allMapResources, newResource];
    onUpdateMindMap({
      ...activeMap,
      resources: updatedMapResources,
      updatedAt: new Date().toISOString()
    });

    // Also auto-expand newly added resource
    setExpandedResourceIds(prev => new Set([...prev, newResource.id]));

    const targetLabel = resourceFormTarget === 'all_nodes' 
      ? 'همه نودها' 
      : resourceFormTarget === 'map' 
        ? 'کل نقشه' 
        : activeMap.nodes.find(n => n.id === resourceFormTarget)?.title || 'نود انتخابی';

    showToast(`منبع با اتصال به «${targetLabel}» ذخیره شد`);

    // Reset Form
    setResourceFormTitle('');
    setResourceFormUrl('');
    setResourceFormContent('');
    setResourceFormAuthor('');
    setRecordedBlob(null);
    setRecordedAudioUrl(null);
    setRecordingSeconds(0);
    setIsAddResourceModalOpen(false);
  };

  // Re-assign resource target (change to 'all_nodes', 'map', or specific nodeId)
  const handleChangeResourceTarget = (resourceId: string, newTarget: string) => {
    if (!activeMap) return;

    const updatedMapResources = allMapResources.map(r => {
      if (r.id === resourceId) {
        return { ...r, targetNodeId: newTarget };
      }
      return r;
    });

    onUpdateMindMap({
      ...activeMap,
      resources: updatedMapResources,
      updatedAt: new Date().toISOString()
    });

    const targetLabel = newTarget === 'all_nodes' 
      ? 'همه نودها' 
      : newTarget === 'map' 
        ? 'کل نقشه' 
        : activeMap.nodes.find(n => n.id === newTarget)?.title || 'نود انتخابی';

    showToast(`اتصال منبع به «${targetLabel}» تغییر یافت`);
  };

  // Delete resource
  const handleDeleteResource = (resourceId: string) => {
    if (!activeMap) return;

    const updatedMapResources = allMapResources.filter(r => r.id !== resourceId);
    
    // Also remove from any node.resources if legacy
    const updatedNodes = activeMap.nodes.map(n => ({
      ...n,
      resources: (n.resources || []).filter(r => r.id !== resourceId)
    }));

    onUpdateMindMap({
      ...activeMap,
      nodes: updatedNodes,
      resources: updatedMapResources,
      updatedAt: new Date().toISOString()
    });

    setExpandedResourceIds(prev => {
      const next = new Set(prev);
      next.delete(resourceId);
      return next;
    });

    showToast('منبع حذف شد');
  };

  const handleTogglePlayAudio = (resource: MindMapResource) => {
    if (!audioPlayerRef.current || !resource.url) return;

    if (playingResourceId === resource.id) {
      audioPlayerRef.current.pause();
      setPlayingResourceId(null);
    } else {
      audioPlayerRef.current.src = resource.url;
      audioPlayerRef.current.play();
      setPlayingResourceId(resource.id);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedResourceId(id);
    showToast('لینک کپی شد');
    setTimeout(() => setCopiedResourceId(null), 2000);
  };

  // Helper: Get label and styling for resource target attachment
  const getResourceTargetBadge = (targetNodeId?: string) => {
    if (!targetNodeId || targetNodeId === 'map') {
      return {
        label: 'کل نقشه',
        icon: Globe,
        color: 'text-[#AFB3B7]',
        bgColor: 'bg-[#2D4A53]/30',
        borderColor: 'border-[#2D4A53]'
      };
    }
    if (targetNodeId === 'all_nodes') {
      return {
        label: 'همه نودها (سراسری)',
        icon: Layers2,
        color: 'text-amber-400',
        bgColor: 'bg-amber-500/10',
        borderColor: 'border-amber-500/30'
      };
    }
    const node = activeMap?.nodes.find(n => n.id === targetNodeId);
    return {
      label: node ? `نود: ${node.title}` : 'نود خاص',
      icon: Paperclip,
      color: 'text-[#69818D]',
      bgColor: 'bg-[#2D4A53]/50',
      borderColor: 'border-[#69818D]/40'
    };
  };

  return (
    <div className="space-y-6 pb-12 animate-fade-in" id="mindmap-tab-container">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#132E35] text-[#F0F4F8] px-4 py-3 rounded-2xl shadow-2xl border border-[#2D4A53] text-xs font-bold flex items-center gap-2 animate-bounce">
          <AlertCircle className="w-4 h-4 text-[#69818D] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* =========================================================================
         SCREEN 1: ALL MIND MAPS GALLERY VIEW
         ========================================================================= */}
      {viewMode === 'gallery' ? (
        <div className="space-y-6">
          {/* Gallery Top Header */}
          <div className="glass-card p-6 rounded-2xl border border-[#2D4A53]/70 bg-[#132E35]/85 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl md:text-2xl font-black text-[#F0F4F8] flex items-center gap-2.5">
                <div className="p-2 bg-[#2D4A53]/40 text-[#69818D] rounded-xl border border-[#69818D]/30">
                  <Network className="w-6 h-6 text-[#69818D]" />
                </div>
                <span>نقشه‌های ذهنی و طرح‌ریزی مسیر (Mind Maps)</span>
              </h2>
              <p className="text-xs text-[#AFB3B7] mt-1.5">
                برای باز شدن کامل بوم طراحی، نقشه مورد نظر خود را انتخاب کنید یا یک نقشه جدید بسازید.
              </p>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <div className="relative">
                <Search className="w-4 h-4 text-[#69818D] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="جستجو در نقشه‌ها..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pr-9 pl-4 py-2 bg-[#0D1F23]/80 border border-[#2D4A53] text-[#AFB3B7] placeholder-[#5A636A] rounded-xl text-xs focus:outline-none focus:border-[#69818D]"
                />
              </div>

              <button
                onClick={() => setIsNewMapModalOpen(true)}
                className="px-4 py-2.5 bg-gradient-to-r from-[#2D4A53] to-[#69818D] hover:from-[#375C67] hover:to-[#7994A2] text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer active:scale-95"
              >
                <FolderPlus className="w-4 h-4" />
                <span>ایجاد نقشه جدید</span>
              </button>
            </div>
          </div>

          {/* Grid of Mind Maps Cards */}
          {filteredMindMaps.length === 0 ? (
            <div className="glass-card p-12 text-center rounded-2xl border border-dashed border-[#2D4A53] bg-[#132E35]/60">
              <Network className="w-12 h-12 text-[#69818D] mx-auto mb-3 opacity-60" />
              <h3 className="text-base font-bold text-[#F0F4F8]">هیچ نقشه ذهنی یافت نشد</h3>
              <p className="text-xs text-[#AFB3B7] mt-1">اولین نقشه ذهنی خود را بسازید تا وارد بوم طراحی و مدیریت منابع شوید.</p>
              <button
                onClick={() => setIsNewMapModalOpen(true)}
                className="mt-4 px-4 py-2 bg-gradient-to-r from-[#2D4A53] to-[#69818D] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <Plus className="w-4 h-4" />
                ایجاد نقشه جدید
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredMindMaps.map((map) => {
                const totalNodes = map.nodes?.length || 0;
                const completedNodes = map.nodes?.filter(n => n.completed).length || 0;
                const progressPct = totalNodes > 0 ? Math.round((completedNodes / totalNodes) * 100) : 0;
                const rootNode = map.nodes?.find(n => n.parentId === null) || map.nodes?.[0];
                const totalResources = (map.resources?.length || 0) + map.nodes?.reduce((sum, n) => sum + (n.resources?.length || 0), 0);

                return (
                  <div
                    key={map.id}
                    onClick={() => {
                      setSelectedMindMapId(map.id);
                      setSelectedNodeId(null);
                      setViewMode('canvas');
                    }}
                    className="glass-card rounded-2xl border border-[#2D4A53]/70 bg-[#132E35]/90 hover:border-[#69818D] p-5 flex flex-col justify-between transition-all duration-200 hover:shadow-2xl group cursor-pointer relative overflow-hidden"
                  >
                    <div className="space-y-4">
                      {/* Top Header of Card */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div 
                            className="w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-md border border-[#2D4A53]"
                            style={{ backgroundColor: rootNode?.color || '#2D4A53' }}
                          >
                            <Network className="w-5 h-5 text-white" />
                          </div>
                          <div>
                            <h3 className="text-sm font-black text-[#F0F4F8] group-hover:text-[#69818D] transition-colors">
                              {map.title}
                            </h3>
                            <div className="text-[10px] text-[#AFB3B7] mt-0.5 font-mono">
                              {map.createdAt ? new Date(map.createdAt).toLocaleDateString('fa-IR') : 'به‌روزرسانی اخیر'}
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setMapToDeleteId(map.id);
                            setIsDeleteMapModalOpen(true);
                          }}
                          className="p-1.5 text-[#5A636A] hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                          title="حذف این نقشه"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Progress Bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[11px] text-[#AFB3B7] font-medium">پیشرفت گام‌ها</span>
                          <span className="font-mono font-bold text-[#69818D] text-xs">{progressPct}%</span>
                        </div>
                        <div className="w-full bg-[#0D1F23] rounded-full h-2 overflow-hidden border border-[#2D4A53]">
                          <div
                            className="bg-gradient-to-r from-[#2D4A53] to-[#69818D] h-full rounded-full transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Badges: Nodes & Resources */}
                      <div className="flex items-center justify-between text-xs pt-2 border-t border-[#2D4A53]/50">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-[#AFB3B7] px-2 py-0.5 rounded-lg bg-[#0D1F23] border border-[#2D4A53]">
                            {totalNodes} نود
                          </span>
                          <span className="text-[11px] font-bold text-[#69818D] px-2 py-0.5 rounded-lg bg-[#2D4A53]/30 border border-[#69818D]/30 flex items-center gap-1">
                            <Paperclip className="w-3 h-3" />
                            {totalResources} منبع
                          </span>
                        </div>

                        {/* Node colors snippet */}
                        <div className="flex -space-x-1 space-x-reverse">
                          {map.nodes?.slice(0, 4).map((n, i) => (
                            <div 
                              key={i} 
                              className="w-3.5 h-3.5 rounded-full ring-2 ring-[#132E35]" 
                              style={{ backgroundColor: n.color || '#69818D' }} 
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Enter Canvas Button */}
                    <div className="pt-4 mt-3">
                      <button
                        type="button"
                        className="w-full py-2.5 px-4 bg-[#2D4A53]/40 hover:bg-gradient-to-r hover:from-[#2D4A53] hover:to-[#69818D] text-[#AFB3B7] hover:text-white rounded-xl text-xs font-bold transition-all duration-200 flex items-center justify-center gap-2 border border-[#2D4A53] cursor-pointer shadow-sm"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>ورود به بوم نقشه</span>
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Add New Map Quick Card in Grid */}
              <button
                onClick={() => setIsNewMapModalOpen(true)}
                className="glass-card rounded-2xl border-2 border-dashed border-[#2D4A53] hover:border-[#69818D] bg-[#132E35]/40 p-6 flex flex-col items-center justify-center gap-3 transition-all duration-200 text-[#AFB3B7] hover:text-white cursor-pointer min-h-[220px]"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#2D4A53]/50 flex items-center justify-center text-[#69818D] shadow-sm border border-[#2D4A53]">
                  <Plus className="w-6 h-6" />
                </div>
                <div className="text-center">
                  <div className="text-sm font-bold text-[#F0F4F8]">ایجاد نقشه ذهنی جدید</div>
                  <div className="text-[11px] text-[#5A636A] mt-1">با بوم ۸۰٪ و پنل ۲۰٪ چندرسانه‌ای</div>
                </div>
              </button>
            </div>
          )}
        </div>
      ) : (
        /* =========================================================================
           SCREEN 2: FULL WORKSPACE CANVAS (80% Mind Map Canvas + 20% Resources)
           With Bottom Docked Toolbar
           ========================================================================= */
        <div className="space-y-3">
          {/* Top Breadcrumb Bar */}
          <div className="glass-card px-4 py-2.5 rounded-2xl border border-[#2D4A53]/70 bg-[#132E35]/90 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  setViewMode('gallery');
                  setSelectedNodeId(null);
                }}
                className="px-3.5 py-1.5 glass-btn rounded-xl text-xs font-bold flex items-center gap-1.5 hover:text-white transition-all cursor-pointer"
                title="بازگشت به گالری و لیست نقشه‌ها"
              >
                <ArrowRight className="w-4 h-4 text-[#69818D]" />
                <span>لیست نقشه‌ها</span>
              </button>

              <div className="h-4 w-px bg-[#2D4A53]" />

              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-[#F0F4F8] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#69818D]" />
                  {activeMap?.title || 'نقشه ذهنی'}
                </span>

                <button
                  onClick={() => {
                    if (activeMap) {
                      setRenameMapTitle(activeMap.title);
                      setIsRenameMapModalOpen(true);
                    }
                  }}
                  className="p-1 text-[#5A636A] hover:text-[#AFB3B7] cursor-pointer"
                  title="ویرایش نام نقشه"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick stats & toggle resources panel */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#AFB3B7] bg-[#0D1F23] px-2.5 py-1 rounded-lg border border-[#2D4A53] hidden sm:inline-block font-mono">
                {activeMap?.nodes.length || 0} نود | {allMapResources.length} منبع
              </span>

              <button
                onClick={() => setIsResourcesPanelOpen(!isResourcesPanelOpen)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  isResourcesPanelOpen
                    ? 'bg-gradient-to-r from-[#2D4A53] to-[#69818D] text-white shadow-sm'
                    : 'glass-btn text-[#AFB3B7]'
                }`}
                title="نمایش یا پنهان‌سازی پنل ۲۰٪ منابع"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>پنل منابع (۲۰٪)</span>
              </button>
            </div>
          </div>

          {/* MAIN CANVAS CONTAINER: 80% MIND MAP + 20% RESOURCES */}
          <div 
            ref={canvasRef}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            className="relative w-full h-[calc(100vh-140px)] min-h-[660px] rounded-2xl border border-[#21262d] bg-[#0a0c10] overflow-hidden flex flex-col lg:flex-row select-none shadow-2xl"
          >
            {/* ===================================================================
               PART 1: 80% MIND MAP CANVAS
               =================================================================== */}
            <div className={`${isResourcesPanelOpen ? 'w-full lg:w-[80%]' : 'w-full'} h-full relative overflow-hidden flex flex-col`}>
              
              {/* Background Canvas Grid Pattern - Modern Engineering Blueprint */}
              <div 
                className="absolute inset-0 pointer-events-none opacity-40"
                style={{
                  backgroundImage: 'radial-gradient(#21262d 1.5px, transparent 1.5px)',
                  backgroundSize: '22px 22px',
                  backgroundPosition: `${panOffset.x}px ${panOffset.y}px`
                }}
              />

              {/* Transformable Canvas Group */}
              <div 
                className="w-full h-full relative cursor-grab active:cursor-grabbing"
                style={{
                  transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`,
                  transformOrigin: 'top left',
                  transition: isPanningCanvas || draggingNodeId ? 'none' : 'transform 0.1s ease-out'
                }}
              >
                {/* SVG Connecting Curves between Nodes */}
                <svg className="absolute inset-0 w-[4000px] h-[4000px] pointer-events-none overflow-visible">
                  <defs>
                    <linearGradient id="curveGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#1f6feb" stopOpacity="0.8" />
                      <stop offset="100%" stopColor="#388bfd" stopOpacity="0.8" />
                    </linearGradient>
                    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                      <feGaussianBlur stdDeviation="2" result="blur" />
                      <feComposite in="SourceGraphic" in2="blur" operator="over" />
                    </filter>
                  </defs>

                  {activeMap?.nodes.map((node) => {
                    if (!node.parentId) return null;
                    const parent = activeMap.nodes.find(n => n.id === node.parentId);
                    if (!parent) return null;

                    const isParentRoot = parent.parentId === null;
                    const { path: pathData, sx, sy, tx, ty } = getConnectorPath(
                      { x: parent.x, y: parent.y, isRoot: isParentRoot },
                      { x: node.x, y: node.y }
                    );

                    const strokeColor = node.color || '#388bfd';
                    const isSelectedEdge = selectedNodeId === node.id || selectedNodeId === parent.id;

                    return (
                      <g key={`edge-${parent.id}-${node.id}`} className="transition-all duration-150">
                        {/* Soft Outer Ambient Glow Line */}
                        <path
                          d={pathData}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={isSelectedEdge ? "9" : "7"}
                          strokeOpacity={isSelectedEdge ? "0.35" : "0.22"}
                          strokeLinecap="round"
                        />
                        {/* Main Crisp Organic Mind Map Synapse Branch */}
                        <path
                          d={pathData}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={isSelectedEdge ? "4.0" : "3.2"}
                          strokeOpacity={node.completed ? "0.6" : "1.0"}
                          strokeLinecap="round"
                        />
                      </g>
                    );
                  })}

                  {/* Live interactive connecting wire while in Connect Mode */}
                  {isConnectMode && connectSourceNodeId && (() => {
                    const srcNode = activeMap?.nodes.find(n => n.id === connectSourceNodeId);
                    if (!srcNode) return null;
                    const sx = srcNode.x ?? 550;
                    const sy = srcNode.y ?? 250;
                    const tx = mouseCanvasPos.x;
                    const ty = mouseCanvasPos.y;
                    const livePath = `M ${sx} ${sy} C ${sx + (tx - sx) * 0.5} ${sy}, ${tx - (tx - sx) * 0.5} ${ty}, ${tx} ${ty}`;
                    return (
                      <g>
                        <path
                          d={livePath}
                          fill="none"
                          stroke="#388bfd"
                          strokeWidth="3"
                          strokeDasharray="6,4"
                          strokeOpacity="0.85"
                        />
                        <circle cx={tx} cy={ty} r="5" fill="#388bfd" stroke="#ffffff" strokeWidth="2" />
                      </g>
                    );
                  })()}

                  {/* Cross-Branch Dotted Arcs (Connections between separate subtopics) */}
                  {activeMap?.connections?.map((conn) => {
                    const src = activeMap.nodes.find(n => n.id === conn.fromId);
                    const tgt = activeMap.nodes.find(n => n.id === conn.toId);
                    if (!src || !tgt) return null;

                    const { path, midX, midY } = getCrossConnectionPath(
                      { x: src.x, y: src.y },
                      { x: tgt.x, y: tgt.y }
                    );

                    return (
                      <g key={`cross-${conn.id}`} className="group cursor-pointer">
                        {/* Glow / Hit area */}
                        <path
                          d={path}
                          fill="none"
                          stroke="#388bfd"
                          strokeWidth="12"
                          strokeOpacity="0.0"
                          className="hover:stroke-opacity-20 transition-all pointer-events-auto"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm('آیا مایل به حذف این اتصال هستید؟')) {
                              handleDeleteConnection(conn.id);
                            }
                          }}
                        />
                        {/* Elegant Dotted Arc Curve */}
                        <path
                          d={path}
                          fill="none"
                          stroke="#8b949e"
                          strokeWidth="2.2"
                          strokeDasharray="4,4"
                          strokeOpacity="0.85"
                          className="group-hover:stroke-[#388bfd] group-hover:stroke-width-[3] transition-all"
                        />
                        {/* Midpoint "Connection" Pill Badge - Pure Native SVG (Resilient across Electron & Web) */}
                        <g
                          transform={`translate(${midX}, ${midY})`}
                          className="cursor-pointer group pointer-events-auto"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (window.confirm('آیا مایل به حذف این اتصال هستید؟')) {
                              handleDeleteConnection(conn.id);
                            }
                          }}
                        >
                          <rect
                            x="-28"
                            y="-11"
                            width="56"
                            height="22"
                            rx="11"
                            fill="#161b22"
                            stroke="#30363d"
                            strokeWidth="1.5"
                            className="hover:stroke-[#388bfd] hover:fill-[#21262d] transition-all"
                          />
                          <text
                            x="0"
                            y="4"
                            textAnchor="middle"
                            fill="#c9d1d9"
                            fontSize="10"
                            fontWeight="bold"
                            className="pointer-events-none select-none"
                          >
                            {conn.label || 'اتصال'}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </svg>

                {/* Nodes rendering on Canvas: Stadium / Pill Design */}
                {activeMap?.nodes.map((node) => {
                  const isSelected = selectedNodeId === node.id;
                  const isRoot = node.parentId === null;
                  const nodeResourcesCount = getNodeResourceCount(node.id);
                  const nodeColor = node.color || (isRoot ? '#1f6feb' : '#388bfd');

                  return (
                    <div
                      key={node.id}
                      onMouseDown={(e) => handleNodeMouseDown(e, node)}
                      onMouseUp={(e) => {
                        e.stopPropagation();
                        if (dragConnectingNodeId && dragConnectingNodeId !== node.id) {
                          handleConnectNodes(dragConnectingNodeId, node.id);
                        }
                      }}
                      className={`mindmap-node-pill group absolute cursor-pointer select-none transition-all rounded-full flex items-center justify-between gap-2 shadow-lg ${
                        isRoot
                          ? 'px-6 py-3.5 z-20'
                          : 'px-4 py-2 z-10'
                      } ${
                        connectSourceNodeId === node.id
                          ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#0a0c10] scale-[1.06] z-40 shadow-2xl animate-pulse'
                          : isSelected 
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0a0c10] scale-[1.05] z-30 shadow-2xl' 
                            : 'hover:scale-[1.02]'
                      }`}
                      style={{
                        left: `${node.x ?? 700}px`,
                        top: `${node.y ?? 400}px`,
                        transform: 'translate(-50%, -50%)',
                        minWidth: isRoot ? '175px' : '140px',
                        backgroundColor: '#161b22',
                        border: isRoot ? '2.5px solid #388bfd' : `2px solid ${nodeColor}`,
                        boxShadow: isRoot 
                          ? '0 0 25px rgba(56,139,253,0.35)' 
                          : isSelected 
                            ? `0 0 20px ${nodeColor}66` 
                            : `0 4px 14px rgba(0,0,0,0.5)`,
                        color: '#f0f3f6'
                      }}
                    >
                      {/* Interactive Connection Ports (Right & Left) - Click or Drag to connect */}
                      <div
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          setDragConnectingNodeId(node.id);
                          setConnectSourceNodeId(node.id);
                          setIsConnectMode(true);
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isConnectMode && connectSourceNodeId) {
                            if (connectSourceNodeId === node.id) {
                              setIsConnectMode(false);
                              setConnectSourceNodeId(null);
                              setDragConnectingNodeId(null);
                              showToast('حالت اتصال لغو شد');
                            } else {
                              handleConnectNodes(connectSourceNodeId, node.id);
                            }
                          } else {
                            setIsConnectMode(true);
                            setConnectSourceNodeId(node.id);
                            showToast(`نود مبدأ «${node.title}» انتخاب شد. حالا روی نود مقصد کلیک کنید`);
                          }
                        }}
                        className={`absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#161b22] border-2 ${
                          isConnectMode && connectSourceNodeId === node.id ? 'border-amber-400 bg-amber-400 animate-pulse' : 'border-[#388bfd]'
                        } hover:bg-[#388bfd] hover:scale-125 transition-all flex items-center justify-center cursor-pointer shadow-md z-30 ${
                          isConnectMode ? 'opacity-100 ring-2 ring-amber-400/50' : 'opacity-70 group-hover:opacity-100'
                        }`}
                        title="کلیک یا درگ برای اتصال سیناپسی"
                      >
                        <div className="w-1.5 h-1.5 rounded-full bg-white pointer-events-none" />
                      </div>

                      <div
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          setDragConnectingNodeId(node.id);
                          setConnectSourceNodeId(node.id);
                          setIsConnectMode(true);
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isConnectMode && connectSourceNodeId) {
                            if (connectSourceNodeId === node.id) {
                              setIsConnectMode(false);
                              setConnectSourceNodeId(null);
                              setDragConnectingNodeId(null);
                              showToast('حالت اتصال لغو شد');
                            } else {
                              handleConnectNodes(connectSourceNodeId, node.id);
                            }
                          } else {
                            setIsConnectMode(true);
                            setConnectSourceNodeId(node.id);
                            showToast(`نود مبدأ «${node.title}» انتخاب شد. حالا روی نود مقصد کلیک کنید`);
                          }
                        }}
                        className={`absolute -left-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#161b22] border-2 ${
                          isConnectMode && connectSourceNodeId === node.id ? 'border-amber-400 bg-amber-400 animate-pulse' : 'border-[#388bfd]'
                        } hover:bg-[#388bfd] hover:scale-125 transition-all flex items-center justify-center cursor-pointer shadow-md z-30 ${
                          isConnectMode ? 'opacity-100 ring-2 ring-amber-400/50' : 'opacity-70 group-hover:opacity-100'
                        }`}
                        title="کلیک یا درگ برای اتصال سیناپسی"
                      >
                        <div className="w-1.5 h-1.5 rounded-full bg-white pointer-events-none" />
                      </div>

                      {/* Left Side: Completion Toggle or Root Indicator */}
                      {!isRoot ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleNodeComplete(node.id);
                          }}
                          className={`p-0.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                            node.completed ? 'text-emerald-400' : 'text-[#8b949e] hover:text-white'
                          }`}
                          title={node.completed ? 'تکمیل‌شده' : 'علامت به عنوان تکمیل'}
                        >
                          {node.completed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                        </button>
                      ) : (
                        <span 
                          className="w-2.5 h-2.5 rounded-full shrink-0 shadow-[0_0_8px_#388bfd]" 
                          style={{ backgroundColor: '#388bfd' }} 
                        />
                      )}

                      {/* Center: Title / Editing Input */}
                      <div className="flex-1 text-center min-w-[70px] px-1">
                        {editingNodeId === node.id ? (
                          <input
                            autoFocus
                            type="text"
                            value={editingNodeTitle}
                            onChange={(e) => setEditingNodeTitle(e.target.value)}
                            onBlur={() => handleSaveNodeTitle(node.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveNodeTitle(node.id);
                              if (e.key === 'Escape') setEditingNodeId(null);
                            }}
                            className="w-full bg-[#0d1117] border border-[#388bfd] text-xs font-bold text-[#f0f3f6] px-2 py-0.5 rounded-full text-center focus:outline-none"
                          />
                        ) : (
                          <span 
                            onDoubleClick={() => {
                              setEditingNodeId(node.id);
                              setEditingNodeTitle(node.title);
                            }}
                            className={`block truncate ${
                              isRoot ? 'text-[14px] font-black tracking-wide' : 'text-[12.5px] font-bold'
                            } ${node.completed ? 'line-through text-[#6e7681]' : 'text-[#f0f3f6]'}`}
                            title={node.title}
                          >
                            {node.title}
                          </span>
                        )}
                      </div>

                      {/* Right Side: Resources count or color badge */}
                      <div className="flex items-center gap-1 shrink-0">
                        {nodeResourcesCount > 0 && (
                          <span 
                            className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-[#21262d] text-[#58a6ff] border border-[#30363d] flex items-center gap-0.5"
                            title={`${nodeResourcesCount} منبع متصل`}
                          >
                            <Paperclip className="w-2.5 h-2.5" />
                            {nodeResourcesCount}
                          </span>
                        )}

                        {!isRoot && (
                          <span 
                            className="w-2 h-2 rounded-full shadow-sm" 
                            style={{ backgroundColor: nodeColor }} 
                          />
                        )}
                      </div>

                      {/* Hover Sprout Quick '+' Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddChildNode(node.id);
                        }}
                        className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#1f6feb] hover:bg-[#388bfd] text-white border-2 border-[#161b22] opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center cursor-pointer shadow-md hover:scale-125 z-40"
                        title="افزودن زیرشاخه به این نود (+)"
                      >
                        <Plus className="w-3 h-3 stroke-[3]" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Mode overlay indicator when Connect Mode is active */}
              {isConnectMode && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 px-4 py-2 bg-[#161b22] border border-amber-400/60 rounded-full text-xs font-bold text-amber-300 shadow-xl flex items-center gap-2 animate-pulse">
                  <Link2 className="w-4 h-4 text-amber-400" />
                  <span>حالت اتصال: روی نود مبدأ و سپس نود مقصد کلیک کنید</span>
                  <button 
                    onClick={() => {
                      setIsConnectMode(false);
                      setConnectSourceNodeId(null);
                    }}
                    className="p-1 hover:bg-[#21262d] rounded-full cursor-pointer mr-2 text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Floating Vertical Toolbar Beside Resources Panel (Left Edge of Canvas) */}
              <div className="mindmap-vertical-toolbar absolute top-6 left-6 z-30 flex flex-col items-center gap-2 p-2 bg-[#161b22]/95 backdrop-blur-xl border border-[#30363d] rounded-2xl shadow-2xl">
                {/* 1. Add New Sub-node / Node */}
                <button
                  type="button"
                  onClick={() => handleAddChildNode(selectedNodeId || null)}
                  className="w-9 h-9 bg-[#1f6feb] hover:bg-[#388bfd] text-white rounded-xl flex items-center justify-center shadow-[0_0_12px_rgba(56,139,253,0.35)] active:scale-95 transition-all cursor-pointer"
                  title="افزودن شاخه / نود جدید"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </button>

                {/* 2. Connect Mode Button */}
                <button
                  type="button"
                  onClick={() => {
                    setIsConnectMode(!isConnectMode);
                    setConnectSourceNodeId(null);
                  }}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer transition-all border ${
                    isConnectMode
                      ? 'bg-amber-500/20 text-amber-400 border-amber-500/50 shadow-md animate-pulse'
                      : 'bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] hover:text-white border-[#30363d]'
                  }`}
                  title="اتصال کلیکی دو نود به یکدیگر"
                >
                  <Link2 className="w-4 h-4" />
                </button>

                {/* 3. Auto Layout Button (2-Sided Balanced Fan-out) */}
                <button
                  type="button"
                  onClick={handleResetAutoLayout}
                  className="w-9 h-9 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] hover:text-white border border-[#30363d] rounded-xl flex items-center justify-center cursor-pointer transition-all"
                  title="چیدمان مرتب متقارن دوطرفه (دقیقاً مشابه نمونه)"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                {/* Separator */}
                <div className="w-5 h-px bg-[#30363d]" />

                {/* 4. Selected Node Specific Controls (if a node is selected) */}
                {selectedNode && (
                  <>
                    {/* Toggle complete */}
                    <button
                      type="button"
                      onClick={() => handleToggleNodeComplete(selectedNode.id)}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer border ${
                        selectedNode.completed ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' : 'bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] border-[#30363d]'
                      }`}
                      title={selectedNode.completed ? 'تکمیل‌شده' : 'علامت به عنوان تکمیل'}
                    >
                      {selectedNode.completed ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                    </button>

                    {/* Rename Node */}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNodeId(selectedNode.id);
                        setEditingNodeTitle(selectedNode.title);
                      }}
                      className="w-9 h-9 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] hover:text-white border border-[#30363d] rounded-xl flex items-center justify-center cursor-pointer transition-all"
                      title="ویرایش نام نود"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>

                    {/* Color Family Palette Selector */}
                    <div className="flex flex-col gap-1 py-1">
                      {COLOR_OPTIONS.slice(0, 4).map(c => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => handleSetNodeColor(selectedNode.id, c)}
                          className={`w-4 h-4 rounded-full transition-transform cursor-pointer ${
                            selectedNode.color === c ? 'scale-125 ring-2 ring-white' : 'hover:scale-110'
                          }`}
                          style={{ backgroundColor: c }}
                          title={`تغییر رنگ به پالت شاخه (${c})`}
                        />
                      ))}
                    </div>

                    {/* Disconnect from parent */}
                    {selectedNode.parentId !== null && (
                      <button
                        type="button"
                        onClick={() => handleDisconnectNode(selectedNode.id)}
                        className="w-9 h-9 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-amber-400 border border-[#30363d] rounded-xl flex items-center justify-center cursor-pointer transition-all"
                        title="قطع اتصال از والد"
                      >
                        <Unlink className="w-4 h-4" />
                      </button>
                    )}

                    {/* Delete Node */}
                    <button
                      type="button"
                      onClick={() => handleDeleteNode(selectedNode.id)}
                      className="w-9 h-9 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-rose-400 border border-[#30363d] rounded-xl flex items-center justify-center cursor-pointer transition-all"
                      title="حذف نود و زیرشاخه‌ها"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <div className="w-5 h-px bg-[#30363d]" />
                  </>
                )}

                {/* 5. Zoom In / Zoom Out Controls */}
                <button
                  type="button"
                  onClick={() => setZoom(z => Math.min(2.0, z + 0.1))}
                  className="w-9 h-9 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-[#58a6ff] border border-[#30363d] rounded-xl flex items-center justify-center cursor-pointer transition-colors"
                  title="بزرگ‌نمایی (+)"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <span className="text-[10px] font-mono text-[#58a6ff] font-bold py-0.5">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom(z => Math.max(0.4, z - 0.1))}
                  className="w-9 h-9 bg-[#21262d] hover:bg-[#30363d] text-[#8b949e] hover:text-[#58a6ff] border border-[#30363d] rounded-xl flex items-center justify-center cursor-pointer transition-colors"
                  title="کوچک‌نمایی (-)"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* ===================================================================
               PART 2: 20% RESOURCES PANEL (ویدیو، یوتیوب، سایت، ویس، جزوه)
               With Accordion Open/Closed States + Node Connection Selector
               =================================================================== */}
            {isResourcesPanelOpen && (
              <div className="mindmap-resources-panel w-full lg:w-[20%] min-w-[280px] h-full border-r border-[#2D4A53]/70 bg-[#0D1F23]/95 backdrop-blur-md flex flex-col z-20 relative">
                
                {/* 1. Panel Header & Add button */}
                <div className="p-3.5 border-b border-[#2D4A53]/60 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-[#2D4A53]/40 text-[#69818D] rounded-lg border border-[#2D4A53]">
                      <Paperclip className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-[#F0F4F8]">منابع و پیوست‌ها (۲۰٪)</h4>
                      <p className="text-[10px] text-[#5A636A] truncate max-w-[150px]">
                        {selectedNode ? `نود فعال: ${selectedNode.title}` : 'تمامی منابع'}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setResourceFormTarget(selectedNodeId || 'all_nodes');
                      setIsAddResourceModalOpen(true);
                    }}
                    className="px-2.5 py-1.5 bg-gradient-to-r from-[#2D4A53] to-[#69818D] hover:from-[#375C67] hover:to-[#7994A2] text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm cursor-pointer"
                    title="افزودن منبع جدید"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>افزودن</span>
                  </button>
                </div>

                {/* 2. Accordion Control Bar: "باز کردن همه" / "بستن همه" */}
                <div className="px-3 py-2 bg-[#132E35]/60 border-b border-[#2D4A53]/50 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-[#AFB3B7]">
                    نمایش ({currentPanelResources.length} مورد):
                  </span>
                  
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleExpandAll}
                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#2D4A53]/40 hover:bg-[#2D4A53] text-[#AFB3B7] hover:text-white border border-[#2D4A53] flex items-center gap-1 cursor-pointer transition-colors"
                      title="باز کردن تمامی کارت‌های منابع و نمایش کامل جزئیات"
                    >
                      <ChevronDown className="w-3 h-3 text-[#69818D]" />
                      <span>باز کردن همه</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCollapseAll}
                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#2D4A53]/40 hover:bg-[#2D4A53] text-[#AFB3B7] hover:text-white border border-[#2D4A53] flex items-center gap-1 cursor-pointer transition-colors"
                      title="بستن تمامی کارت‌ها و نمایش به صورت سرتیتر خلاصه"
                    >
                      <ChevronUp className="w-3 h-3 text-[#69818D]" />
                      <span>بستن همه</span>
                    </button>
                  </div>
                </div>

                {/* 3. Scope Switcher (همه، نود انتخابی، فقط همه نودها) */}
                <div className="px-2 py-1.5 border-b border-[#2D4A53]/40 flex items-center gap-1 text-[10px] font-medium overflow-x-auto">
                  <button
                    onClick={() => setScopeFilter('all')}
                    className={`px-2 py-0.5 rounded-md whitespace-nowrap transition-colors ${
                      scopeFilter === 'all' ? 'bg-[#2D4A53] text-white font-bold' : 'text-[#AFB3B7] hover:bg-[#132E35]'
                    }`}
                  >
                    همه منابع
                  </button>
                  {selectedNode && (
                    <button
                      onClick={() => setScopeFilter('selected')}
                      className={`px-2 py-0.5 rounded-md whitespace-nowrap transition-colors ${
                        scopeFilter === 'selected' ? 'bg-[#2D4A53] text-white font-bold' : 'text-[#AFB3B7] hover:bg-[#132E35]'
                      }`}
                    >
                      مرتبط با نود
                    </button>
                  )}
                  <button
                    onClick={() => setScopeFilter('all_nodes_only')}
                    className={`px-2 py-0.5 rounded-md whitespace-nowrap transition-colors ${
                      scopeFilter === 'all_nodes_only' ? 'bg-[#2D4A53] text-white font-bold' : 'text-[#AFB3B7] hover:bg-[#132E35]'
                    }`}
                  >
                    همه نودها
                  </button>
                </div>

                {/* 4. Type Filter Tabs (همه، ویس، ویدیو، جزوه، لینک) */}
                <div className="p-2 border-b border-[#2D4A53]/40 flex items-center gap-1 overflow-x-auto text-[10px] font-bold">
                  <button
                    onClick={() => setResourceFilter('all')}
                    className={`px-2 py-1 rounded-md transition-colors ${
                      resourceFilter === 'all' ? 'bg-[#2D4A53] text-white' : 'text-[#AFB3B7] hover:bg-[#132E35]'
                    }`}
                  >
                    همه
                  </button>
                  <button
                    onClick={() => setResourceFilter('voice')}
                    className={`px-2 py-1 rounded-md flex items-center gap-1 ${
                      resourceFilter === 'voice' ? 'bg-[#2D4A53] text-white' : 'text-[#AFB3B7] hover:bg-[#132E35]'
                    }`}
                  >
                    <Mic className="w-2.5 h-2.5" />
                    ویس
                  </button>
                  <button
                    onClick={() => setResourceFilter('youtube')}
                    className={`px-2 py-1 rounded-md flex items-center gap-1 ${
                      resourceFilter === 'youtube' ? 'bg-[#2D4A53] text-white' : 'text-[#AFB3B7] hover:bg-[#132E35]'
                    }`}
                  >
                    <Youtube className="w-2.5 h-2.5" />
                    ویدیو
                  </button>
                  <button
                    onClick={() => setResourceFilter('document')}
                    className={`px-2 py-1 rounded-md flex items-center gap-1 ${
                      resourceFilter === 'document' ? 'bg-[#2D4A53] text-white' : 'text-[#AFB3B7] hover:bg-[#132E35]'
                    }`}
                  >
                    <FileText className="w-2.5 h-2.5" />
                    جزوه
                  </button>
                  <button
                    onClick={() => setResourceFilter('link')}
                    className={`px-2 py-1 rounded-md flex items-center gap-1 ${
                      resourceFilter === 'link' ? 'bg-[#2D4A53] text-white' : 'text-[#AFB3B7] hover:bg-[#132E35]'
                    }`}
                  >
                    <Globe className="w-2.5 h-2.5" />
                    سایت
                  </button>
                </div>

                {/* 5. Resources List (Accordion: Collapsed State vs Open State) */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  {currentPanelResources.length === 0 ? (
                    <div className="text-center py-10 px-2">
                      <Paperclip className="w-8 h-8 text-[#5A636A] mx-auto mb-2 opacity-50" />
                      <div className="text-xs font-bold text-[#AFB3B7]">منبعی یافت نشد</div>
                      <div className="text-[10px] text-[#5A636A] mt-1">
                        می‌توانید وویس، ویدیوی یوتیوب، جزوه یا لینک به همه نودها یا نود خاصی متصل کنید.
                      </div>
                      <button
                        onClick={() => {
                          setResourceFormTarget(selectedNodeId || 'all_nodes');
                          setIsAddResourceModalOpen(true);
                        }}
                        className="mt-3 px-3 py-1.5 bg-[#2D4A53] hover:bg-[#375C67] text-white text-xs font-bold rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        افزودن منبع
                      </button>
                    </div>
                  ) : (
                    currentPanelResources.map((resource) => {
                      const isExpanded = expandedResourceIds.has(resource.id);
                      const ytId = resource.url ? extractYouTubeId(resource.url) : null;
                      const isPlaying = playingResourceId === resource.id;
                      const badge = getResourceTargetBadge(resource.targetNodeId);

                      return (
                        <div
                          key={resource.id}
                          className={`rounded-xl border transition-all duration-200 overflow-hidden ${
                            isExpanded
                              ? 'bg-[#132E35] border-[#69818D]/70 shadow-lg p-3 space-y-2.5'
                              : 'bg-[#132E35]/90 border-[#2D4A53] hover:border-[#69818D]/50 p-2.5 cursor-pointer'
                          }`}
                        >
                          {/* ===================================================
                             CARD HEADER (در حالت بسته فقط این سرتیتر مشخصه)
                             =================================================== */}
                          <div 
                            onClick={() => toggleExpandResource(resource.id)}
                            className="flex items-center justify-between gap-1.5 cursor-pointer select-none"
                          >
                            <div className="flex items-center gap-2 truncate flex-1">
                              {/* Type Icon */}
                              <div className="shrink-0">
                                {resource.type === 'voice' && <Mic className="w-3.5 h-3.5 text-rose-400" />}
                                {resource.type === 'youtube' && <Youtube className="w-3.5 h-3.5 text-red-400" />}
                                {resource.type === 'video' && <Video className="w-3.5 h-3.5 text-amber-400" />}
                                {resource.type === 'document' && <FileText className="w-3.5 h-3.5 text-emerald-400" />}
                                {resource.type === 'link' && <Globe className="w-3.5 h-3.5 text-sky-400" />}
                                {resource.type === 'note' && <AlignLeft className="w-3.5 h-3.5 text-[#69818D]" />}
                              </div>

                              {/* Title */}
                              <span className="text-xs font-bold text-[#F0F4F8] truncate">
                                {resource.title}
                              </span>
                            </div>

                            {/* Attachment Badge + Expand Toggle */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span 
                                className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-md border flex items-center gap-1 ${badge.bgColor} ${badge.color} ${badge.borderColor}`}
                                title={`متصل به: ${badge.label}`}
                              >
                                <badge.icon className="w-2.5 h-2.5" />
                                <span className="max-w-[70px] truncate">{badge.label}</span>
                              </span>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleExpandResource(resource.id);
                                }}
                                className="p-1 rounded-md text-[#5A636A] hover:text-[#F0F4F8] hover:bg-[#2D4A53]/40 transition-colors"
                                title={isExpanded ? 'بستن' : 'باز کردن کامل'}
                              >
                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>

                          {/* ===================================================
                             CARD EXPANDED CONTENT (در حالت باز کامل مشخصه)
                             =================================================== */}
                          {isExpanded && (
                            <div className="pt-2 border-t border-[#2D4A53]/50 space-y-2.5 animate-fade-in text-xs">
                              
                              {/* 1. Target Node Selector (امکان تغییر اتصال به همه نودها یا نود خاص) */}
                              <div className="flex items-center justify-between gap-1.5 bg-[#0D1F23] p-1.5 rounded-lg border border-[#2D4A53]">
                                <span className="text-[10px] text-[#AFB3B7] flex items-center gap-1 shrink-0 font-bold">
                                  <Share2 className="w-3 h-3 text-[#69818D]" />
                                  اتصال به:
                                </span>
                                
                                <select
                                  value={resource.targetNodeId || 'all_nodes'}
                                  onChange={(e) => handleChangeResourceTarget(resource.id, e.target.value)}
                                  className="bg-transparent text-[10px] font-bold text-[#F0F4F8] focus:outline-none cursor-pointer text-left w-full truncate"
                                >
                                  <option value="all_nodes" className="bg-[#132E35] text-amber-400">
                                    🌐 همه نودها (سراسری)
                                  </option>
                                  <option value="map" className="bg-[#132E35] text-[#AFB3B7]">
                                    🗺️ کل نقشه (عمومی)
                                  </option>
                                  <optgroup label="نودهای نقشه" className="bg-[#132E35] text-[#F0F4F8]">
                                    {activeMap?.nodes.map(n => (
                                      <option key={n.id} value={n.id} className="bg-[#132E35] text-[#AFB3B7]">
                                        📌 {n.title}
                                      </option>
                                    ))}
                                  </optgroup>
                                </select>
                              </div>

                              {/* 2. Media Player / YouTube Embed / Voice Player / Doc / Link Details */}
                              {resource.type === 'voice' && resource.url && (
                                <div className="p-2 bg-[#0D1F23] rounded-lg border border-[#2D4A53] flex items-center gap-2">
                                  <button
                                    onClick={() => handleTogglePlayAudio(resource)}
                                    className="p-1.5 rounded-lg bg-[#2D4A53] text-white hover:bg-[#375C67] cursor-pointer"
                                  >
                                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                                  </button>
                                  <div className="flex-1 flex items-center justify-between text-[10px] font-mono text-[#AFB3B7]">
                                    <span>{isPlaying ? 'در حال پخش ویس...' : 'پخش صدا'}</span>
                                    <span>{resource.duration ? `${resource.duration} ثانیه` : 'فایل صوتی'}</span>
                                  </div>
                                </div>
                              )}

                              {resource.type === 'youtube' && (
                                <div className="space-y-1.5">
                                  {ytId ? (
                                    <div className="relative rounded-lg overflow-hidden border border-[#2D4A53]">
                                      <iframe
                                        className="w-full h-32 rounded-lg"
                                        src={`https://www.youtube.com/embed/${ytId}`}
                                        title={resource.title}
                                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                        allowFullScreen
                                      />
                                    </div>
                                  ) : (
                                    <a
                                      href={resource.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-xs text-[#69818D] hover:underline flex items-center gap-1 font-mono"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      <span>مشاهده در یوتیوب</span>
                                    </a>
                                  )}
                                </div>
                              )}

                              {resource.type === 'video' && resource.url && (
                                <div className="p-2 bg-[#0D1F23] rounded-lg border border-[#2D4A53]">
                                  <a
                                    href={resource.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-xs text-[#69818D] hover:underline flex items-center gap-1.5 font-bold"
                                  >
                                    <Video className="w-3.5 h-3.5 text-amber-400" />
                                    <span>مشاهده ویدیوی آموزشی</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                </div>
                              )}

                              {resource.type === 'document' && (
                                <div className="p-2 bg-[#0D1F23] rounded-lg border border-[#2D4A53] space-y-1.5">
                                  {resource.content && (
                                    <p className="text-[11px] text-[#AFB3B7] line-clamp-3 leading-relaxed">
                                      {resource.content}
                                    </p>
                                  )}
                                  <button
                                    onClick={() => setActiveReadingResource(resource)}
                                    className="text-[11px] font-bold text-[#69818D] hover:underline flex items-center gap-1 cursor-pointer"
                                  >
                                    <BookOpen className="w-3 h-3" />
                                    <span>مطالعه کامل جزوه در پنجره بزرگ</span>
                                  </button>
                                </div>
                              )}

                              {resource.type === 'link' && resource.url && (
                                <div className="p-2 bg-[#0D1F23] rounded-lg border border-[#2D4A53] flex items-center justify-between gap-2">
                                  <a
                                    href={resource.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-xs text-[#69818D] hover:underline flex items-center gap-1.5 truncate max-w-[170px]"
                                  >
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                    <span className="truncate">{resource.url}</span>
                                  </a>
                                  <button
                                    onClick={() => copyToClipboard(resource.url!, resource.id)}
                                    className="p-1 text-[#5A636A] hover:text-white cursor-pointer"
                                    title="کپی آدرس سایت"
                                  >
                                    {copiedResourceId === resource.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                  </button>
                                </div>
                              )}

                              {/* Card Actions Footer: Delete + Close card */}
                              <div className="pt-2 border-t border-[#2D4A53]/40 flex items-center justify-between">
                                <span className="text-[9px] text-[#5A636A] font-mono">
                                  {new Date(resource.createdAt).toLocaleDateString('fa-IR')}
                                </span>

                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() => toggleExpandResource(resource.id)}
                                    className="px-2 py-0.5 rounded text-[10px] text-[#AFB3B7] hover:bg-[#2D4A53]/50 cursor-pointer"
                                  >
                                    بستن
                                  </button>
                                  <button
                                    onClick={() => handleDeleteResource(resource.id)}
                                    className="p-1 rounded text-[#5A636A] hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                    title="حذف این منبع"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* ===================================================================
               BOTTOM DOCKED TOOLBAR REMOVED - NOW DOCKED VERTICALLY BESIDE RESOURCES PANEL
               =================================================================== */}
          </div>
        </div>
      )}

      {/* =========================================================================
         MODAL: CREATE NEW MIND MAP
         ========================================================================= */}
      {isNewMapModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="glass-card modal-card w-full max-w-md p-6 rounded-2xl border border-[#2D4A53] bg-[#132E35] shadow-2xl relative animate-scale-up">
            <div className="flex items-center justify-between pb-4 border-b border-[#2D4A53]">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-[#2D4A53]/50 text-[#69818D] rounded-xl">
                  <FolderPlus className="w-5 h-5" />
                </div>
                <h3 className="text-base font-black text-[#F0F4F8]">ایجاد نقشه ذهنی جدید</h3>
              </div>
              <button
                onClick={() => setIsNewMapModalOpen(false)}
                className="p-1.5 text-[#5A636A] hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateNewMapSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#AFB3B7] mb-1">
                  عنوان نقشه راه یا ایده اصلی *
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثال: نقشه راه یادگیری برنامه‌نویسی یا محصول"
                  value={newMapTitle}
                  onChange={(e) => setNewMapTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0D1F23] border border-[#2D4A53] rounded-xl text-xs text-[#F0F4F8] placeholder-[#5A636A] focus:outline-none focus:border-[#69818D]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#AFB3B7] mb-1">
                  عنوان گره ریشه (نود مرکزی)
                </label>
                <input
                  type="text"
                  placeholder="در صورت خالی بودن، عنوان نقشه استفاده می‌شود"
                  value={newMapRootNodeTitle}
                  onChange={(e) => setNewMapRootNodeTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0D1F23] border border-[#2D4A53] rounded-xl text-xs text-[#F0F4F8] placeholder-[#5A636A] focus:outline-none focus:border-[#69818D]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#AFB3B7] mb-1.5">
                  رنگ تم نقشه
                </label>
                <div className="flex items-center gap-2">
                  {COLOR_OPTIONS.map(col => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setNewMapColor(col)}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        newMapColor === col ? 'scale-125 ring-2 ring-white' : 'hover:scale-110'
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#2D4A53] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewMapModalOpen(false)}
                  className="px-4 py-2 glass-btn text-[#AFB3B7] rounded-xl text-xs font-bold cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-[#2D4A53] to-[#69818D] text-white rounded-xl text-xs font-bold shadow-md cursor-pointer"
                >
                  ساخت نقشه
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
         MODAL: ADD RESOURCE (ویدیو، یوتیوب، سایت، ویس، جزوه)
         با قابلیت اتصال به نود خاص، همه نودها، یا کل نقشه
         ========================================================================= */}
      {isAddResourceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="glass-card modal-card w-full max-w-lg p-6 rounded-2xl border border-[#2D4A53] bg-[#132E35] shadow-2xl relative animate-scale-up">
            <div className="flex items-center justify-between pb-4 border-b border-[#2D4A53]">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-[#2D4A53]/50 text-[#69818D] rounded-xl">
                  <Paperclip className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#F0F4F8]">افزودن منبع و پیوست جدید</h3>
                  <p className="text-[11px] text-[#5A636A]">
                    تعیین اتصال به یک نود خاص، همه نودها یا کل نقشه
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddResourceModalOpen(false)}
                className="p-1.5 text-[#5A636A] hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Target Scope Selection: 'all_nodes' | 'map' | specific node */}
            <div className="mt-3.5 space-y-1.5">
              <label className="block text-xs font-bold text-[#AFB3B7]">
                اتصال منبع به:
              </label>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setResourceFormTarget('all_nodes')}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                    resourceFormTarget === 'all_nodes'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-md ring-1 ring-amber-500/30'
                      : 'bg-[#0D1F23] text-[#AFB3B7] border-[#2D4A53] hover:bg-[#132E35]'
                  }`}
                >
                  <Layers2 className="w-3.5 h-3.5" />
                  <span>همه نودها</span>
                </button>

                <button
                  type="button"
                  onClick={() => setResourceFormTarget(selectedNodeId || activeMap?.nodes[0]?.id || '')}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                    resourceFormTarget !== 'all_nodes' && resourceFormTarget !== 'map'
                      ? 'bg-[#2D4A53] text-white border-[#69818D] shadow-md ring-1 ring-[#69818D]/40'
                      : 'bg-[#0D1F23] text-[#AFB3B7] border-[#2D4A53] hover:bg-[#132E35]'
                  }`}
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>نود خاص</span>
                </button>

                <button
                  type="button"
                  onClick={() => setResourceFormTarget('map')}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 ${
                    resourceFormTarget === 'map'
                      ? 'bg-[#2D4A53] text-white border-[#69818D] shadow-md ring-1 ring-[#69818D]/40'
                      : 'bg-[#0D1F23] text-[#AFB3B7] border-[#2D4A53] hover:bg-[#132E35]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>کل نقشه</span>
                </button>
              </div>

              {/* Specific Node Dropdown if 'نود خاص' is selected */}
              {resourceFormTarget !== 'all_nodes' && resourceFormTarget !== 'map' && (
                <div className="pt-1.5">
                  <select
                    value={resourceFormTarget}
                    onChange={(e) => setResourceFormTarget(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0D1F23] border border-[#69818D] rounded-xl text-xs font-bold text-[#F0F4F8] focus:outline-none"
                  >
                    {activeMap?.nodes.map((node) => (
                      <option key={node.id} value={node.id} className="bg-[#132E35] text-[#F0F4F8]">
                        📌 {node.title} {node.id === selectedNodeId ? '(نود فعال)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Resource Type Selector Tabs */}
            <div className="grid grid-cols-5 gap-1.5 mt-4">
              <button
                type="button"
                onClick={() => setResourceFormType('link')}
                className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1 cursor-pointer transition-all ${
                  resourceFormType === 'link' ? 'border-[#69818D] bg-[#2D4A53] text-white' : 'border-[#2D4A53] text-[#AFB3B7] hover:bg-[#0D1F23]'
                }`}
              >
                <Globe className="w-4 h-4 text-sky-400" />
                <span className="text-[10px] font-bold">لینک سایت</span>
              </button>

              <button
                type="button"
                onClick={() => setResourceFormType('youtube')}
                className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1 cursor-pointer transition-all ${
                  resourceFormType === 'youtube' ? 'border-[#69818D] bg-[#2D4A53] text-white' : 'border-[#2D4A53] text-[#AFB3B7] hover:bg-[#0D1F23]'
                }`}
              >
                <Youtube className="w-4 h-4 text-red-400" />
                <span className="text-[10px] font-bold">یوتیوب</span>
              </button>

              <button
                type="button"
                onClick={() => setResourceFormType('video')}
                className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1 cursor-pointer transition-all ${
                  resourceFormType === 'video' ? 'border-[#69818D] bg-[#2D4A53] text-white' : 'border-[#2D4A53] text-[#AFB3B7] hover:bg-[#0D1F23]'
                }`}
              >
                <Video className="w-4 h-4 text-amber-400" />
                <span className="text-[10px] font-bold">ویدیو</span>
              </button>

              <button
                type="button"
                onClick={() => setResourceFormType('voice')}
                className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1 cursor-pointer transition-all ${
                  resourceFormType === 'voice' ? 'border-[#69818D] bg-[#2D4A53] text-white' : 'border-[#2D4A53] text-[#AFB3B7] hover:bg-[#0D1F23]'
                }`}
              >
                <Mic className="w-4 h-4 text-rose-400" />
                <span className="text-[10px] font-bold">وویس</span>
              </button>

              <button
                type="button"
                onClick={() => setResourceFormType('document')}
                className={`p-2 rounded-xl border text-center flex flex-col items-center gap-1 cursor-pointer transition-all ${
                  resourceFormType === 'document' ? 'border-[#69818D] bg-[#2D4A53] text-white' : 'border-[#2D4A53] text-[#AFB3B7] hover:bg-[#0D1F23]'
                }`}
              >
                <FileText className="w-4 h-4 text-emerald-400" />
                <span className="text-[10px] font-bold">جزوه / سند</span>
              </button>
            </div>

            <form onSubmit={handleAddResourceSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#AFB3B7] mb-1">
                  عنوان منبع *
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثال: آموزش کامل فصل دوم یا خلاصه جلسه"
                  value={resourceFormTitle}
                  onChange={(e) => setResourceFormTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0D1F23] border border-[#2D4A53] rounded-xl text-xs text-[#F0F4F8] placeholder-[#5A636A] focus:outline-none focus:border-[#69818D]"
                />
              </div>

              {/* URL input for link, youtube, video */}
              {(resourceFormType === 'link' || resourceFormType === 'youtube' || resourceFormType === 'video') && (
                <div>
                  <label className="block text-xs font-bold text-[#AFB3B7] mb-1">
                    آدرس اینترنتی (URL) *
                  </label>
                  <input
                    type="url"
                    required
                    dir="ltr"
                    placeholder={
                      resourceFormType === 'youtube'
                        ? 'https://www.youtube.com/watch?v=...'
                        : 'https://example.com/...'
                    }
                    value={resourceFormUrl}
                    onChange={(e) => setResourceFormUrl(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0D1F23] border border-[#2D4A53] rounded-xl text-xs text-[#F0F4F8] placeholder-[#5A636A] focus:outline-none focus:border-[#69818D] font-mono text-left"
                  />
                </div>
              )}

              {/* Voice Recorder for 'voice' */}
              {resourceFormType === 'voice' && (
                <div className="p-4 bg-[#0D1F23] rounded-xl border border-[#2D4A53] flex flex-col items-center gap-3 text-center">
                  <div className="text-xs text-[#AFB3B7] font-medium">
                    {isRecording ? 'در حال ضبط صدا...' : recordedAudioUrl ? 'صدا ضبط شد (آماده ذخیره)' : 'برای شروع ضبط روی دکمه میکروفون بزنید'}
                  </div>

                  <div className="flex items-center gap-3">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={startVoiceRecording}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md"
                      >
                        <Mic className="w-4 h-4" />
                        <span>{recordedAudioUrl ? 'ضبط مجدد صدا' : 'شروع ضبط صدا'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopVoiceRecording}
                        className="px-4 py-2 bg-stone-700 hover:bg-stone-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md animate-pulse"
                      >
                        <Square className="w-4 h-4 text-rose-400" />
                        <span>پایان و ذخیره ضبط ({recordingSeconds} ثانیه)</span>
                      </button>
                    )}
                  </div>

                  {recordedAudioUrl && (
                    <audio controls src={recordedAudioUrl} className="w-full mt-2 h-8" />
                  )}
                </div>
              )}

              {/* Document / Content text for 'document' */}
              {resourceFormType === 'document' && (
                <div>
                  <label className="block text-xs font-bold text-[#AFB3B7] mb-1">
                    متن جزوه، نکات یا سند آموزشی
                  </label>
                  <textarea
                    rows={4}
                    placeholder="نکات کلیدی، فرمول‌ها یا متن جزوه را اینجا وارد کنید..."
                    value={resourceFormContent}
                    onChange={(e) => setResourceFormContent(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0D1F23] border border-[#2D4A53] rounded-xl text-xs text-[#F0F4F8] placeholder-[#5A636A] focus:outline-none focus:border-[#69818D]"
                  />
                </div>
              )}

              <div className="pt-3 border-t border-[#2D4A53] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddResourceModalOpen(false)}
                  className="px-4 py-2 glass-btn text-[#AFB3B7] rounded-xl text-xs font-bold cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-[#2D4A53] to-[#69818D] text-white rounded-xl text-xs font-bold shadow-md cursor-pointer"
                >
                  ثبت منبع
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
         MODAL: DOCUMENT / PAMPHLET READER
         ========================================================================= */}
      {activeReadingResource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="glass-card modal-card w-full max-w-2xl max-h-[85vh] p-6 rounded-2xl border border-[#2D4A53] bg-[#132E35] shadow-2xl relative flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-[#2D4A53]">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-[#2D4A53]/50 text-emerald-400 rounded-xl">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#F0F4F8]">{activeReadingResource.title}</h3>
                  <span className="text-[11px] text-[#5A636A]">جزوه و اسناد متنی</span>
                </div>
              </div>
              <button
                onClick={() => setActiveReadingResource(null)}
                className="p-1.5 text-[#5A636A] hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto my-4 p-4 bg-[#0D1F23] rounded-xl border border-[#2D4A53] text-xs leading-relaxed text-[#AFB3B7] whitespace-pre-wrap font-sans">
              {activeReadingResource.content || 'محتوای متنی برای این جزوه ثبت نشده است.'}
            </div>

            <div className="pt-3 border-t border-[#2D4A53] flex items-center justify-end">
              <button
                type="button"
                onClick={() => setActiveReadingResource(null)}
                className="px-5 py-2 bg-[#2D4A53] hover:bg-[#375C67] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                بستن پنجره
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
         MODAL: RENAME MAP
         ========================================================================= */}
      {isRenameMapModalOpen && activeMap && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="glass-card modal-card w-full max-w-sm p-5 rounded-2xl border border-[#2D4A53] bg-[#132E35] shadow-2xl relative">
            <h3 className="text-sm font-black text-[#F0F4F8] mb-3">ویرایش عنوان نقشه</h3>
            <input
              type="text"
              value={renameMapTitle}
              onChange={(e) => setRenameMapTitle(e.target.value)}
              className="w-full px-3 py-2 bg-[#0D1F23] border border-[#2D4A53] rounded-xl text-xs text-[#F0F4F8] focus:outline-none focus:border-[#69818D]"
            />
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsRenameMapModalOpen(false)}
                className="px-3.5 py-1.5 glass-btn text-[#AFB3B7] rounded-xl text-xs font-bold cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  if (renameMapTitle.trim()) {
                    onUpdateMindMap({ ...activeMap, title: renameMapTitle.trim(), updatedAt: new Date().toISOString() });
                    setIsRenameMapModalOpen(false);
                    showToast('عنوان نقشه به‌روزرسانی شد');
                  }
                }}
                className="px-4 py-1.5 bg-gradient-to-r from-[#2D4A53] to-[#69818D] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                ذخیره
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
         MODAL: DELETE MAP CONFIRMATION
         ========================================================================= */}
      {isDeleteMapModalOpen && mapToDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="glass-card modal-card w-full max-w-sm p-5 rounded-2xl border border-rose-500/30 bg-[#132E35] shadow-2xl relative text-center">
            <div className="w-10 h-10 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto mb-3">
              <Trash2 className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-black text-[#F0F4F8]">آیا از حذف این نقشه مطمئنید؟</h3>
            <p className="text-xs text-[#AFB3B7] mt-1.5">تمامی نودها و منابع این نقشه حذف خواهند شد.</p>

            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsDeleteMapModalOpen(false);
                  setMapToDeleteId(null);
                }}
                className="px-4 py-2 glass-btn text-[#AFB3B7] rounded-xl text-xs font-bold cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteMindMap(mapToDeleteId);
                  setIsDeleteMapModalOpen(false);
                  setMapToDeleteId(null);
                  showToast('نقشه با موفقیت حذف شد');
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer"
              >
                حذف قطعی
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// React Error Boundary for MindMap canvas to prevent blank/black screens on any unexpected renderer error
interface MindMapErrorBoundaryProps {
  children: React.ReactNode;
}

interface MindMapErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class MindMapErrorBoundary extends Component<MindMapErrorBoundaryProps, MindMapErrorBoundaryState> {
  public state: MindMapErrorBoundaryState = { hasError: false, error: null };
  public props: MindMapErrorBoundaryProps;

  constructor(props: MindMapErrorBoundaryProps) {
    super(props);
    this.props = props;
  }

  static getDerivedStateFromError(error: Error): MindMapErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error('MindMap Canvas Error Caught:', error, errorInfo);
  }

  handleReload = () => {
    (this as any).setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full min-h-[500px] flex items-center justify-center p-6 bg-[#0a0c10] border border-[#21262d] rounded-2xl text-center select-none shadow-2xl">
          <div className="max-w-md p-6 bg-[#161b22] border border-[#30363d] rounded-2xl shadow-2xl space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-[#f0f3f6]">خطا در رندر بوم نقشه ذهنی</h3>
            <p className="text-xs text-[#8b949e] leading-relaxed">
              اتصال نودها به صورت خودکار اصلاح شد. جهت مشاهده مجدد بوم دکمه زیر را بزنید.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="px-4 py-2 bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-bold rounded-xl shadow cursor-pointer transition-all"
              >
                بارگذاری مجدد بوم
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function MindMapComponent(props: MindMapProps) {
  return (
    <MindMapErrorBoundary>
      <MindMapContent {...props} />
    </MindMapErrorBoundary>
  );
}
