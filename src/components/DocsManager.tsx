/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Folder, FolderPlus, FileText, Plus, Trash2, Edit3, 
  Download, Printer, Search, ChevronRight, ChevronDown, 
  Bold, Italic, Underline, Strikethrough, AlignRight, AlignCenter, 
  AlignLeft, AlignJustify, List, ListOrdered, Quote, Table, 
  SplitSquareVertical, Check, Palette, Sparkles, FileDown,
  Code, CheckSquare, Highlighter, Link, Columns, Rows, 
  RemoveFormatting, Info, FileSpreadsheet, Eye
} from 'lucide-react';
import { DocFileItem } from '../types';
import { sanitizeRichHtml, escapeHtml, fontFaceCss } from '../lib/sanitizeHtml';

interface DocsManagerProps {
  docs: DocFileItem[];
  onAddDocItem: (item: Omit<DocFileItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateDocItem: (item: DocFileItem) => void;
  onDeleteDocItem: (id: string) => void;
}

export default function DocsManager({
  docs = [],
  onAddDocItem,
  onUpdateDocItem,
  onDeleteDocItem
}: DocsManagerProps) {
  const initialFile = docs.find(d => d.type === 'file') || docs[0];
  const [selectedDocId, setSelectedDocId] = useState<string>(initialFile?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    // Folders start collapsed by default
    docs.filter(d => d.type === 'folder').forEach(f => {
      init[f.id] = false;
    });
    return init;
  });

  const toggleAllFolders = (expand: boolean) => {
    const updated: Record<string, boolean> = {};
    docs.filter(d => d.type === 'folder').forEach(f => {
      updated[f.id] = expand;
    });
    setExpandedFolders(updated);
  };

  // Modal states
  const [isNewItemModalOpen, setIsNewItemModalOpen] = useState(false);
  const [newItemType, setNewItemType] = useState<'file' | 'folder'>('file');
  const [newItemName, setNewItemName] = useState('');
  const [newItemParentId, setNewItemParentId] = useState<string | null>(null);

