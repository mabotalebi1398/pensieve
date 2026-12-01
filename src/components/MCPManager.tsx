import React, { useState, useEffect } from 'react';
import { 
  Server, 
  Plus, 
  Trash2, 
  CheckCircle, 
  AlertCircle, 
  Power, 
  Terminal, 
  Globe, 
  RefreshCw,
  Cpu,
  Info,
  Copy,
  Check,
  RotateCcw,
  Code2,
  Sparkles,
  Bot
} from 'lucide-react';
import { MCPServerConfig } from '../types';
import { apiFetch } from '../lib/secureKey';
import { DEFAULT_MCP_SERVERS } from '../utils';

interface MCPManagerProps {
  servers: MCPServerConfig[];
  onUpdateServers: (servers: MCPServerConfig[]) => void;
}

export default function MCPManager({ servers, onUpdateServers }: MCPManagerProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'antigravity' | 'claude' | 'codex' | 'universal'>('universal');
  const [configMode, setConfigMode] = useState<'network' | 'stdio' | 'npm'>('network');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [serverInfo, setServerInfo] = useState<{
    platform: string;
    cwd: string;
    scriptPath: string;
    port: number;
    httpRpcUrl: string;
    sseUrl: string;
  } | null>(null);

  useEffect(() => {
    apiFetch('/api/mcp/info')
      .then(res => res.json())
      .then(data => {
        if (data.ok) setServerInfo(data);
      })
      .catch(() => {});
  }, []);

  const [name, setName] = useState('');
  const [transport, setTransport] = useState<'stdio' | 'sse' | 'http'>('stdio');
  const [command, setCommand] = useState('node');
  const [argsStr, setArgsStr] = useState('scripts/pensiv-mcp.cjs --agent=universal');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ id: string; ok: boolean; message: string } | null>(null);

  const handleAddServer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newServer: MCPServerConfig = {
      id: 'mcp_' + Date.now(),
      name: name.trim(),
      transport,
      command: transport === 'stdio' ? command.trim() : undefined,
      args: transport === 'stdio' && argsStr.trim() ? argsStr.trim().split(/\s+/) : undefined,
      url: transport !== 'stdio' ? url.trim() : undefined,
      description: description.trim() || undefined,
      enabled: true,
      status: 'disconnected',
    };

    onUpdateServers([...servers, newServer]);
    setName('');
    setCommand('node');
    setArgsStr('scripts/pensiv-mcp.cjs --agent=universal');
    setUrl('');
    setDescription('');
    setIsAdding(false);
  };

  const handleDeleteServer = (id: string) => {
    onUpdateServers(servers.filter(s => s.id !== id));
  };

  const handleToggleServer = (id: string) => {
    onUpdateServers(
      servers.map(s => (s.id === id ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const handleRestoreDefaults = () => {
    const existingIds = new Set(servers.map(s => s.id));
    const toAdd = DEFAULT_MCP_SERVERS.filter(d => !existingIds.has(d.id));
    if (toAdd.length > 0) {
      onUpdateServers([...servers, ...toAdd]);
    } else {
      onUpdateServers(DEFAULT_MCP_SERVERS);
    }
  };

  const handleTestConnection = async (server: MCPServerConfig) => {
    setTestingId(server.id);
    setTestResult(null);

    try {
      const res = await apiFetch('/api/mcp/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transport: server.transport,
          url: server.url,
          command: server.command,
          args: server.args,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setTestResult({
          id: server.id,
          ok: true,
          message: data.note || 'ارتباط با سرور MCP با موفقیت برقرار شد.',
        });
        onUpdateServers(
          servers.map(s =>
            s.id === server.id
              ? { ...s, status: 'connected', lastPing: new Date().toLocaleTimeString('fa-IR') }
              : s
          )
        );
      } else {
        setTestResult({
          id: server.id,
          ok: false,
          message: data.error || 'خطا در ارتباط با سرور MCP',
        });
        onUpdateServers(
          servers.map(s =>
            s.id === server.id ? { ...s, status: 'error' } : s
          )
        );
      }
    } catch (err: any) {
      setTestResult({
        id: server.id,
        ok: false,
        message: err.message || 'خطای شبکه یا سرور در دسترس نیست',
      });
      onUpdateServers(
        servers.map(s =>
          s.id === server.id ? { ...s, status: 'error' } : s
        )
      );
    } finally {
      setTestingId(null);
    }
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  // Config templates for Claude, Codex/Cursor, Antigravity, and Universal (OS-agnostic & dynamic)
  const getConfigSnippet = (
    target: 'antigravity' | 'claude' | 'codex' | 'universal',
    mode: 'network' | 'stdio' | 'npm'
  ) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:3000';
    const sseUrl = serverInfo?.sseUrl || `${origin}/api/mcp/sse`;
    const dynamicScript = serverInfo?.scriptPath || (serverInfo?.platform === 'win32' ? '.\\scripts\\pensiv-mcp.cjs' : './scripts/pensiv-mcp.cjs');

    if (mode === 'network') {
      // 100% OS-Agnostic and pathless: works universally on Windows, macOS, Linux, Docker, etc.
      return JSON.stringify({
        mcpServers: {
          "pensiv": {
            "url": sseUrl
          }
        }
      }, null, 2);
    }

    if (mode === 'npm') {
      return JSON.stringify({
        mcpServers: {
          [`pensiv-${target}`]: {
            "command": "npm",
            "args": ["run", "mcp", "--", `--agent=${target}`]
          }
        }
      }, null, 2);
    }

    // Dynamic Stdio tailored automatically to current machine and OS
    return JSON.stringify({
      mcpServers: {
        [`pensiv-${target}`]: {
          "command": "node",
          "args": [
            dynamicScript,
            `--agent=${target}`
          ]
        }
      }
    }, null, 2);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12" dir="rtl">
      {/* HEADER SECTION - ANTIGRAVITY DARK STYLE */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 bg-[#12151c] border border-[#232733] rounded-2xl shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-[#1e2330] text-[#58a6ff] rounded-xl border border-[#2f374a]">
            <Cpu className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#f0f3f6] flex items-center gap-2">
              مدیریت سرورهای MCP (Model Context Protocol)
              <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-full bg-[#1e2330] text-[#8b949e] border border-[#2f374a]">
                {servers.length} سرور فعال
              </span>
            </h2>
            <p className="text-xs text-[#8b949e] mt-1">
              اتصال بومی و استاندارد ذهن دوم Pensiv به هوش مصنوعی (Google Antigravity, Claude, Codex, Cursor)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsConfigModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] text-xs font-semibold rounded-xl border border-[#30363d] transition-all cursor-pointer shadow-xs active:scale-95"
            title="مشاهده و کپی کانفیگ JSON برای کلاد، کدکس و آنتی‌گرویتی"
          >
            <Code2 className="w-4 h-4 text-[#58a6ff]" />
            <span>کانفیگ ایجنت‌ها (JSON)</span>
          </button>

          <button
            onClick={handleRestoreDefaults}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#1b202c] hover:bg-[#252c3d] text-[#8b949e] hover:text-[#c9d1d9] text-xs font-semibold rounded-xl border border-[#2b3345] transition-all cursor-pointer shadow-xs active:scale-95"
            title="بازیابی و افزودن سرورهای پیش‌فرض پیش‌بینی‌شده"
          >
            <RotateCcw className="w-4 h-4" />
            <span>سرورهای پیش‌فرض</span>
          </button>

          <button
            onClick={() => setIsAdding(!isAdding)}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-semibold rounded-xl transition-all shadow-md active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            افزودن سرور
          </button>
        </div>
      </div>

      {/* AGENTS COMPATIBILITY HIGHLIGHT BANNER */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-[#161b22] border border-[#30363d] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1">
                <span>Google Antigravity</span>
                <Sparkles className="w-3 h-3 text-emerald-400" />
              </div>
              <div className="text-[10px] text-stone-400 font-mono">Core IDE & CLI Ready</div>
            </div>
          </div>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-bold border border-emerald-500/20">
            سازگار
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-[#161b22] border border-[#30363d] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1">
                <span>Anthropic Claude</span>
                <Bot className="w-3 h-3 text-amber-400" />
              </div>
              <div className="text-[10px] text-stone-400 font-mono">Desktop & Code Protocol</div>
            </div>
          </div>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 font-bold border border-amber-500/20">
            سازگار
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-[#161b22] border border-[#30363d] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1">
                <span>OpenAI Codex / Cursor</span>
                <Terminal className="w-3 h-3 text-blue-400" />
              </div>
              <div className="text-[10px] text-stone-400 font-mono">Dev Agent Integration</div>
            </div>
          </div>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 font-bold border border-blue-500/20">
            سازگار
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-[#161b22] border border-[#30363d] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-2.5 h-2.5 rounded-full bg-purple-500" />
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-1">
                <span>Universal Agent Hub</span>
                <Globe className="w-3 h-3 text-purple-400" />
              </div>
              <div className="text-[10px] text-stone-400 font-mono">Stdio & HTTP / SSE</div>
            </div>
          </div>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 font-bold border border-purple-500/20">
            جامع
          </span>
        </div>
      </div>

      {/* NEW SERVER MODAL / DRAWER */}
      {isAdding && (
        <form onSubmit={handleAddServer} className="p-5 bg-[#161b22] border border-[#30363d] rounded-2xl space-y-4 shadow-xl">
          <h3 className="text-sm font-bold text-[#f0f3f6] flex items-center gap-2 border-b border-[#21262d] pb-3">
            <Server className="w-4 h-4 text-[#58a6ff]" />
            مشخصات سرور MCP جدید
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#8b949e]">نام سرور</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="مثال: Antigravity Custom Bridge یا Claude Tools"
                className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs text-[#c9d1d9] outline-none"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#8b949e]">نوع ترنسپورت (Transport)</label>
              <select
                value={transport}
                onChange={e => setTransport(e.target.value as any)}
                className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs text-[#c9d1d9] outline-none cursor-pointer"
              >
                <option value="stdio">Stdio (اجرای محلی CLI - استاندارد اصلی)</option>
                <option value="sse">SSE (Server-Sent Events وب‌سوکت و وب)</option>
                <option value="http">HTTP Streaming</option>
              </select>
            </div>
          </div>

          {transport === 'stdio' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#8b949e] flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-[#58a6ff]" />
                  دستور اجرایی (Command)
                </label>
                <input
                  type="text"
                  value={command}
                  onChange={e => setCommand(e.target.value)}
                  placeholder="node"
                  className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs font-mono text-[#c9d1d9] outline-none"
                  dir="ltr"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#8b949e]">آرگومان‌ها (Arguments)</label>
                <input
                  type="text"
                  value={argsStr}
                  onChange={e => setArgsStr(e.target.value)}
                  placeholder="scripts/pensiv-mcp.cjs --agent=universal"
                  className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs font-mono text-[#c9d1d9] outline-none"
                  dir="ltr"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#8b949e] flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#58a6ff]" />
                آدرس سرور (Endpoint URL)
              </label>
              <input
                type="url"
                value={url}
                onChange={e => setUrl(e.target.value)}
                placeholder="http://127.0.0.1:3000/api/mcp/sse"
                className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs font-mono text-[#c9d1d9] outline-none"
                dir="ltr"
                required
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#8b949e]">توضیحات اختیاری</label>
            <input
              type="text"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="توضیح هدف سرور و محیط مورد استفاده..."
              className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] focus:border-[#58a6ff] rounded-xl text-xs text-[#c9d1d9] outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#21262d]">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-[#c9d1d9] text-xs font-semibold rounded-xl cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-[#238636] hover:bg-[#2ea043] text-white text-xs font-semibold rounded-xl cursor-pointer shadow-sm"
            >
              ثبت سرور
            </button>
          </div>
        </form>
      )}

      {/* SERVERS LIST */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {servers.map(server => {
          const isAntigravity = server.name.toLowerCase().includes('antigravity');
          const isClaude = server.name.toLowerCase().includes('claude');
          const isCodex = server.name.toLowerCase().includes('codex') || server.name.toLowerCase().includes('cursor');
          const isUniversal = server.name.toLowerCase().includes('universal') || server.name.toLowerCase().includes('همه');

          return (
            <div
              key={server.id}
              className={`p-5 rounded-2xl border transition-all ${
                server.enabled
                  ? 'bg-[#12151c] border-[#252b3b] shadow-lg hover:border-indigo-500/40'
                  : 'bg-[#0d1017]/60 border-[#1b202c] opacity-60'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl border ${
                    server.transport === 'stdio'
                      ? 'bg-[#161b26] text-[#58a6ff] border-[#283247]'
                      : 'bg-[#19221e] text-[#3fb950] border-[#223d2b]'
                  }`}>
                    {server.transport === 'stdio' ? <Terminal className="w-5 h-5" /> : <Globe className="w-5 h-5" />}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#f0f3f6] flex items-center gap-2 flex-wrap">
                      {server.name}
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-[#1f2430] text-[#8b949e] border border-[#2d3446]">
                        {server.transport.toUpperCase()}
                      </span>
                      {isAntigravity && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          Antigravity
                        </span>
                      )}
                      {isClaude && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                          Claude
                        </span>
                      )}
                      {isCodex && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                          Codex/Cursor
                        </span>
                      )}
                      {isUniversal && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">
                          All Agents
                        </span>
                      )}
                    </h4>
                    {server.description && (
                      <p className="text-xs text-[#8b949e] mt-1 leading-relaxed">{server.description}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleServer(server.id)}
                    title={server.enabled ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                    className={`p-2 rounded-lg border transition-all cursor-pointer ${
                      server.enabled
                        ? 'bg-[#238636]/20 text-[#3fb950] border-[#238636]/40 hover:bg-[#238636]/30'
                        : 'bg-[#21262d] text-[#8b949e] border-[#30363d] hover:bg-[#30363d]'
                    }`}
                  >
                    <Power className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteServer(server.id)}
                    title="حذف سرور"
                    className="p-2 rounded-lg bg-[#da3633]/15 text-[#f85149] border border-[#da3633]/30 hover:bg-[#da3633]/25 transition-all cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* DETAILS VIEW */}
              <div className="mt-4 p-3 bg-[#0a0d14] rounded-xl border border-[#1d2230] text-xs font-mono text-[#8b949e] overflow-x-auto space-y-1" dir="ltr">
                {server.transport === 'stdio' ? (
                  <div>
                    <span className="text-[#58a6ff]">$</span> {server.command} {server.args?.join(' ')}
                  </div>
                ) : (
                  <div>
                    <span className="text-[#3fb950]">URL:</span> {server.url}
                  </div>
                )}
              </div>

              {/* FOOTER & TEST ACTION */}
              <div className="mt-4 pt-3 border-t border-[#1e2330] flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${
                    server.status === 'connected' ? 'bg-[#3fb950]' : server.status === 'error' ? 'bg-[#f85149]' : 'bg-[#8b949e]'
                  }`} />
                  <span className="text-[11px] text-[#8b949e]">
                    {server.status === 'connected' ? 'متصل' : server.status === 'error' ? 'خطا در ارتباط' : 'آماده تست'}
                    {server.lastPing && ` (${server.lastPing})`}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleTestConnection(server)}
                  disabled={testingId === server.id}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1b202c] hover:bg-[#262c3d] text-[#c9d1d9] rounded-lg border border-[#2b3345] transition-all cursor-pointer active:scale-95 disabled:opacity-50 text-[11px]"
                >
                  <RefreshCw className={`w-3 h-3 ${testingId === server.id ? 'animate-spin text-[#58a6ff]' : ''}`} />
                  تست اتصال
                </button>
              </div>

              {testResult && testResult.id === server.id && (
                <div className={`mt-3 p-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                  testResult.ok
                    ? 'bg-[#238636]/15 border-[#238636]/30 text-[#3fb950]'
                    : 'bg-[#da3633]/15 border-[#da3633]/30 text-[#f85149]'
                }`}>
                  {testResult.ok ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{testResult.message}</span>
                </div>
              )}
            </div>
          );
        })}

        {servers.length === 0 && (
          <div className="col-span-full py-16 text-center bg-[#12151c] border border-dashed border-[#232733] rounded-2xl">
            <Server className="w-12 h-12 text-[#2f374a] mx-auto mb-3" />
            <h4 className="text-sm font-semibold text-[#c9d1d9]">هیچ سرور MCP ثبت نشده است</h4>
            <p className="text-xs text-[#8b949e] mt-1 max-w-sm mx-auto">
              می‌توانید با زدن دکمه «سرورهای پیش‌فرض»، سرورهای آماده برای کلاد، کدکس و آنتی‌گرویتی را اضافه کنید.
            </p>
            <button
              onClick={handleRestoreDefaults}
              className="mt-4 px-4 py-2 bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>افزودن سرورهای پیش‌فرض</span>
            </button>
          </div>
        )}
      </div>

      {/* CONFIGURATION EXPORT MODAL */}
      {isConfigModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="modal-card rounded-2xl max-w-2xl w-full p-6 bg-[#161b22] border border-[#30363d] shadow-2xl animate-scale-in" dir="rtl">
            <div className="flex items-center justify-between pb-4 border-b border-[#30363d]">
              <div className="flex items-center gap-2">
                <Code2 className="w-5 h-5 text-[#58a6ff]" />
                <h3 className="text-base font-bold text-white">
                  کانفیگ آماده JSON برای اتصال مستقیم به ایجنت‌ها
                </h3>
              </div>
              <button
                onClick={() => setIsConfigModalOpen(false)}
                className="text-stone-400 hover:text-white p-1 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-stone-400 mt-3 leading-relaxed">
              این کانفیگ‌ها را مستقیماً در فایل پیکربندی MCP کلاینت هوش مصنوعی خود (Claude Desktop، Cursor یا Antigravity) جای‌گذاری کنید:
            </p>

            {/* TABS FOR AGENTS */}
            <div className="flex gap-2 mt-4 pb-2 border-b border-[#30363d] overflow-x-auto">
              <button
                onClick={() => setActiveTab('universal')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'universal'
                    ? 'bg-[#1f6feb] text-white shadow-xs'
                    : 'text-stone-400 hover:text-stone-200 bg-[#21262d]'
                }`}
              >
                🌐 همه محیط‌ها (Universal)
              </button>
              <button
                onClick={() => setActiveTab('antigravity')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'antigravity'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-stone-400 hover:text-stone-200 bg-[#21262d]'
                }`}
              >
                🪐 Google Antigravity
              </button>
              <button
                onClick={() => setActiveTab('claude')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'claude'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-stone-400 hover:text-stone-200 bg-[#21262d]'
                }`}
              >
                🟠 Claude Desktop & Code
              </button>
              <button
                onClick={() => setActiveTab('codex')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'codex'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-stone-400 hover:text-stone-200 bg-[#21262d]'
                }`}
              >
                ⚡ OpenAI Codex / Cursor
              </button>
            </div>

            {/* CONNECTION MODE SELECTOR */}
            <div className="flex flex-wrap items-center gap-2 mt-3 p-1.5 bg-[#0d1117] rounded-xl border border-[#21262d]">
              <button
                type="button"
                onClick={() => setConfigMode('network')}
                className={`flex-1 min-w-[200px] py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  configMode === 'network'
                    ? 'bg-[#1f6feb] text-white shadow-xs'
                    : 'text-[#8b949e] hover:text-[#c9d1d9]'
                }`}
              >
                <Globe className="w-3.5 h-3.5 text-cyan-400" />
                <span>روش ۱: شبکه Universal (بدون مسیر فایل و مستقل از OS)</span>
              </button>
              <button
                type="button"
                onClick={() => setConfigMode('stdio')}
                className={`flex-1 min-w-[170px] py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  configMode === 'stdio'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-[#8b949e] hover:text-[#c9d1d9]'
                }`}
              >
                <Terminal className="w-3.5 h-3.5 text-purple-300" />
                <span>روش ۲: خط‌فرمان Stdio (مسیر خودکار سیستم)</span>
              </button>
              <button
                type="button"
                onClick={() => setConfigMode('npm')}
                className={`py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  configMode === 'npm'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-[#8b949e] hover:text-[#c9d1d9]'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 text-emerald-300" />
                <span>روش ۳: دستور NPM</span>
              </button>
            </div>

            {/* CODE BOX */}
            <div className="mt-4 relative">
              <pre className="p-4 rounded-xl bg-[#0a0d14] border border-[#21262d] text-xs font-mono text-[#58a6ff] overflow-x-auto max-h-[260px]" dir="ltr">
                {getConfigSnippet(activeTab, configMode)}
              </pre>

              <button
                onClick={() => copyToClipboard(getConfigSnippet(activeTab, configMode), `${activeTab}_${configMode}`)}
                className="absolute top-3 right-3 px-3 py-1.5 bg-[#21262d] hover:bg-[#30363d] text-white text-xs font-bold rounded-lg border border-[#30363d] flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                {copiedKey === `${activeTab}_${configMode}` ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">کپی شد!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>کپی کانفیگ JSON</span>
                  </>
                )}
              </button>
            </div>

            {/* INSTRUCTIONS */}
            <div className="mt-4 p-3.5 bg-[#0d1117] rounded-xl border border-[#21262d] text-xs text-stone-400 space-y-2">
              <div className="font-bold text-stone-200 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-[#58a6ff]" />
                {configMode === 'network' ? 'ویژگی برجسته روش شبکه (Universal HTTP/SSE):' : 'تطبیق خودکار با سیستم‌عامل:'}
              </div>
              {configMode === 'network' ? (
                <div className="text-emerald-400 leading-relaxed">
                  ✓ این روش ۱۰۰٪ مستقل از سیستم‌عامل است. چه روی ویندوز، مک، لینوکس یا سرور باشید، به هیچ مسیر فایلی وابسته نیست و تمام دستورات Pensiv را مستقیماً از طریق پروتکل MCP در اختیار ایجنت قرار می‌دهد.
                </div>
              ) : (
                <div className="text-purple-300 leading-relaxed">
                  ✓ مسیر اسکریپت به صورت پویا متناسب با ماشین فعلی شما ({serverInfo?.platform || 'محیط جاری'}) خوانده شده است؛ لذا هر کاربر دیگری نیز بدون تغییر دستی می‌تواند از آن استفاده کند.
                </div>
              )}
              <div className="pt-1.5 border-t border-[#21262d] text-[#8b949e] space-y-1">
                {activeTab === 'claude' && (
                  <div>• فایل پیکربندی در Claude Desktop: <code className="text-[#58a6ff] font-mono">claude_desktop_config.json</code></div>
                )}
                {activeTab === 'codex' && (
                  <div>• فایل پیکربندی در Cursor IDE: <code className="text-[#58a6ff] font-mono">.cursor/mcp.json</code> در ریشه پروژه</div>
                )}
                {activeTab === 'antigravity' && (
                  <div>• فایل پیکربندی در Antigravity: <code className="text-[#58a6ff] font-mono">mcp_config.json</code></div>
                )}
                {activeTab === 'universal' && (
                  <div>• آدرس سرور یکپارچه: <code className="text-[#58a6ff] font-mono">{serverInfo?.sseUrl || 'http://127.0.0.1:3000/api/mcp/sse'}</code></div>
                )}
              </div>
            </div>

            <div className="flex justify-end mt-5 pt-3 border-t border-[#30363d]">
              <button
                onClick={() => setIsConfigModalOpen(false)}
                className="px-4 py-2 bg-[#21262d] hover:bg-[#30363d] text-white rounded-xl text-xs font-bold"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
