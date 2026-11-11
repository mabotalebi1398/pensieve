import React, { useState } from 'react';
import { 
  Server, 
  Plus, 
  Trash2, 
  Activity, 
  CheckCircle, 
  AlertCircle, 
  Power, 
  Terminal, 
  Globe, 
  RefreshCw,
  Cpu,
  Layers,
  Info
} from 'lucide-react';
import { MCPServerConfig } from '../types';
import { apiFetch } from '../lib/secureKey';

interface MCPManagerProps {
  servers: MCPServerConfig[];
  onUpdateServers: (servers: MCPServerConfig[]) => void;
}

export default function MCPManager({ servers, onUpdateServers }: MCPManagerProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');
  const [transport, setTransport] = useState<'stdio' | 'sse' | 'http'>('stdio');
  const [command, setCommand] = useState('');
  const [argsStr, setArgsStr] = useState('');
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
    setCommand('');
    setArgsStr('');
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

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12" dir="rtl">
      {/* HEADER SECTION - ANTIGRAVITY STYLE */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-[#12151c] border border-[#232733] rounded-2xl shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-[#1e2330] text-[#58a6ff] rounded-xl border border-[#2f374a]">
            <Cpu className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#f0f3f6] flex items-center gap-2">
              مدیریت سرورهای MCP (Model Context Protocol)
              <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-full bg-[#1e2330] text-[#8b949e] border border-[#2f374a]">
                {servers.length} سرور
              </span>
            </h2>
            <p className="text-xs text-[#8b949e] mt-1">
              مدیریت منابع، ابزارها و اتصالات پروتکل استاندارد باز MCP به روش محیط گوگل آنتی‌گرویتی
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsAdding(!isAdding)}
          className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#1f6feb] hover:bg-[#388bfd] text-white text-xs font-semibold rounded-xl transition-all shadow-md active:scale-95 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          افزودن سرور MCP جدید
        </button>
      </div>

      {/* QUICK INFO BANNER */}
      <div className="p-4 bg-[#0d1117] border border-[#21262d] rounded-xl flex items-start gap-3 text-xs text-[#8b949e]">
        <Info className="w-4 h-4 text-[#58a6ff] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          پروتکل استاندارد <strong>MCP (Model Context Protocol)</strong> امکان ارتباط امن و استاندارد با سیستم فایل، پایگاه‌های داده، ابزارهای خط فرمان و APIهای خارجی را بدون نیاز به پلتفرم‌های ابری واسطه فراهم می‌کند.
        </p>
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
                placeholder="مثال: PostgreSQL Server یا Filesystem"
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
                <option value="stdio">Stdio (اجرای محلی با خط فرمان)</option>
                <option value="sse">SSE (Server-Sent Events)</option>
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
                  placeholder="مثال: npx یا uvx یا python"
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
                  placeholder="-y @modelcontextprotocol/server-postgres postgresql://..."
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
                placeholder="http://localhost:8000/sse"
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
              placeholder="هدف یا منابع ارائه‌شده توسط این سرور..."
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
        {servers.map(server => (
          <div
            key={server.id}
            className={`p-5 rounded-2xl border transition-all ${
              server.enabled
                ? 'bg-[#12151c] border-[#252b3b] shadow-lg'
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
                  <h4 className="text-sm font-bold text-[#f0f3f6] flex items-center gap-2">
                    {server.name}
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-[#1f2430] text-[#8b949e] border border-[#2d3446]">
                      {server.transport.toUpperCase()}
                    </span>
                  </h4>
                  {server.description && (
                    <p className="text-xs text-[#8b949e] mt-0.5">{server.description}</p>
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
                تست پینگ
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
        ))}

        {servers.length === 0 && (
          <div className="col-span-full py-16 text-center bg-[#12151c] border border-dashed border-[#232733] rounded-2xl">
            <Server className="w-12 h-12 text-[#2f374a] mx-auto mb-3" />
            <h4 className="text-sm font-semibold text-[#c9d1d9]">هیچ سرور MCP ثبت نشده است</h4>
            <p className="text-xs text-[#8b949e] mt-1 max-w-sm mx-auto">
              با استفاده از دکمه «افزودن سرور MCP جدید»، ابزارهای محلی و پروتکل‌های هوشمند خود را اضافه کنید.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