  // Table insert modal / prompt
  const [isTableModalOpen, setIsTableModalOpen] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);

  // Active Document
  const currentDoc = docs.find(d => d.id === selectedDocId);
  const editorRef = useRef<HTMLDivElement>(null);
  const [docTitle, setDocTitle] = useState(currentDoc?.name || '');
  const [saveStatus, setSaveStatus] = useState<string>('تغییرات ذخیره شد');

  useEffect(() => {
    if (currentDoc && currentDoc.type === 'file') {
      setDocTitle(currentDoc.name);
      if (editorRef.current && editorRef.current.innerHTML !== currentDoc.content) {
        editorRef.current.innerHTML = sanitizeRichHtml(currentDoc.content || '');
      }
    }
  }, [selectedDocId]);

  const formatDoc = (cmd: string, val: string | undefined = undefined) => {
    if (editorRef.current) {
      editorRef.current.focus();
    }
    document.execCommand(cmd, false, val);
    handleEditorChange();
  };

  const handleEditorChange = () => {
    if (!currentDoc || currentDoc.type !== 'file' || !editorRef.current) return;
    setSaveStatus('در حال ذخیره...');
    const newContent = editorRef.current.innerHTML;

    onUpdateDocItem({
      ...currentDoc,
      content: newContent,
      updatedAt: new Date().toISOString().split('T')[0]
    });

    setTimeout(() => {
      setSaveStatus('ذخیره شد');
    }, 300);
  };

  const handleTitleBlur = () => {
    if (!currentDoc || !docTitle.trim()) return;
    if (docTitle !== currentDoc.name) {
      onUpdateDocItem({
        ...currentDoc,
        name: docTitle.trim(),
        updatedAt: new Date().toISOString().split('T')[0]
      });
    }
  };

  const toggleFolder = (folderId: string) => {
    setExpandedFolders(prev => ({ ...prev, [folderId]: !prev[folderId] }));
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;

    onAddDocItem({
      name: newItemName.trim(),
      type: newItemType,
      parentId: newItemParentId,
      content: newItemType === 'file' 
        ? `<h2>${escapeHtml(newItemName.trim())}</h2><p>شروع به نوشتن متن و یادداشت‌های جزوه کنید...</p>` 
        : undefined
    });

    if (newItemParentId) {
      setExpandedFolders(prev => ({ ...prev, [newItemParentId]: true }));
    }

    setNewItemName('');
    setIsNewItemModalOpen(false);
  };

  const handleExportTxt = () => {
    if (!currentDoc || !editorRef.current) return;
    const textContent = editorRef.current.innerText || '';
    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentDoc.name}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    if (!currentDoc || !editorRef.current) return;

    let printFrame = document.getElementById('doc-print-iframe') as HTMLIFrameElement | null;
    if (!printFrame) {
      printFrame = document.createElement('iframe');
      printFrame.id = 'doc-print-iframe';
      printFrame.style.position = 'fixed';
      printFrame.style.right = '0';
      printFrame.style.bottom = '0';
      printFrame.style.width = '0';
      printFrame.style.height = '0';
      printFrame.style.border = 'none';
      document.body.appendChild(printFrame);
    }

    const frameDoc = printFrame.contentWindow?.document || printFrame.contentDocument;
    if (!frameDoc) return;

    const contentHtml = sanitizeRichHtml(editorRef.current.innerHTML);
    frameDoc.open();
    frameDoc.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="fa">
      <head>
        <meta charset="utf-8">
        <title>${escapeHtml(currentDoc.name)}</title>
        <style>${fontFaceCss()}</style>
        <style>
          @page { size: A4; margin: 18mm; }
          body {
            font-family: 'Vazirmatn', sans-serif;
            color: #111827;
            line-height: 1.8;
            padding: 20px;
            direction: rtl;
            text-align: right;
          }
          h1, h2, h3 { color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
          p { margin-bottom: 12px; font-size: 11pt; }
          ul { list-style-type: disc !important; padding-right: 28px !important; margin: 12px 0 !important; }
          ol { list-style-type: decimal !important; padding-right: 28px !important; margin: 12px 0 !important; }
          li { margin: 6px 0 !important; display: list-item !important; }
          table { width: 100%; border-collapse: collapse; margin: 16px 0; }
          table, th, td { border: 1px solid #cbd5e1; }
          th, td { padding: 8px 12px; text-align: right; }
          th { background: #f1f5f9; font-weight: bold; }
          blockquote { border-right: 4px solid #3b82f6; padding: 8px 14px; background: #f8fafc; margin: 14px 0; }
          pre { background: #f1f5f9; padding: 12px; border-radius: 8px; font-family: monospace; direction: ltr; }
        </style>
      </head>
      <body>
        ${contentHtml}
      </body>
      </html>
    `);
    frameDoc.close();

    setTimeout(() => {
      try {
        printFrame?.contentWindow?.focus();
        printFrame?.contentWindow?.print();
      } catch {
        window.print();
      }
    }, 400);
  };

  // Advanced Table Builder
  const handleInsertAdvancedTable = (rowsCount = 3, colsCount = 3) => {
    let thead = '<tr>';
    for (let c = 1; c <= colsCount; c++) {
      thead += `<th style="padding: 10px 14px; border: 1px solid #30363d; background: #161b22; color: #f0f3f6; font-weight: bold;">ستون ${c}</th>`;
    }
    thead += '</tr>';

    let tbody = '';
    for (let r = 1; r <= rowsCount; r++) {
      tbody += '<tr>';
      for (let c = 1; c <= colsCount; c++) {
        tbody += `<td style="padding: 8px 14px; border: 1px solid #21262d; color: #c9d1d9;">داده ${r}-${c}</td>`;
      }
      tbody += '</tr>';
    }

    const tableHtml = `
      <table class="pensiv-doc-table" style="width: 100%; border-collapse: collapse; margin: 16px 0; border: 1px solid #30363d; border-radius: 8px; overflow: hidden;" dir="rtl">
        <thead>${thead}</thead>
        <tbody>${tbody}</tbody>
      </table>
      <p><br></p>
    `;
    formatDoc('insertHTML', tableHtml);
    setIsTableModalOpen(false);
  };

  // Code Block Insertion
  const handleInsertCodeBlock = () => {
    const codeHtml = `
      <pre style="background: #0d1117; border: 1px solid #30363d; border-radius: 8px; padding: 12px; font-family: monospace; font-size: 13px; color: #58a6ff; direction: ltr; overflow-x: auto; margin: 12px 0;"><code>// کد یا یادداشت فنی خود را اینجا وارد کنید...</code></pre>
      <p></p>
    `;
    formatDoc('insertHTML', codeHtml);
  };

  // Callout Box Insertion
  const handleInsertCallout = (type: 'info' | 'tip' | 'warning') => {
    let bg = '#161b22';
    let border = '#1f6feb';
    let icon = 'ℹ️';
    let label = 'نکته کلیدی:';

    if (type === 'tip') {
      border = '#238636';
      icon = '💡';
      label = 'راهکار مفید:';
    } else if (type === 'warning') {
      border = '#d29922';
      icon = '⚠️';
      label = 'هشدار مهم:';
    }

    const calloutHtml = `
      <div style="background: ${bg}; border-right: 4px solid ${border}; border-radius: 8px; padding: 12px 16px; margin: 14px 0; border-top: 1px solid #21262d; border-bottom: 1px solid #21262d; border-left: 1px solid #21262d;">
        <strong style="color: #f0f3f6; font-size: 13px;">${icon} ${label}</strong>
        <p style="color: #8b949e; margin: 6px 0 0 0; font-size: 13px;">محتوای توضیحی جزوه...</p>
      </div>
      <p></p>
    `;
    formatDoc('insertHTML', calloutHtml);
  };

  // Directory Tree Render
  const renderTree = (parentId: string | null = null, depth = 0) => {
    const items = docs.filter(d => d.parentId === parentId);
    if (items.length === 0 && parentId !== null) return null;

    return (
      <div className="space-y-1">
        {items.map(item => {
          if (item.type === 'folder') {
            const isExpanded = !!expandedFolders[item.id];
            return (
              <div key={item.id} className="space-y-1">
                <div 
                  className="flex items-center justify-between p-2 rounded-xl hover:bg-[#161b22] cursor-pointer text-xs font-semibold text-[#c9d1d9] group transition-colors"
                  style={{ marginRight: `${depth * 14}px` }}
                >
                  <div 
                    onClick={() => toggleFolder(item.id)}
                    className="flex items-center gap-2 flex-1 overflow-hidden"
                  >
                    {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-[#8b949e]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#8b949e]" />}
                    <Folder className="w-4 h-4 text-[#58a6ff] shrink-0" />
                    <span className="truncate">{item.name}</span>
                  </div>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => {
                        setNewItemParentId(item.id);
                        setNewItemType('file');
                        setIsNewItemModalOpen(true);
                      }}
                      className="p-1 text-[#8b949e] hover:text-[#58a6ff]"
                      title="افزودن فایل در این پوشه"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`آیا از حذف پوشه «${item.name}» مطمئن هستید؟`)) {
                          onDeleteDocItem(item.id);
                        }
                      }}
                      className="p-1 text-[#8b949e] hover:text-[#f85149]"
                      title="حذف پوشه"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isExpanded && renderTree(item.id, depth + 1)}
              </div>
            );
          } else {
            const isSelected = item.id === selectedDocId;
            return (
              <div
                key={item.id}
                onClick={() => setSelectedDocId(item.id)}
                className={`flex items-center justify-between p-2 rounded-xl cursor-pointer text-xs transition-colors group ${
                  isSelected 
                    ? 'bg-[#1f2637] text-[#58a6ff] border border-[#2d3a52] font-semibold' 
                    : 'text-[#8b949e] hover:bg-[#161b22] hover:text-[#f0f3f6]'
                }`}
                style={{ marginRight: `${depth * 14 + 10}px` }}
              >
                <div className="flex items-center gap-2 flex-1 overflow-hidden">
                  <FileText className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#58a6ff]' : 'text-[#8b949e]'}`} />
                  <span className="truncate">{item.name}</span>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`آیا از حذف سند «${item.name}» مطمئن هستید؟`)) {
                      onDeleteDocItem(item.id);
                    }
                  }}
                  className="p-1 text-[#8b949e] hover:text-[#f85149] opacity-0 group-hover:opacity-100 transition-opacity"
                  title="حذف سند"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          }
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-16" id="docs-manager-view" dir="rtl">
      {/* HEADER SECTION - ANTIGRAVITY STYLE */}
      <div className="p-5 bg-[#12151c] border border-[#232733] rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-[#1e2330] text-[#58a6ff] rounded-xl border border-[#2f374a]">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-bold text-[#f0f3f6]">محیط جزوه‌نویسی و ادیتور اسناد</h1>
            <p className="text-xs text-[#8b949e] mt-0.5">ویرایشگر متنی غنی به همراه جداول، نقل‌قول، بلوک کد و خروجی PDF</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => {
              setNewItemParentId(null);
              setNewItemType('folder');
              setIsNewItemModalOpen(true);
            }}
            className="px-3 py-2 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-[#30363d] transition-all cursor-pointer"
          >
            <FolderPlus className="w-4 h-4 text-[#58a6ff]" />
            <span>پوشه جدید</span>
          </button>
          <button
            onClick={() => {
              setNewItemParentId(null);
              setNewItemType('file');
              setIsNewItemModalOpen(true);
            }}
            className="px-4 py-2 bg-[#1f6feb] hover:bg-[#388bfd] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-md active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>سند جدید</span>
          </button>
        </div>
      </div>

      {/* TWO COLUMN WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* SIDEBAR: TREE */}
        {!isSidebarCollapsed ? (
          <div className="lg:col-span-4 xl:col-span-3 p-4 bg-[#12151c] border border-[#232733] rounded-2xl shadow-xl transition-all">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#21262d]">
              <div className="text-xs font-bold text-[#f0f3f6] flex items-center gap-2">
                <Folder className="w-4 h-4 text-[#58a6ff]" />
                <span>پوشه‌ها و جزوات</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleAllFolders(!Object.values(expandedFolders).some(Boolean))}
                  className="px-2 py-0.5 rounded text-[10.5px] font-bold bg-[#161b22] hover:bg-[#21262d] text-[#8b949e] hover:text-[#f0f3f6] border border-[#30363d] cursor-pointer transition-colors"
                  title="باز / بستن همه پوشه‌ها"
                >
                  {Object.values(expandedFolders).some(Boolean) ? 'بستن همه' : 'باز کردن همه'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsSidebarCollapsed(true)}
                  className="p-1 rounded text-[#8b949e] hover:text-[#f0f3f6] hover:bg-[#21262d] cursor-pointer"
                  title="جمع کردن پنل پوشه‌ها"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-1 max-h-[640px] overflow-y-auto custom-scrollbar">
              {docs.length === 0 ? (
                <div className="text-center py-10 text-xs text-[#8b949e]">
                  هیچ فایلی ایجاد نشده است.
                </div>
              ) : (
                renderTree(null)
              )}
            </div>
          </div>
        ) : (
          <div className="lg:col-span-1 p-2 bg-[#12151c] border border-[#232733] rounded-2xl shadow-xl flex flex-col items-center justify-start py-4">
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed(false)}
              className="p-2.5 bg-[#161b22] hover:bg-[#21262d] text-[#58a6ff] hover:text-white rounded-xl border border-[#30363d] cursor-pointer flex flex-col items-center gap-2 shadow-md transition-all active:scale-95"
              title="باز کردن پنل پوشه‌ها و جزوات"
            >
              <Folder className="w-5 h-5 text-[#58a6ff]" />
              <span className="text-[10px] [writing-mode:vertical-rl] font-bold tracking-wider">پوشه‌ها و جزوات</span>
            </button>
          </div>
        )}

        {/* MAIN: EDITOR */}
        <div className={`${isSidebarCollapsed ? 'lg:col-span-11' : 'lg:col-span-8 xl:col-span-9'} flex flex-col gap-4 transition-all`}>
          {currentDoc && currentDoc.type === 'file' ? (
            <div className="bg-[#12151c] border border-[#232733] rounded-2xl overflow-hidden flex flex-col shadow-xl">
              {/* Document Title & Actions */}
              <div className="p-4 border-b border-[#21262d] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#161b22]">
                <div className="flex items-center gap-2 flex-1">
                  {isSidebarCollapsed && (
                    <button
                      type="button"
                      onClick={() => setIsSidebarCollapsed(false)}
                      className="p-1.5 rounded-lg bg-[#21262d] hover:bg-[#30363d] text-[#58a6ff] border border-[#30363d] cursor-pointer shrink-0"
                      title="نمایش پنل پوشه‌ها"
                    >
                      <Folder className="w-4 h-4" />
                    </button>
                  )}
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    onBlur={handleTitleBlur}
                    className="text-base font-bold bg-transparent border-0 text-[#f0f3f6] focus:outline-none flex-1"
                    placeholder="عنوان سند..."
                  />
                </div>

                <div className="flex items-center gap-2 justify-end">
                  <span className="text-[11px] text-[#8b949e] font-mono px-2 py-0.5 rounded bg-[#0d1117] border border-[#21262d]">
                    {saveStatus}
                  </span>

                  <button
                    onClick={handleExportTxt}
                    className="px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] rounded-xl text-xs font-medium border border-[#30363d] flex items-center gap-1.5 transition-all cursor-pointer"
                    title="دانلود فایل .txt"
                  >
                    <Download className="w-3.5 h-3.5 text-[#58a6ff]" />
                    <span>خروجی .txt</span>
                  </button>

                  <button
                    onClick={handlePrintPdf}
                    className="px-3.5 py-1.5 bg-[#1f6feb] hover:bg-[#388bfd] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
                    title="خروجی PDF / پرینت"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>خروجی PDF</span>
                  </button>
                </div>
              </div>

              {/* ADVANCED TOOLBAR (RIBBON) */}
              <div className="p-2 border-b border-[#21262d] flex items-center gap-1 flex-wrap bg-[#0d1117]">
                {/* Paragraph Headings */}
                <select
                  onChange={(e) => formatDoc('formatBlock', e.target.value)}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg bg-[#161b22] border border-[#30363d] text-[#c9d1d9] focus:border-[#58a6ff] cursor-pointer"
                  defaultValue="p"
                >
                  <option value="p">پاراگراف عادی</option>
                  <option value="h1">سرتیتر ۱ (بزرگ)</option>
                  <option value="h2">سرتیتر ۲ (متوسط)</option>
                  <option value="h3">سرتیتر ۳ (کوچک)</option>
                </select>

                <div className="w-[1px] h-4 bg-[#30363d] mx-1" />

                {/* Basic Format */}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatDoc('bold')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-white transition-colors cursor-pointer"
                  title="ضخیم (Bold)"
                >
                  <Bold className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatDoc('italic')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-white transition-colors cursor-pointer"
                  title="مورب (Italic)"
                >
                  <Italic className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatDoc('underline')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-white transition-colors cursor-pointer"
                  title="خط زیرین (Underline)"
                >
                  <Underline className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatDoc('strikeThrough')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-white transition-colors cursor-pointer"
                  title="خط‌خورده"
                >
                  <Strikethrough className="w-4 h-4" />
                </button>

                <div className="w-[1px] h-4 bg-[#30363d] mx-1" />

                {/* Alignment */}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatDoc('justifyRight')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-white transition-colors cursor-pointer"
                  title="راست‌چین"
                >
                  <AlignRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatDoc('justifyCenter')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-white transition-colors cursor-pointer"
                  title="وسط‌چین"
                >
                  <AlignCenter className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatDoc('justifyLeft')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-white transition-colors cursor-pointer"
                  title="چپ‌چین"
                >
                  <AlignLeft className="w-4 h-4" />
                </button>

                <div className="w-[1px] h-4 bg-[#30363d] mx-1" />

                {/* Lists - موردی (دایره‌ای) و شماره‌دار (عددی) */}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatDoc('insertUnorderedList')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-[#58a6ff] hover:bg-[#1f6feb]/20 transition-colors cursor-pointer"
                  title="لیست موردی / دایره‌ای (Bullets)"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatDoc('insertOrderedList')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-[#58a6ff] hover:bg-[#1f6feb]/20 transition-colors cursor-pointer"
                  title="لیست شماره‌دار / عددی (Numbers)"
                >
                  <ListOrdered className="w-4 h-4" />
                </button>

                <div className="w-[1px] h-4 bg-[#30363d] mx-1" />

                {/* TABLES & CALLOUTS & CODE */}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setIsTableModalOpen(true)}
                  className="p-1.5 rounded-lg bg-[#1f6feb]/20 text-[#58a6ff] hover:bg-[#1f6feb]/30 border border-[#1f6feb]/40 transition-colors cursor-pointer flex items-center gap-1 px-2"
                  title="افزودن جدول استاندارد"
                >
                  <Table className="w-4 h-4" />
                  <span className="text-[11px] font-bold">جدول</span>
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleInsertCodeBlock}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-white transition-colors cursor-pointer"
                  title="بلوک کد (Code Block)"
                >
                  <Code className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertCallout('info')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#58a6ff] hover:text-white transition-colors cursor-pointer"
                  title="کادر نکته کلیدی"
                >
                  <Info className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatDoc('formatBlock', 'blockquote')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-white transition-colors cursor-pointer"
                  title="نقل قول"
                >
                  <Quote className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => formatDoc('insertHorizontalRule')}
                  className="p-1.5 rounded-lg hover:bg-[#21262d] text-[#c9d1d9] hover:text-white transition-colors cursor-pointer"
                  title="خط جداکننده افقی"
                >
                  <SplitSquareVertical className="w-4 h-4" />
                </button>
              </div>

              {/* EDITOR PAPER CANVAS */}
              <div className="p-8 min-h-[520px] max-h-[700px] overflow-y-auto bg-[#0a0c10] text-[#c9d1d9] custom-scrollbar">
                <div
                  ref={editorRef}
                  contentEditable
                  onInput={handleEditorChange}
                  className="pensiv-doc-editor outline-none min-h-[480px] max-w-none text-right font-sans text-sm leading-relaxed"
                  style={{ direction: 'rtl' }}
                />
              </div>

              {/* Footer status bar */}
              <div className="px-4 py-2.5 bg-[#0d1117] border-t border-[#21262d] text-[11px] text-[#8b949e] flex items-center justify-between">
                <span>محیط جزوه‌نویسی مهندسی | RTL</span>
                <span>آخرین ویرایش: {currentDoc.updatedAt}</span>
              </div>
            </div>
          ) : (
            <div className="p-14 text-center bg-[#12151c] border border-dashed border-[#232733] rounded-2xl">
              <FileText className="w-12 h-12 text-[#2f374a] mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-[#c9d1d9]">هیچ سندی انتخاب نشده است</h3>
              <p className="text-xs text-[#8b949e] mt-1">یک سند از منوی سمت راست انتخاب کنید یا سند جدیدی ایجاد نمایید.</p>
              <button
                onClick={() => {
                  setNewItemType('file');
                  setIsNewItemModalOpen(true);
                }}
                className="mt-4 px-4 py-2 bg-[#1f6feb] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                ایجاد جزوه جدید
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MODAL: INSERT TABLE */}
      {isTableModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="bg-[#161b22] border border-[#30363d] rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-[#f0f3f6] flex items-center gap-2 border-b border-[#21262d] pb-3">
              <Table className="w-4 h-4 text-[#58a6ff]" />
              تنظیمات جدول جدید
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#8b949e] flex items-center gap-1">
                  <Rows className="w-3.5 h-3.5 text-[#58a6ff]" />
                  تعداد سطرها:
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={tableRows}
                  onChange={(e) => setTableRows(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs font-mono text-[#c9d1d9] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#8b949e] flex items-center gap-1">
                  <Columns className="w-3.5 h-3.5 text-[#58a6ff]" />
                  تعداد ستون‌ها:
                </label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={tableCols}
                  onChange={(e) => setTableCols(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-[#30363d] rounded-xl text-xs font-mono text-[#c9d1d9] outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#21262d]">
              <button
                type="button"
                onClick={() => setIsTableModalOpen(false)}
                className="px-3.5 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] text-xs font-medium rounded-xl cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => handleInsertAdvancedTable(tableRows, tableCols)}
                className="px-4 py-1.5 bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-semibold rounded-xl cursor-pointer shadow-sm"
              >
                درج جدول
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: NEW ITEM (FILE OR FOLDER) */}
      {isNewItemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="bg-[#161b22] border border-[#30363d] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-[#f0f3f6] pb-3 border-b border-[#21262d]">
              {newItemType === 'folder' ? 'ایجاد پوشه جدید' : 'ایجاد جزوه و سند جدید'}
            </h3>

            <form onSubmit={handleCreateSubmit} className="space-y-4 pt-1">
              <div>
                <label className="block text-xs font-medium text-[#8b949e] mb-1.5">نوع آیتم</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewItemType('file')}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                      newItemType === 'file' 
                        ? 'bg-[#1f2637] text-[#58a6ff] border-[#2d3a52]' 
                        : 'bg-[#0d1117] text-[#8b949e] border-[#30363d]'
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>سند جزوه</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewItemType('folder')}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                      newItemType === 'folder' 
                        ? 'bg-[#1f2637] text-[#58a6ff] border-[#2d3a52]' 
                        : 'bg-[#0d1117] text-[#8b949e] border-[#30363d]'
                    }`}
                  >
                    <Folder className="w-4 h-4" />
                    <span>پوشه دسته‌بندی</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#8b949e] mb-1.5">
                  نام {newItemType === 'folder' ? 'پوشه' : 'سند'}
                </label>
                <input
                  type="text"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder={newItemType === 'folder' ? 'مثال: جزوات هوش مصنوعی' : 'مثال: جلسه اول یادگیری عمیق'}
                  className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs text-[#c9d1d9] outline-none"
                  autoFocus
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#21262d]">
                <button
                  type="button"
                  onClick={() => setIsNewItemModalOpen(false)}
                  className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] rounded-xl text-xs font-semibold cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#1f6feb] hover:bg-[#388bfd] text-white rounded-xl text-xs font-semibold cursor-pointer shadow-sm"
                >
                  ایجاد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
