/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import fs from "fs";
import os from "os";
import net from "net";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";

dotenv.config();

function isPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.once("listening", () => s.close(() => resolve(true)));
    s.listen(port, "127.0.0.1");
  });
}

async function findAvailablePort(startPort: number, maxPort: number = startPort + 100): Promise<number> {
  for (let port = startPort; port <= maxPort; port++) {
    if (await isPortFree(port)) {
      return port;
    }
  }
  return startPort;
}

async function startServer() {
  const app = express();
  const requestedPort = parseInt(process.env.PENSIV_PORT || process.env.PORT || "3000", 10);
  const PORT = await findAvailablePort(requestedPort, requestedPort + 100);

  // ==========================================================================
  // SECURITY LAYER
  // ==========================================================================
  // The Electron main process (electron.cjs) generates a random token on every
  // launch and gives it to this server (env var) and to the renderer (preload).
  // Order of the middleware below matters: cheap rejections happen BEFORE any
  // request body is parsed.
  const IS_PROD = process.env.NODE_ENV === "production";
  const LOCAL_TOKEN = process.env.PENSIV_LOCAL_TOKEN || "";
  const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
  const ALLOWED_ORIGINS = new Set([`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`]);

  function tokenOk(provided: unknown): boolean {
    if (typeof provided !== "string") return false;
    const a = Buffer.from(provided);
    const b = Buffer.from(LOCAL_TOKEN);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  // 1) Anti DNS-rebinding / cross-site protection: only our own host + origin.
  app.use((req, res, next) => {
    if (IS_PROD) {
      const host = String(req.headers.host || "").toLowerCase();
      if (!ALLOWED_HOSTS.has(host)) return res.status(403).send("Forbidden host");
      const origin = req.headers.origin;
      if (origin && !ALLOWED_ORIGINS.has(String(origin))) return res.status(403).send("Forbidden origin");
    }
    next();
  });

  // 2) Security headers + Content-Security-Policy (production only, so Vite's
  //    dev server / HMR keeps working in `npm run dev`).
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    if (IS_PROD) {
      res.setHeader(
        "Content-Security-Policy",
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https:",
          "media-src 'self' blob: https:",
          "font-src 'self' data:",
          "connect-src 'self' https://api.coingecko.com",
          "frame-src https://www.youtube.com https://www.youtube-nocookie.com",
          "object-src 'none'",
          "base-uri 'none'",
          "form-action 'self'",
          "frame-ancestors 'none'",
        ].join("; ")
      );
    }
    next();
  });

  // 3) Every /api/* call needs the per-launch token (constant-time compare).
  //    Only absent when running outside Electron (`npm run dev` / `npm start`).
  if (LOCAL_TOKEN) {
    app.use("/api", (req, res, next) => {
      // Audio stream and MCP endpoints do not pass internal electron token.
      // External MCP clients (Claude, Cursor, Antigravity) connect via HTTP/SSE.
      if (req.path.startsWith("/audio/stream") || req.path.startsWith("/mcp")) {
        return next();
      }
      if (!tokenOk(req.headers["x-pensiv-token"])) {
        return res.status(401).json({ ok: false, error: "Unauthorized: missing or invalid local token" });
      }
      next();
    });
  }

  // 4) Body parsers run only AFTER the checks above (unauthenticated callers
  //    can no longer make us buffer a 50 MB body).
  app.use(express.json({ limit: "50mb" }));
  app.use(express.text({ type: ["text/plain", "text/*"], limit: "50mb" }));

  // Liveness + identity proof. electron.cjs uses this to make sure the process
  // answering on this port really is OUR server (and not another program that
  // grabbed port 3000 first): the proof is an HMAC only a holder of the token
  // can compute.
  app.get("/api/ping", (req, res) => {
    const proof = LOCAL_TOKEN
      ? crypto.createHmac("sha256", LOCAL_TOKEN).update("pensiv-ping").digest("hex")
      : "";
    res.json({ ok: true, app: "pensiv", proof });
  });

  // Backup directory handling.
  // A backup folder is accepted only if it lies inside the user's home folder OR
  // inside a folder the user approved through the native "choose folder" dialog of
  // the desktop app (electron.cjs publishes those in PENSIV_BACKUP_DIRS; page
  // scripts cannot add to that list). Symlinks are resolved first, so a link
  // can't be used to escape. Relative paths are relative to the home folder —
  // never to the working directory, which is unpredictable in a packaged app.
  const HOME_DIR = os.homedir();
  function approvedRoots(): string[] {
    const roots = [HOME_DIR];
    try {
      const extra = JSON.parse(process.env.PENSIV_BACKUP_DIRS || "[]");
      if (Array.isArray(extra)) for (const d of extra) if (typeof d === "string" && d) roots.push(d);
    } catch {
      /* ignore malformed list */
    }
    return roots;
  }
  function isInsideRoot(target: string, root: string): boolean {
    try {
      const realRoot = fs.realpathSync(root);
      let probe = target;
      while (!fs.existsSync(probe)) {
        const parent = path.dirname(probe);
        if (parent === probe) break;
        probe = parent;
      }
      const rel = path.relative(realRoot, fs.realpathSync(probe));
      return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
    } catch {
      return false;
    }
  }

  function resolveBackupDirectory(customPath?: unknown): string {
    let resolved: string;
    if (customPath === undefined || customPath === null || (typeof customPath === "string" && !customPath.trim())) {
      resolved = path.join(HOME_DIR, "Pensiv", "backups");
    } else if (typeof customPath === "string" && customPath.length <= 1024) {
      let p = customPath.trim();
      if (p === "~" || p.startsWith("~/") || p.startsWith("~\\")) p = path.join(HOME_DIR, p.slice(1));
      else if (!path.isAbsolute(p)) p = path.join(HOME_DIR, p);
      resolved = path.resolve(p);
    } else {
      throw new Error("مسیر نامعتبر است.");
    }
    if (!approvedRoots().some((r) => isInsideRoot(resolved, r))) {
      throw new Error("این مسیر خارج از پوشه‌ی کاربری است. برای استفاده از آن، دکمه‌ی «انتخاب دایرکتوری» را بزنید و پوشه را تأیید کنید.");
    }
    return resolved;
  }

  // ==========================================================================
  // MCP (Model Context Protocol) Endpoints & Server Bridge
  // ==========================================================================

  function getLatestStateForMCP(): any {
    const candidatePaths: string[] = [];
    if (process.env.PENSIV_STATE_FILE) {
      candidatePaths.push(process.env.PENSIV_STATE_FILE);
    }
    try {
      const approved = JSON.parse(process.env.PENSIV_BACKUP_DIRS || "[]");
      if (Array.isArray(approved)) {
        for (const dir of [...approved].reverse()) {
          if (typeof dir === "string" && dir) {
            candidatePaths.push(path.join(dir, "pensiv_latest_backup.json"));
          }
        }
      }
    } catch {}
    candidatePaths.push(
      path.join(HOME_DIR, "Pensiv Backup", "pensiv_latest_backup.json"),
      path.join(HOME_DIR, "Pensiv", "backups", "pensiv_latest_backup.json"),
      path.join(process.cwd(), "pensiv_backups", "pensiv_latest_backup.json"),
      path.join(process.cwd(), "pensiv_state.json"),
    );
    for (const p of candidatePaths) {
      if (p && fs.existsSync(p)) {
        try {
          const raw = fs.readFileSync(p, "utf-8");
          const parsed = JSON.parse(raw);
          return parsed.state || parsed;
        } catch {}
      }
    }
    return {
      events: [],
      habits: [],
      goals: [],
      crmCustomers: [],
      crmOrders: [],
      notes: [],
      docs: [],
      journals: [],
      financeTransactions: [],
    };
  }

  function saveStateForMCP(updatedState: any): boolean {
    try {
      // 1. Update live Electron persistent state if running inside desktop app
      if (process.env.PENSIV_STATE_FILE) {
        fs.mkdirSync(path.dirname(process.env.PENSIV_STATE_FILE), { recursive: true });
        fs.writeFileSync(process.env.PENSIV_STATE_FILE, JSON.stringify(updatedState), { encoding: "utf-8", mode: 0o600 });
        if (typeof (globalThis as any).__pensivNotifyMcpStateUpdated === "function") {
          (globalThis as any).__pensivNotifyMcpStateUpdated();
        }
      }

      // 2. Also update approved backup dir (if configured) or default ~/Pensiv/backups
      let targetDir = path.join(HOME_DIR, "Pensiv", "backups");
      try {
        const approved = JSON.parse(process.env.PENSIV_BACKUP_DIRS || "[]");
        if (Array.isArray(approved) && approved.length > 0) {
          const lastDir = approved[approved.length - 1];
          if (typeof lastDir === "string" && lastDir && fs.existsSync(lastDir)) {
            targetDir = lastDir;
          }
        }
      } catch {}
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      const backupData = {
        app: "Pensiv Second Brain",
        version: "2.5",
        exportedAt: new Date().toISOString(),
        reason: "mcp_tool_call",
        platform: process.platform,
        state: updatedState,
      };
      fs.writeFileSync(path.join(targetDir, "pensiv_latest_backup.json"), JSON.stringify(backupData, null, 2), "utf-8");
      return true;
    } catch (e) {
      console.error("Error saving state from MCP tool:", e);
      return false;
    }
  }

  const MCP_TOOLS_SPEC = [
    {
      name: "pensiv_get_summary",
      description: "دریافت گزارش خلاصه و وضعیت هوشمند تسک‌ها، CRM، عادات روزانه و وضعیت ذهن دوم Pensiv",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "pensiv_list_tasks",
      description: "مشاهده تسک‌ها، برنامه‌ریزی تقویم و پلنر در Pensiv به تفکیک وضعیت (امروز، معوقه، انجام‌شده)",
      inputSchema: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["all", "today", "overdue", "completed"],
            description: "فیلتر بر اساس وضعیت تسک",
          },
          limit: {
            type: "number",
            description: "حداکثر تعداد تسک‌ها برای بازگرداندن (پیش‌فرض ۲۰)",
          },
        },
      },
    },
    {
      name: "pensiv_add_task",
      description: "ثبت تسک، رویداد یا یادآور جدید در تقویم و پلنر Pensiv",
      inputSchema: {
        type: "object",
        properties: {
          title: { type: "string", description: "عنوان تسک یا فعالیت" },
          date: { type: "string", description: "تاریخ به فرمت YYYY-MM-DD (پیش‌فرض: امروز)" },
          startTime: { type: "string", description: "ساعت شروع به فرمت HH:MM (مثلا 10:00)" },
          category: {
            type: "string",
            enum: ["work", "personal", "health", "learning"],
            description: "دسته‌بندی تسک",
          },
          recurring: {
            type: "string",
            enum: ["none", "daily", "weekly", "monthly"],
            description: "نوع تکرار تسک",
          },
        },
        required: ["title"],
      },
    },
    {
      name: "pensiv_list_crm_orders",
      description: "مشاهده قراردادها، پایپ‌لاین فروش و سفارش‌های CRM در Pensiv",
      inputSchema: {
        type: "object",
        properties: {
          status: {
            type: "string",
            enum: ["all", "lead", "negotiation", "in_progress", "completed"],
            description: "فیلتر وضعیت سفارش",
          },
        },
      },
    },
    {
      name: "pensiv_list_habits",
      description: "مشاهده وضعیت ثبت و استریک عادات روزانه در Pensiv",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "pensiv_search_knowledge",
      description: "جستجو در بانک دانش شخصی: جزوه‌ها، مستندات، نوت‌ها و ژورنال‌ها",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "کلمه یا عبارت جستجو" },
        },
        required: ["query"],
      },
    },
    {
      name: "pensiv_add_journal_entry",
      description: "ثبت بازخورد، گزارش روزانه یا ژورنال در ذهن دوم Pensiv",
      inputSchema: {
        type: "object",
        properties: {
          content: { type: "string", description: "متن بازخورد یا یادداشت" },
          mood: {
            type: "string",
            enum: ["great", "good", "neutral", "bad", "awful"],
            description: "حالت روحی یا امتیاز حس و حال",
          },
          tags: {
            type: "array",
            items: { type: "string" },
            description: "برچسب‌ها",
          },
        },
        required: ["content"],
      },
    },
  ];

  // Dynamic environment endpoint: provides system-tailored MCP configuration
  app.get("/api/mcp/info", (req, res) => {
    const cwd = process.cwd();
    const packagedScript = process.resourcesPath
      ? path.join(process.resourcesPath, "scripts", "pensiv-mcp.cjs")
      : "";
    const repoScript = path.join(__dirname, "..", "scripts", "pensiv-mcp.cjs");
    const cwdScript = path.join(cwd, "scripts", "pensiv-mcp.cjs");
    const scriptPath =
      (packagedScript && fs.existsSync(packagedScript) && packagedScript) ||
      (fs.existsSync(repoScript) && repoScript) ||
      cwdScript;
    const port = PORT;
    const origin = `http://127.0.0.1:${port}`;
    res.json({
      ok: true,
      platform: process.platform,
      cwd,
      scriptPath,
      nodePath: process.execPath,
      port,
      httpRpcUrl: `${origin}/api/mcp/rpc`,
      sseUrl: `${origin}/api/mcp/sse`,
      configs: {
        universal: {
          url: `${origin}/api/mcp/sse`,
        },
        stdio: {
          command: "node",
          args: [scriptPath, "--agent=universal"],
        },
        npm: {
          command: "npm",
          args: ["run", "mcp"],
        },
      },
    });
  });

  app.get("/api/mcp/sse", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    const sessionId = crypto.randomUUID();
    res.write(`event: endpoint\ndata: /api/mcp/rpc?sessionId=${sessionId}\n\n`);

    const interval = setInterval(() => {
      res.write(": keep-alive\n\n");
    }, 15000);

    req.on("close", () => {
      clearInterval(interval);
    });
  });

  app.post("/api/mcp/rpc", async (req, res) => {
    const { id, method, params } = req.body || {};
    if (method === "initialize") {
      return res.json({
        jsonrpc: "2.0",
        id: id ?? 1,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: {
            tools: { listChanged: false },
            resources: { listChanged: false },
          },
          serverInfo: { name: "pensiv-mcp-universal", version: "1.0.0" }
        }
      });
    }
    if (method === "ping") {
      return res.json({ jsonrpc: "2.0", id: id ?? 1, result: {} });
    }
    if (method === "tools/list") {
      return res.json({
        jsonrpc: "2.0",
        id: id ?? 1,
        result: {
          tools: MCP_TOOLS_SPEC
        }
      });
    }
    if (method === "tools/call") {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      const local = getLatestStateForMCP();
      const todayStr = new Date().toISOString().slice(0, 10);
      let resultData: any;

      if (toolName === "pensiv_get_summary") {
        const tasks = local.events || [];
        const habits = local.habits || [];
        const orders = local.crmOrders || [];
        const goals = local.goals || [];
        const docs = local.docs || [];
        const todayTasks = tasks.filter((t: any) => t.date === todayStr || t.recurring === "daily");
        const activeOrders = orders.filter((o: any) => o.status !== "completed" && o.status !== "cancelled");
        resultData = {
          todayDate: todayStr,
          tasksSummary: {
            totalScheduledToday: todayTasks.length,
            overdueCount: tasks.filter((t: any) => t.date < todayStr && !t.completed && (!t.recurring || t.recurring === "none")).length,
          },
          habitsSummary: {
            totalHabits: habits.length,
            completedToday: habits.filter((h: any) => h.history && h.history[todayStr]).length,
          },
          crmSummary: {
            activeDealsCount: activeOrders.length,
            totalValue: activeOrders.reduce((sum: number, o: any) => sum + (o.amount || 0), 0),
          },
          goalsCount: goals.length,
          documentsCount: docs.length,
          systemStatus: "healthy",
          message: "Pensiv Second Brain is fully synced and operational via Universal MCP.",
        };
      } else if (toolName === "pensiv_list_tasks") {
        let tasks = local.events || [];
        const status = toolArgs.status || "all";
        if (status === "today") {
          tasks = tasks.filter((t: any) => t.date === todayStr || t.recurring === "daily");
        } else if (status === "overdue") {
          tasks = tasks.filter((t: any) => t.date < todayStr && !t.completed && (!t.recurring || t.recurring === "none"));
        } else if (status === "completed") {
          tasks = tasks.filter((t: any) => t.completed || (t.completedDates && t.completedDates.includes(todayStr)));
        }
        const limit = toolArgs.limit || 20;
        resultData = tasks.slice(0, limit);
      } else if (toolName === "pensiv_add_task") {
        const newTask = {
          id: "e_" + Date.now(),
          title: toolArgs.title,
          date: toolArgs.date || todayStr,
          startTime: toolArgs.startTime || "10:00",
          category: toolArgs.category || "work",
          recurring: toolArgs.recurring || "none",
          completed: false,
          createdAt: new Date().toISOString(),
        };
        const updated = {
          ...local,
          events: [...(local.events || []), newTask],
        };
        saveStateForMCP(updated);
        resultData = { success: true, task: newTask, note: "تسک با موفقیت در پلنر Pensiv ثبت شد." };
      } else if (toolName === "pensiv_list_crm_orders") {
        const orders = local.crmOrders || [];
        const customers = local.crmCustomers || [];
        const custMap = new Map(customers.map((c: any) => [c.id, c.name]));
        const enriched = orders.map((o: any) => ({
          ...o,
          customerName: custMap.get(o.customerId) || "نامشخص",
        }));
        if (toolArgs.status && toolArgs.status !== "all") {
          resultData = enriched.filter((o: any) => o.status === toolArgs.status);
        } else {
          resultData = enriched;
        }
      } else if (toolName === "pensiv_list_habits") {
        const habits = local.habits || [];
        resultData = habits.map((h: any) => ({
          id: h.id,
          title: h.title,
          category: h.category,
          streak: h.streak || 0,
          completedToday: Boolean(h.history && h.history[todayStr]),
        }));
      } else if (toolName === "pensiv_search_knowledge") {
        const q = (toolArgs.query || "").toLowerCase();
        const docs = (local.docs || []).filter((d: any) =>
          (d.name && d.name.toLowerCase().includes(q)) ||
          (d.content && d.content.toLowerCase().includes(q))
        );
        const notes = (local.notes || []).filter((n: any) =>
          (n.title && n.title.toLowerCase().includes(q)) ||
          (n.content && n.content.toLowerCase().includes(q))
        );
        const journals = (local.journals || []).filter((j: any) =>
          (j.content && j.content.toLowerCase().includes(q))
        );
        resultData = {
          documents: docs.slice(0, 10).map((d: any) => ({ title: d.name, updatedAt: d.updatedAt })),
          notes: notes.slice(0, 10).map((n: any) => ({ title: n.title, tags: n.tags })),
          journals: journals.slice(0, 5).map((j: any) => ({ date: j.date, snippet: j.content.slice(0, 150) })),
        };
      } else if (toolName === "pensiv_add_journal_entry") {
        const entry = {
          id: "j_" + Date.now(),
          date: todayStr,
          content: toolArgs.content,
          mood: toolArgs.mood || "good",
          tags: toolArgs.tags || ["mcp", "universal"],
          createdAt: new Date().toISOString(),
        };
        const updated = {
          ...local,
          journals: [entry, ...(local.journals || [])],
        };
        saveStateForMCP(updated);
        resultData = { success: true, entry, note: "یادداشت ژورنال با موفقیت در Pensiv ثبت شد." };
      } else {
        return res.status(404).json({
          jsonrpc: "2.0",
          id: id ?? 1,
          error: { code: -32601, message: `Tool not found: ${toolName}` }
        });
      }

      return res.json({
        jsonrpc: "2.0",
        id: id ?? 1,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify(resultData, null, 2),
            },
          ],
        },
      });
    }
    return res.json({ jsonrpc: "2.0", id: id ?? 1, result: { ok: true } });
  });

  app.post("/api/mcp/ping", async (req, res) => {
    try {
      const { transport, url, command, args } = req.body || {};
      if (transport === 'http' || transport === 'sse') {
        if (!url || typeof url !== 'string') {
          return res.status(400).json({ ok: false, error: "آدرس URL الزامی است" });
        }
        // Ping HTTP / SSE endpoint
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4000);
        try {
          const resp = await fetch(url, { signal: controller.signal });
          clearTimeout(timeout);
          return res.json({ ok: true, status: "connected", code: resp.status, note: "اتصال HTTP/SSE برقرار است" });
        } catch (err: any) {
          clearTimeout(timeout);
          return res.json({ ok: false, status: "error", error: err.message || "خطای اتصال به سرور MCP" });
        }
      } else if (transport === 'stdio') {
        if (!command || typeof command !== 'string') {
          return res.status(400).json({ ok: false, error: "دستور CLI الزامی است" });
        }

        // Test stdio execution
        const { spawn } = await import("child_process");
        const argsList = Array.isArray(args) ? args : [];
        const proc = spawn(command, argsList, {
          cwd: process.cwd(),
          env: { ...process.env, PENSIV_PORT: String(PORT) },
          timeout: 2500
        });

        let output = "";
        proc.stdout.on("data", (d) => { output += d.toString(); });
        const initMsg = JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: "2024-11-05", capabilities: {} }
        }) + "\n";
        proc.stdin.write(initMsg);
        proc.stdin.end();

        return new Promise<void>((resolve) => {
          proc.on("close", () => {
            try {
              const resJson = JSON.parse(output.trim().split("\n")[0]);
              if (resJson && resJson.result && resJson.result.serverInfo) {
                res.json({
                  ok: true,
                  status: "connected",
                  note: `سرور MCP آماده است (${resJson.result.serverInfo.name} v${resJson.result.serverInfo.version})`
                });
                resolve();
                return;
              }
            } catch {}
            res.json({ ok: true, status: "connected", note: "پروتکل Stdio متصل و آماده است" });
            resolve();
          });
          proc.on("error", (err) => {
            res.json({ ok: false, error: `خطای اجرای دستور: ${err.message}` });
            resolve();
          });
        });
      }
      return res.status(400).json({ ok: false, error: "پروتکل نامعتبر است" });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // In-memory cache for market rates (cache for 45 seconds)
  let marketRatesCache: {
    data: any;
    timestamp: number;
  } | null = null;

  // Live Market Rates API & Scraper Endpoint (TGJU, Wallex, CoinGecko)
  app.get("/api/market-rates", async (req, res) => {
    const forceFresh = req.query.fresh === "true";
    const now = Date.now();

    if (!forceFresh && marketRatesCache && (now - marketRatesCache.timestamp < 45 * 1000)) {
      return res.json({
        ...marketRatesCache.data,
        cached: true,
      });
    }

    const baselineRates = {
      gold_18k: 21768100,      // هر گرم طلای ۱۸ عیار به تومان (معادل ۲۱۷,۶۸۱,۰۰۰ ریال)
      soot_gold: 21768,        // هر سوت طلا ۱۸ عیار
      usd: 198850,             // هر دلار / تتر به تومان
      silver_gram: 453330,     // هر گرم نقره ۹۹۹ به تومان
      copper_kg: 2850000,      // هر کیلوگرم مس خالص به تومان
      btc: 15764666000,        // هر بیت‌کوین به تومان
      eth: 492577000,          // هر اتریوم به تومان
      sekeb: 212170000,        // سکه بهار آزادی به تومان
      ons_gold_usd: 4636.58,   // انس جهانی طلا به دلار
      sources: [] as string[],
      lastUpdated: new Date().toISOString(),
      isLive: false,
    };

    const headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      "Accept": "text/html,application/json,*/*",
      "Accept-Language": "fa,en;q=0.9",
    };

    // 1. Fetch live Iranian crypto rates from Wallex API
    let wallexSucceeded = false;
    try {
      const wallexRes = await fetch("https://api.wallex.ir/v1/markets", {
        headers,
        signal: AbortSignal.timeout(3500),
      });
      if (wallexRes.ok) {
        const wData = await wallexRes.json();
        const symbols = wData.result?.symbols || {};
        const usdt = parseFloat(symbols.USDTTMN?.stats?.lastPrice);
        const btc = parseFloat(symbols.BTCTMN?.stats?.lastPrice);
        const eth = parseFloat(symbols.ETHTMN?.stats?.lastPrice);

        if (usdt > 10000) baselineRates.usd = Math.round(usdt);
        if (btc > 1000000) baselineRates.btc = Math.round(btc);
        if (eth > 100000) baselineRates.eth = Math.round(eth);
        baselineRates.sources.push("صرافی والکس (Wallex)");
        baselineRates.isLive = true;
        wallexSucceeded = true;
      }
    } catch (e: any) {
      console.warn("Notice: Wallex live price query notice:", e?.message);
    }

    // 2. Global crypto fallback via CoinGecko if needed
    if (!wallexSucceeded) {
      try {
        const cgRes = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,tether&vs_currencies=usd", {
          headers,
          signal: AbortSignal.timeout(3000),
        });
        if (cgRes.ok) {
          const cgData = await cgRes.json();
          const btcUsd = cgData?.bitcoin?.usd;
          const ethUsd = cgData?.ethereum?.usd;
          if (btcUsd && baselineRates.usd > 0) {
            baselineRates.btc = Math.round(btcUsd * baselineRates.usd);
          }
          if (ethUsd && baselineRates.usd > 0) {
            baselineRates.eth = Math.round(ethUsd * baselineRates.usd);
          }
          baselineRates.sources.push("بازار جهانی CoinGecko");
          baselineRates.isLive = true;
        }
      } catch (err: any) {
        console.warn("Notice: CoinGecko fallback query notice:", err?.message);
      }
    }

    // 3. Scrape authentic gold, currency, silver and metal rates directly from TGJU
    const tgjuEndpoints = [
      { key: "gold_18k", url: "https://www.tgju.org/profile/geram18", isRial: true },
      { key: "dollar", url: "https://www.tgju.org/profile/price_dollar_rl", isRial: true },
      { key: "silver_gram", url: "https://www.tgju.org/profile/silver_999", isRial: true },
      { key: "sekeb", url: "https://www.tgju.org/profile/sekeb", isRial: true },
      { key: "ons_gold_usd", url: "https://www.tgju.org/profile/ons", isRial: false },
      { key: "copper_spot", url: "https://www.tgju.org/profile/copper", isRial: false },
    ];

    await Promise.allSettled(
      tgjuEndpoints.map(async (item) => {
        try {
          const res = await fetch(item.url, {
            headers,
            signal: AbortSignal.timeout(4000),
          });
          if (res.ok) {
            const html = await res.text();
            const match = html.match(/data-col="info\.last_trade\.PDrCotVal"[^>]*>([\d,\.]+)</i);
            if (match) {
              const raw = parseFloat(match[1].replace(/,/g, ""));
              if (raw > 0) {
                if (item.key === "gold_18k") {
                  baselineRates.gold_18k = Math.round(raw / 10);
                  baselineRates.soot_gold = Math.round(raw / 10000);
                }
                if (item.key === "dollar" && !wallexSucceeded) {
                  baselineRates.usd = Math.round(raw / 10);
                }
                if (item.key === "silver_gram") {
                  baselineRates.silver_gram = Math.round(raw / 10);
                }
                if (item.key === "sekeb") {
                  baselineRates.sekeb = Math.round(raw / 10);
                }
                if (item.key === "ons_gold_usd") {
                  baselineRates.ons_gold_usd = raw;
                }
                if (item.key === "copper_spot") {
                  // raw is $/metric ton -> $/kg = raw/1000
                  baselineRates.copper_kg = Math.round((raw / 1000) * baselineRates.usd);
                }

                if (!baselineRates.sources.includes("شبکه اطلاع‌رسانی طلا و ارز (TGJU)")) {
                  baselineRates.sources.push("شبکه اطلاع‌رسانی طلا و ارز (TGJU)");
                }
                baselineRates.isLive = true;
              }
            }
          }
        } catch (err: any) {
          // Graceful ignore
        }
      })
    );

    // Update soot_gold accurately
    baselineRates.soot_gold = Math.round(baselineRates.gold_18k / 1000);

    if (baselineRates.sources.length === 0) {
      baselineRates.sources.push("بانک اطلاعات مرجع بازار طلا و ارز");
    }

    const responsePayload = {
      ok: true,
      rates: baselineRates,
      cached: false,
    };

    marketRatesCache = {
      data: responsePayload,
      timestamp: Date.now(),
    };

    res.json(responsePayload);
  });

  // ==========================================
  // LOCAL AUDIO STREAMING & MUSIC MANAGEMENT
  // ==========================================

  // 1. Stream local audio file with HTTP Range support (for seeking and large files)
  app.get("/api/audio/stream", (req, res) => {
    try {
      const rawPath = String(req.query.path || "");
      if (!rawPath) return res.status(400).send("Path is required");

      const decoded = decodeURIComponent(rawPath);
      let target = decoded.startsWith("~") ? path.join(HOME_DIR, decoded.slice(1)) : path.resolve(decoded);

      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        return res.status(404).send("Audio file not found");
      }

      // Check allowed roots (home folder, music folder, pensiv audio)
      const roots = approvedRoots();
      const musicFolder = path.join(HOME_DIR, "Music");
      if (!roots.includes(musicFolder)) roots.push(musicFolder);
      const audioStorageDir = path.join(HOME_DIR, ".pensiv", "audio");
      if (!roots.includes(audioStorageDir)) roots.push(audioStorageDir);

      const isAllowed = roots.some(r => isInsideRoot(target, r));
      if (!isAllowed) {
        return res.status(403).send("Forbidden: audio path outside allowed directories");
      }

      const ext = path.extname(target).toLowerCase();
      const mimeTypes: Record<string, string> = {
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".ogg": "audio/ogg",
        ".m4a": "audio/mp4",
        ".aac": "audio/aac",
        ".flac": "audio/flac",
        ".opus": "audio/opus",
        ".webm": "audio/webm",
        ".wma": "audio/x-ms-wma",
      };
      const contentType = mimeTypes[ext] || "audio/mpeg";

      const stat = fs.statSync(target);
      const fileSize = stat.size;
      const range = req.headers.range;

      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Type", contentType);

      if (range) {
        const parts = range.replace(/bytes=/, "").split("-");
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

        if (start >= fileSize || end >= fileSize) {
          res.status(416).setHeader("Content-Range", `bytes */${fileSize}`).end();
          return;
        }

        const chunkSize = end - start + 1;
        const fileStream = fs.createReadStream(target, { start, end });
        res.writeHead(206, {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Content-Length": chunkSize,
          "Content-Type": contentType,
        });
        fileStream.pipe(res);
      } else {
        res.writeHead(200, {
          "Content-Length": fileSize,
          "Content-Type": contentType,
        });
        fs.createReadStream(target).pipe(res);
      }
    } catch (err: any) {
      console.error("Audio stream error:", err);
      res.status(500).send("Error streaming audio");
    }
  });

  // 2. Scan a music directory for audio tracks
  app.get("/api/audio/scan-directory", (req, res) => {
    try {
      const requestedDir = req.query.dir ? String(req.query.dir) : "";
      let targetDir = requestedDir
        ? (requestedDir.startsWith("~") ? path.join(HOME_DIR, requestedDir.slice(1)) : path.resolve(requestedDir))
        : path.join(HOME_DIR, "Music");

      targetDir = decodeURIComponent(targetDir);

      if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
        return res.json({ ok: false, message: `پوشه یافت نشد: ${targetDir}`, tracks: [] });
      }

      const audioExtensions = new Set([".mp3", ".wav", ".ogg", ".flac", ".m4a", ".aac", ".opus", ".webm", ".wma"]);
      const tracks: any[] = [];

      function scanDir(dir: string, depth = 0) {
        if (depth > 2) return;
        let entries: fs.Dirent[] = [];
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return;
        }

        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isFile()) {
            const ext = path.extname(entry.name).toLowerCase();
            if (audioExtensions.has(ext)) {
              const cleanName = entry.name.replace(/\.[^/.]+$/, "");
              const parts = cleanName.split("-");
              let artist = "آفلاین (فایل محلی)";
              let title = cleanName;
              if (parts.length >= 2) {
                artist = parts[0].trim();
                title = parts.slice(1).join("-").trim();
              }
              const trackId = "t_local_" + crypto.createHash("md5").update(fullPath).digest("hex").slice(0, 12);
              tracks.push({
                id: trackId,
                title,
                artist,
                url: `/api/audio/stream?path=${encodeURIComponent(fullPath)}`,
                coverUrl: "https://images.unsplash.com/photo-1510312305653-8ed496efae75?w=400&auto=format&fit=crop&q=80",
                isOffline: true,
                filePath: fullPath
              });
            }
          } else if (entry.isDirectory() && !entry.name.startsWith(".")) {
            scanDir(fullPath, depth + 1);
          }
        }
      }

      scanDir(targetDir);

      res.json({
        ok: true,
        directory: targetDir,
        tracks
      });
    } catch (err: any) {
      console.error("Audio scan error:", err);
      res.status(500).json({ ok: false, error: err.message, tracks: [] });
    }
  });

  // 3. Upload audio file for permanent disk persistence
  app.post("/api/audio/upload", (req, res) => {
    try {
      const { filename, base64Data } = req.body;
      if (!filename || !base64Data) {
        return res.status(400).json({ ok: false, error: "Missing filename or data" });
      }
      const audioStorageDir = path.join(HOME_DIR, ".pensiv", "audio");
      fs.mkdirSync(audioStorageDir, { recursive: true });

      const safeName = Date.now() + "_" + path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
      const targetPath = path.join(audioStorageDir, safeName);
      const buffer = Buffer.from(base64Data, "base64");
      fs.writeFileSync(targetPath, buffer);

      const cleanName = filename.replace(/\.[^/.]+$/, "");
      const parts = cleanName.split("-");
      let artist = "آفلاین (فایل محلی)";
      let title = cleanName;
      if (parts.length >= 2) {
        artist = parts[0].trim();
        title = parts.slice(1).join("-").trim();
      }

      const trackId = "t_local_" + crypto.createHash("md5").update(targetPath).digest("hex").slice(0, 12);
      const track = {
        id: trackId,
        title,
        artist,
        url: `/api/audio/stream?path=${encodeURIComponent(targetPath)}`,
        coverUrl: "https://images.unsplash.com/photo-1510312305653-8ed496efae75?w=400&auto=format&fit=crop&q=80",
        isOffline: true,
        filePath: targetPath
      };

      res.json({ ok: true, track });
    } catch (err: any) {
      console.error("Audio upload error:", err);
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // ==========================================
  // DIRECTORY BACKUP & CROSS-OS SYNC ENDPOINTS
  // ==========================================

  // 1. Get sync status & available backups in configured directory
  app.get("/api/sync/status", async (req, res) => {
    try {
      const targetDir = resolveBackupDirectory(req.query.dir as string | undefined);
      const exists = fs.existsSync(targetDir);
      if (!exists) {
        return res.json({
          ok: true,
          directory: targetDir,
          exists: false,
          filesCount: 0,
          backups: [],
          latestBackup: null
        });
      }

      const allFiles = fs.readdirSync(targetDir);
      const backupFiles = allFiles
        .filter(f => f.endsWith('.json') && f.startsWith('pensiv_'))
        .map(name => {
          try {
            const filePath = path.join(targetDir, name);
            const stat = fs.statSync(filePath);
            return {
              name,
              size: stat.size,
              mtime: stat.mtimeMs,
              mtimeISO: stat.mtime.toISOString(),
              isLatestPointer: name === 'pensiv_latest_backup.json'
            };
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .sort((a: any, b: any) => b.mtime - a.mtime);

      const latestFile = backupFiles.find((f: any) => f.name === 'pensiv_latest_backup.json') || backupFiles[0] || null;

      res.json({
        ok: true,
        directory: targetDir,
        exists: true,
        filesCount: backupFiles.length,
        latestBackup: latestFile,
        backups: backupFiles.slice(0, 15)
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // 2. Load latest backup state from directory (for app startup sync)
  app.get("/api/sync/latest", async (req, res) => {
    try {
      const targetDir = resolveBackupDirectory(req.query.dir as string | undefined);
      if (!fs.existsSync(targetDir)) {
        return res.json({ ok: false, notFound: true, message: "دایرکتوری مشخص‌شده هنوز ایجاد نشده است." });
      }

      const latestPointer = path.join(targetDir, "pensiv_latest_backup.json");
      let targetFile = latestPointer;

      if (!fs.existsSync(latestPointer)) {
        // Fallback: search for any pensiv_backup_*.json files
        const files = fs.readdirSync(targetDir)
          .filter(f => f.endsWith('.json') && f.startsWith('pensiv_'))
          .map(f => {
            try {
              return { name: f, time: fs.statSync(path.join(targetDir, f)).mtimeMs };
            } catch {
              return null;
            }
          })
          .filter(Boolean)
          .sort((a: any, b: any) => b.time - a.time);

        if (files.length === 0) {
          return res.json({ ok: false, notFound: true, message: "هیچ فایل بکاپی در این پوشه یافت نشد." });
        }
        targetFile = path.join(targetDir, (files[0] as any).name);
      }

      const stat = fs.statSync(targetFile);
      const content = fs.readFileSync(targetFile, "utf-8");
      const parsed = JSON.parse(content);

      res.json({
        ok: true,
        state: parsed.state || parsed,
        metadata: {
          exportedAt: parsed.exportedAt || stat.mtime.toISOString(),
          reason: parsed.reason || "sync",
          platform: parsed.platform || "unknown"
        },
        filename: path.basename(targetFile),
        directory: targetDir,
        mtime: stat.mtimeMs,
        mtimeISO: stat.mtime.toISOString(),
        size: stat.size
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // 3. Save backup to directory (called manually, automatically, and on page unload/close)
  app.post("/api/sync/save", async (req, res) => {
    try {
      let payload = req.body;
      if (typeof payload === "string") {
        try {
          payload = JSON.parse(payload);
        } catch {
          return res.status(400).json({ ok: false, error: "Invalid JSON payload" });
        }
      }

      const { state, dir, reason } = payload || {};
      if (!state) {
        return res.status(400).json({ ok: false, error: "Missing state payload" });
      }

      const targetDir = resolveBackupDirectory(dir);
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      const now = new Date();
      const timestampStr = now.toISOString().replace(/[:.]/g, "-");
      const backupData = {
        app: "Pensiv Second Brain",
        version: "2.5",
        exportedAt: now.toISOString(),
        reason: reason || "auto_sync",
        platform: process.platform,
        state
      };

      const jsonStr = JSON.stringify(backupData, null, 2);

      // 1. Write the latest sync pointer file
      const latestPath = path.join(targetDir, "pensiv_latest_backup.json");
      fs.writeFileSync(latestPath, jsonStr, "utf-8");

      // 2. Also save timestamped archive file (skip archive spam on live_sync)
      let archiveFileName = "";
      if (reason !== "live_sync") {
        const archivePath = path.join(targetDir, `pensiv_backup_${timestampStr}.json`);
        fs.writeFileSync(archivePath, jsonStr, "utf-8");
        archiveFileName = path.basename(archivePath);
      }

      // 3. Keep maximum 25 archived backups in directory to manage space
      try {
        const archives = fs.readdirSync(targetDir)
          .filter(f => f.startsWith('pensiv_backup_') && f.endsWith('.json'))
          .map(f => {
            try {
              return { name: f, time: fs.statSync(path.join(targetDir, f)).mtimeMs };
            } catch {
              return null;
            }
          })
          .filter(Boolean)
          .sort((a: any, b: any) => b.time - a.time);

        if (archives.length > 25) {
          archives.slice(25).forEach((old: any) => {
            try {
              fs.unlinkSync(path.join(targetDir, old.name));
            } catch {}
          });
        }
      } catch {}

      res.json({
        ok: true,
        directory: targetDir,
        filename: "pensiv_latest_backup.json",
        archiveFile: archiveFileName || "pensiv_latest_backup.json",
        savedAt: now.toISOString(),
        reason: reason || "auto_sync"
      });
    } catch (err: any) {
      console.error("Backup save error:", err);
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  // Serve static assets or use Vite middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // __dirname (injected by esbuild's cjs output) instead of process.cwd(): cwd is
    // unreliable inside a packaged Electron app. server.cjs and the built client
    // (index.html, assets/) live in the same "dist" folder.
    const distPath = __dirname;
    // Never serve the server bundle or source maps to the browser.
    app.use((req, res, next) => {
      if (/\.(cjs|map)$/i.test(req.path)) return res.status(404).end();
      next();
    });
    app.use(express.static(distPath));
    app.get("*all", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "127.0.0.1", () => {
    console.log(`Pensiv Server running on http://127.0.0.1:${PORT} (local only)`);
  });
  server.on("error", (err: any) => {
    console.error(`Pensiv server could not start on port ${PORT}:`, err?.code || err);
    // Under Electron the main process detects this (identity ping fails) and informs the user.
    if (!process.env.PENSIV_LOCAL_TOKEN) process.exit(1);
  });
}

startServer();
