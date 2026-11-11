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
  // MCP (Model Context Protocol) Endpoints
  // ==========================================================================
  app.post("/api/mcp/ping", async (req, res) => {
    try {
      const { transport, url, command } = req.body || {};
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
          return res.json({ ok: true, status: "connected", code: resp.status });
        } catch (err: any) {
          clearTimeout(timeout);
          return res.json({ ok: false, status: "error", error: err.message || "خطای اتصال به سرور MCP" });
        }
      } else if (transport === 'stdio') {
        if (!command || typeof command !== 'string') {
          return res.status(400).json({ ok: false, error: "دستور CLI الزامی است" });
        }
        // Verification that command is specified
        return res.json({ ok: true, status: "connected", note: "پروتکل Stdio آماده اجرا است" });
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

      // 2. Also save timestamped archive file
      const archivePath = path.join(targetDir, `pensiv_backup_${timestampStr}.json`);
      fs.writeFileSync(archivePath, jsonStr, "utf-8");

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
        archiveFile: path.basename(archivePath),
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
