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
  SplitSquareVertical, Check, Palette, Sparkles, FileDown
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
  // Find initial file or folder
  const initialFile = docs.find(d => d.type === 'file') || docs[0];
  const [selectedDocId, setSelectedDocId] = useState<string>(initialFile?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    docs.filter(d => d.type === 'folder').forEach(f => {
      init[f.id] = true;
    });
    return init;
  });

  // Modal / Prompt states
  const [isNewItemModalOpen, setIsNewItemModalOpen] = useState(false);
  const [newItemType, setNewItemType] = useState<'file' | 'folder'>('file');
  const [newItemName, setNewItemName] = useState('');
  const [newItemParentId, setNewItemParentId] = useState<string | null>(null);

  // Active Document
  const currentDoc = docs.find(d => d.id === selectedDocId);
  const editorRef = useRef<HTMLDivElement>(null);
  const [docTitle, setDocTitle] = useState(currentDoc?.name || '');
  const [saveStatus, setSaveStatus] = useState<string>('همه تغییرات ذخیره شد');

  // Sync editor content when selection changes
  useEffect(() => {
    if (currentDoc && currentDoc.type === 'file') {
      setDocTitle(currentDoc.name);
      if (editorRef.current && editorRef.current.innerHTML !== currentDoc.content) {
        editorRef.current.innerHTML = sanitizeRichHtml(currentDoc.content || '');
      }
    }
  }, [selectedDocId]);

  // Execute formatting command on contenteditable
  const formatDoc = (cmd: string, val: string | undefined = undefined) => {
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
      setSaveStatus('در دیتابیس ذخیره شد');
    }, 400);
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

  // Add Item
  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;

    onAddDocItem({
      name: newItemName.trim(),
      type: newItemType,
      parentId: newItemParentId,
      content: newItemType === 'file' ? `<h1>${newItemName.trim()}</h1><p>شروع به نوشتن متن جزوه در اینجا کنید...</p>` : undefined
    });

    setNewItemName('');
    setIsNewItemModalOpen(false);
  };

  // Export to .txt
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

  // Export / Print to PDF (using iframe to comply with sandbox constraints)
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
          @page { size: A4; margin: 20mm; }
          body {
            font-family: 'Vazirmatn', sans-serif;
            color: #111827;
            line-height: 1.8;
            padding: 24px;
            direction: rtl;
            text-align: right;
          }
          h1 { font-size: 24pt; color: #1e293b; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 16px; }
          h2 { font-size: 18pt; color: #334155; margin-top: 20px; margin-bottom: 10px; }
          h3 { font-size: 14pt; color: #475569; }
          p { margin-bottom: 12px; font-size: 11pt; }
          ul, ol { padding-right: 24px; margin-bottom: 14px; }
          li { margin-bottom: 6px; }
          table { width: 100%; border-collapse: collapse; margin: 16px 0; }
          table, th, td { border: 1px solid #cbd5e1; }
          th, td { padding: 8px 12px; text-align: right; }
          th { background: #f8fafc; font-weight: bold; }
          blockquote { border-right: 4px solid #6366f1; padding: 8px 16px; background: #f1f5f9; margin: 16px 0; font-style: italic; }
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

  // Insert Table helper
  const handleInsertTable = () => {
    const tableHtml = `
      <table style="width: 100%; border-collapse: collapse; margin: 12px 0;" border="1">
        <thead>
          <tr style="background: rgba(148, 163, 184, 0.2);">
            <th style="padding: 8px; border: 1px solid #94a3b8;">ستون اول</th>
            <th style="padding: 8px; border: 1px solid #94a3b8;">ستون دوم</th>
            <th style="padding: 8px; border: 1px solid #94a3b8;">توضیحات</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="padding: 8px; border: 1px solid #94a3b8;">مورد ۱</td>
            <td style="padding: 8px; border: 1px solid #94a3b8;">مقدار</td>
            <td style="padding: 8px; border: 1px solid #94a3b8;">—</td>
          </tr>
        </tbody>
      </table>
      <p></p>
    `;
    formatDoc('insertHTML', tableHtml);
  };

  // Render directory tree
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
                  className="flex items-center justify-between p-2 rounded-xl hover:bg-stone-200/50 dark:hover:bg-white/5 cursor-pointer text-xs font-bold text-stone-700 dark:text-stone-300 group"
                  style={{ marginRight: `${depth * 14}px` }}
                >
                  <div 
                    onClick={() => toggleFolder(item.id)}
                    className="flex items-center gap-2 flex-1 overflow-hidden"
                  >
                    {isExpanded ? <ChevronDown className="w-3.5 h-3.5 text-stone-400" /> : <ChevronRight className="w-3.5 h-3.5 text-stone-400" />}
                    <Folder className="w-4 h-4 text-indigo-500 fill-indigo-500/20 shrink-0" />
                    <span className="truncate">{item.name}</span>
                  </div>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => {
                        setNewItemParentId(item.id);
                        setNewItemType('file');
                        setIsNewItemModalOpen(true);
                      }}
                      className="p-1 hover:bg-indigo-500/20 text-indigo-500 rounded"
                      title="سند جدید در این پوشه"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDeleteDocItem(item.id)}
                      className="p-1 hover:bg-rose-500/20 text-stone-400 hover:text-rose-500 rounded"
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
            const isSelected = selectedDocId === item.id;
            return (
              <div
                key={item.id}
                onClick={() => setSelectedDocId(item.id)}
                className={`flex items-center justify-between p-2 rounded-xl cursor-pointer text-xs transition-all group ${
                  isSelected
                    ? 'bg-indigo-600 text-white font-bold shadow-xs'
                    : 'text-stone-650 dark:text-stone-300 hover:bg-stone-200/50 dark:hover:bg-white/5'
                }`}
                style={{ marginRight: `${depth * 14}px` }}
              >
                <div className="flex items-center gap-2 flex-1 overflow-hidden">
                  <FileText className={`w-4 h-4 shrink-0 ${isSelected ? 'text-white' : 'text-stone-400'}`} />
                  <span className="truncate">{item.name}</span>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteDocItem(item.id);
                  }}
                  className={`p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity ${
                    isSelected ? 'hover:bg-white/20 text-white' : 'text-stone-400 hover:text-rose-500 hover:bg-rose-500/10'
                  }`}
                  title="حذف سند"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          }
        })}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-12 animate-fade-in" id="docs-manager-view">
      {/* TOP HEADER */}
      <div className="glass-card p-6 rounded-2xl border border-stone-200/60 dark:border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-stone-900 dark:text-stone-100 flex items-center gap-2.5">
            <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl">
              <FileText className="w-5 h-5" />
            </div>
            سیستم جزوه‌نویسی و ادیتور اسناد
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
            ویرایشگر قدرتمند متنی به سبک ورد، سازمان‌دهی دایرکتوری درختی، ذخیره دیتابیس و خروجی PDF
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => {
              setNewItemParentId(null);
              setNewItemType('folder');
              setIsNewItemModalOpen(true);
            }}
            className="px-3 py-2 glass-btn rounded-xl text-xs font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1.5"
          >
            <FolderPlus className="w-4 h-4 text-indigo-500" />
            <span>پوشه جدید</span>
          </button>
          <button
            onClick={() => {
              setNewItemParentId(null);
              setNewItemType('file');
              setIsNewItemModalOpen(true);
            }}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>سند جدید</span>
          </button>
        </div>
      </div>

      {/* MAIN TWO-COLUMN WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* SIDEBAR: DIRECTORY TREE */}
        <div className="lg:col-span-4 xl:col-span-3 glass-card rounded-2xl border border-stone-200/60 dark:border-white/10 p-4">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-stone-200/60 dark:border-white/10">
            <div className="text-xs font-bold text-stone-850 dark:text-stone-100 flex items-center gap-2">
              <Folder className="w-4 h-4 text-indigo-500" />
              <span>دایرکتوری فایل‌ها و جزوات</span>
            </div>
          </div>

          {/* Tree View */}
          <div className="space-y-1 max-h-[600px] overflow-y-auto">
            {docs.length === 0 ? (
              <div className="text-center py-8 text-xs text-stone-400">
                هیچ فایلی ایجاد نشده است.
              </div>
            ) : (
              renderTree(null)
            )}
          </div>
        </div>

        {/* MAIN: WORD-LIKE RICH TEXT EDITOR */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-4">
          {currentDoc && currentDoc.type === 'file' ? (
            <div className="glass-card rounded-2xl border border-stone-200/60 dark:border-white/10 overflow-hidden flex flex-col shadow-sm">
              {/* Document Header & Title */}
              <div className="p-4 border-b border-stone-200/60 dark:border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white/40 dark:bg-black/20">
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  onBlur={handleTitleBlur}
                  className="text-base font-black bg-transparent border-0 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-0 flex-1"
                  placeholder="عنوان سند..."
                />

                <div className="flex items-center gap-2 justify-end">
                  <span className="text-[11px] text-stone-400 font-mono">
                    {saveStatus}
                  </span>

                  <button
                    onClick={handleExportTxt}
                    className="px-3 py-1.5 glass-btn rounded-xl text-xs font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1.5"
                    title="دانلود فایل متن بدون فرمت"
                  >
                    <Download className="w-3.5 h-3.5 text-stone-500" />
                    <span>خروجی .txt</span>
                  </button>

                  <button
                    onClick={handlePrintPdf}
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm active:scale-95"
                    title="چاپ یا ذخیره به صورت PDF"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>خروجی PDF</span>
                  </button>
                </div>
              </div>

              {/* WORD RIBBON / TOOLBAR */}
              <div className="p-2 border-b border-stone-200/60 dark:border-white/10 flex items-center gap-1 flex-wrap bg-stone-100/60 dark:bg-stone-900/60">
                {/* Paragraph Styles */}
                <select
                  onChange={(e) => formatDoc('formatBlock', e.target.value)}
                  className="px-2 py-1 text-xs font-bold rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-200 focus:outline-none"
                  defaultValue="p"
                >
                  <option value="p">پاراگراف عادی</option>
                  <option value="h1">سرتیتر بزرگ (H1)</option>
                  <option value="h2">سرتیتر دوم (H2)</option>
                  <option value="h3">سرتیتر سوم (H3)</option>
                </select>

                <div className="w-[1px] h-5 bg-stone-300 dark:bg-white/10 mx-1" />

                {/* Bold, Italic, Underline, Strike */}
                <button
                  type="button"
                  onClick={() => formatDoc('bold')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300 font-bold"
                  title="ضخیم (Ctrl+B)"
                >
                  <Bold className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => formatDoc('italic')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="مورب (Ctrl+I)"
                >
                  <Italic className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => formatDoc('underline')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="خط زیرین (Ctrl+U)"
                >
                  <Underline className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => formatDoc('strikeThrough')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="خط‌خورده"
                >
                  <Strikethrough className="w-4 h-4" />
                </button>

                <div className="w-[1px] h-5 bg-stone-300 dark:bg-white/10 mx-1" />

                {/* Alignment */}
                <button
                  type="button"
                  onClick={() => formatDoc('justifyRight')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="راست‌چین"
                >
                  <AlignRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => formatDoc('justifyCenter')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="وسط‌چین"
                >
                  <AlignCenter className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => formatDoc('justifyLeft')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="چپ‌چین"
                >
                  <AlignLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => formatDoc('justifyFull')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="تراز کامل"
                >
                  <AlignJustify className="w-4 h-4" />
                </button>

                <div className="w-[1px] h-5 bg-stone-300 dark:bg-white/10 mx-1" />

                {/* Lists & Insert */}
                <button
                  type="button"
                  onClick={() => formatDoc('insertUnorderedList')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="لیست نشانه‌دار"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => formatDoc('insertOrderedList')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="لیست شماره‌دار"
                >
                  <ListOrdered className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => formatDoc('formatBlock', 'blockquote')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="نقل قول"
                >
                  <Quote className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleInsertTable}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="افزودن جدول"
                >
                  <Table className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => formatDoc('insertHorizontalRule')}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-white/10 text-stone-700 dark:text-stone-300"
                  title="خط جداکننده افقی"
                >
                  <SplitSquareVertical className="w-4 h-4" />
                </button>
              </div>

              {/* EDITOR PAPER CANVAS */}
              <div className="p-8 min-h-[500px] max-h-[700px] overflow-y-auto bg-white/70 dark:bg-stone-950/60 text-stone-900 dark:text-stone-100">
                <div
                  ref={editorRef}
                  contentEditable
                  onInput={handleEditorChange}
                  className="outline-none min-h-[460px] prose dark:prose-invert max-w-none text-right font-sans text-sm leading-relaxed"
                  style={{ direction: 'rtl' }}
                />
              </div>

              {/* Footer status bar */}
              <div className="px-4 py-2 bg-stone-100/60 dark:bg-stone-900/60 border-t border-stone-200/60 dark:border-white/10 text-[11px] text-stone-500 dark:text-stone-400 flex items-center justify-between">
                <span>زبان سند: فارسی (RTL)</span>
                <span>آخرین ویرایش: {currentDoc.updatedAt}</span>
              </div>
            </div>
          ) : (
            <div className="glass-card p-12 text-center rounded-2xl border border-stone-200/60 dark:border-white/10">
              <FileText className="w-12 h-12 text-indigo-400 mx-auto mb-3 opacity-50" />
              <h3 className="text-base font-bold text-stone-700 dark:text-stone-300">هیچ سندی انتخاب نشده است</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">یک سند از منوی درختی سمت راست انتخاب کنید یا یک سند تازه بسازید.</p>
              <button
                onClick={() => {
                  setNewItemType('file');
                  setIsNewItemModalOpen(true);
                }}
                className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                ایجاد سند جزوه جدید
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MODAL: NEW ITEM (FILE OR FOLDER) */}
      {isNewItemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="modal-card rounded-2xl max-w-md w-full p-6 animate-scale-in">
            <h3 className="text-base font-bold pb-3 border-b border-stone-200 dark:border-stone-800">
              {newItemType === 'folder' ? 'ایجاد پوشه جدید' : 'ایجاد سند و جزوه جدید'}
            </h3>

            <form onSubmit={handleCreateSubmit} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-bold mb-1">نوع آیتم</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewItemType('file')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border ${
                      newItemType === 'file' 
                        ? 'bg-indigo-600 text-white border-indigo-600' 
                        : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>سند جزوه (.doc)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewItemType('folder')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border ${
                      newItemType === 'folder' 
                        ? 'bg-indigo-600 text-white border-indigo-600' 
                        : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    <Folder className="w-4 h-4" />
                    <span>پوشه دسته‌بندی</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">نام *</label>
                <input
                  type="text"
                  required
                  value={newItemName}
                  onChange={e => setNewItemName(e.target.value)}
                  placeholder={newItemType === 'folder' ? 'مثال: جزوات نیم‌سال اول' : 'مثال: درس هوش مصنوعی'}
                  className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">پوشه والد</label>
                <select
                  value={newItemParentId || ''}
                  onChange={e => setNewItemParentId(e.target.value || null)}
                  className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                >
                  <option value="">دایرکتوری ریشه (Root)</option>
                  {docs.filter(d => d.type === 'folder').map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsNewItemModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 shadow-md"
                >
                  ایجاد در دایرکتوری
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
