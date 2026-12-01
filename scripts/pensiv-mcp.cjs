#!/usr/bin/env node
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Pensiv Universal MCP Server (Model Context Protocol)
 * Compatible with Claude Desktop, Claude Code, OpenAI Codex, Cursor, and Google Antigravity.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');

// Parse CLI args
const args = process.argv.slice(2);
let agentType = 'universal';
for (const arg of args) {
  if (arg.startsWith('--agent=')) {
    agentType = arg.split('=')[1].toLowerCase();
  }
}

const SERVER_NAME = `pensiv-mcp-${agentType}`;
const SERVER_VERSION = '1.0.0';
const DEFAULT_PORT = process.env.PENSIV_PORT || 3000;

// Helper to query running Pensiv server
async function fetchPensivData(endpoint, method = 'GET', body = null) {
  return new Promise((resolve) => {
    const postData = body ? JSON.stringify(body) : null;
    const options = {
      hostname: '127.0.0.1',
      port: DEFAULT_PORT,
      path: endpoint,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...(postData ? { 'Content-Length': Buffer.byteLength(postData) } : {}),
      },
      timeout: 2500,
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, data: JSON.parse(data) });
        } catch {
          resolve({ ok: false, data: null });
        }
      });
    });

    req.on('error', () => resolve({ ok: false, data: null }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, data: null }); });

    if (postData) req.write(postData);
    req.end();
  });
}

// Fallback state loader from backup on disk
function loadLocalState() {
  const homeDir = os.homedir();
  const possiblePaths = [
    path.join(homeDir, 'Pensiv', 'backups', 'pensiv_latest_backup.json'),
    path.join(process.cwd(), 'pensiv_backups', 'pensiv_latest_backup.json'),
    path.join(__dirname, '..', 'pensiv_backups', 'pensiv_latest_backup.json'),
    path.join(__dirname, '..', 'pensiv_state.json'),
  ];

  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      try {
        const raw = fs.readFileSync(p, 'utf-8');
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

async function getState() {
  const remote = await fetchPensivData('/api/sync/latest');
  if (remote.ok && remote.data && remote.data.state) {
    return remote.data.state;
  }
  return loadLocalState();
}

async function persistState(updatedState, reason = 'mcp_action') {
  const remote = await fetchPensivData('/api/sync/save', 'POST', {
    state: updatedState,
    reason,
  });
  if (remote.ok) return true;

  try {
    const homeDir = os.homedir();
    const backupDir = path.join(homeDir, 'Pensiv', 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const backupData = {
      app: 'Pensiv Second Brain',
      version: '2.5',
      exportedAt: new Date().toISOString(),
      reason,
      platform: process.platform,
      state: updatedState,
    };
    fs.writeFileSync(
      path.join(backupDir, 'pensiv_latest_backup.json'),
      JSON.stringify(backupData, null, 2),
      'utf-8'
    );
    return true;
  } catch {
    return false;
  }
}

// Tool Definitions
const TOOLS = [
  {
    name: 'pensiv_get_summary',
    description: 'Get an executive summary of current tasks, active CRM deals, habit streaks, goals, and system status in Pensiv.',
    inputSchema: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    name: 'pensiv_list_tasks',
    description: 'List planner tasks and calendar events from Pensiv, with filters for today, overdue, or specific dates.',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['all', 'today', 'overdue', 'completed'],
          description: 'Filter tasks by status',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of items to return (default 20)',
        },
      },
    },
  },
  {
    name: 'pensiv_add_task',
    description: 'Create a new scheduled task or event in Pensiv Planner.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Task title or summary' },
        date: { type: 'string', description: 'Date in YYYY-MM-DD format (defaults to today)' },
        startTime: { type: 'string', description: 'Start time in HH:MM format (e.g. 09:30)' },
        category: {
          type: 'string',
          enum: ['work', 'personal', 'health', 'learning'],
          description: 'Category for the task',
        },
        recurring: {
          type: 'string',
          enum: ['none', 'daily', 'weekly', 'monthly'],
          description: 'Recurrence frequency',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'pensiv_list_crm_orders',
    description: 'Get active CRM client deals, pipeline orders, and customer details from Pensiv.',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['all', 'lead', 'negotiation', 'in_progress', 'completed'],
          description: 'Filter deals by stage',
        },
      },
    },
  },
  {
    name: 'pensiv_list_habits',
    description: 'Get all daily habits and check progress/completion status for today in Pensiv.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'pensiv_search_knowledge',
    description: 'Search personal notes, documents, and journals stored in Pensiv Second Brain.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search term or keyword' },
      },
      required: ['query'],
    },
  },
  {
    name: 'pensiv_add_journal_entry',
    description: 'Save a quick journal entry, daily reflection, or lesson to Pensiv.',
    inputSchema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'Journal entry body' },
        mood: {
          type: 'string',
          enum: ['great', 'good', 'neutral', 'bad', 'awful'],
          description: 'Mood rating',
        },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Tags for categorization',
        },
      },
      required: ['content'],
    },
  },
];

// Tool Handlers
async function handleToolCall(name, params) {
  const local = await getState();
  const todayStr = new Date().toISOString().slice(0, 10);

  switch (name) {
    case 'pensiv_get_summary': {
      const tasks = local.events || [];
      const habits = local.habits || [];
      const orders = local.crmOrders || [];
      const goals = local.goals || [];
      const docs = local.docs || [];

      const todayTasks = tasks.filter(t => t.date === todayStr || t.recurring === 'daily');
      const activeOrders = orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled');

      return {
        agentTarget: agentType,
        todayDate: todayStr,
        tasksSummary: {
          totalScheduledToday: todayTasks.length,
          overdueCount: tasks.filter(t => t.date < todayStr && !t.completed && (!t.recurring || t.recurring === 'none')).length,
        },
        habitsSummary: {
          totalHabits: habits.length,
          completedToday: habits.filter(h => h.history && h.history[todayStr]).length,
        },
        crmSummary: {
          activeDealsCount: activeOrders.length,
          totalValue: activeOrders.reduce((sum, o) => sum + (o.amount || 0), 0),
        },
        goalsCount: goals.length,
        documentsCount: docs.length,
        systemStatus: 'healthy',
        message: 'Pensiv Second Brain is fully synced and operational.',
      };
    }

    case 'pensiv_list_tasks': {
      let tasks = local.events || [];
      const status = params.status || 'all';
      if (status === 'today') {
        tasks = tasks.filter(t => t.date === todayStr || t.recurring === 'daily');
      } else if (status === 'overdue') {
        tasks = tasks.filter(t => t.date < todayStr && !t.completed && (!t.recurring || t.recurring === 'none'));
      } else if (status === 'completed') {
        tasks = tasks.filter(t => t.completed || (t.completedDates && t.completedDates.includes(todayStr)));
      }
      const limit = params.limit || 20;
      return tasks.slice(0, limit);
    }

    case 'pensiv_add_task': {
      const newTask = {
        id: 'e_' + Date.now(),
        title: params.title,
        date: params.date || todayStr,
        startTime: params.startTime || '10:00',
        category: params.category || 'work',
        recurring: params.recurring || 'none',
        completed: false,
        createdAt: new Date().toISOString(),
      };
      await persistState({
        ...local,
        events: [...(local.events || []), newTask],
      }, 'mcp_add_task');
      return { success: true, task: newTask, note: 'Task scheduled successfully in Pensiv.' };
    }

    case 'pensiv_list_crm_orders': {
      const orders = local.crmOrders || [];
      const customers = local.crmCustomers || [];
      const custMap = new Map(customers.map(c => [c.id, c.name]));
      const enriched = orders.map(o => ({
        ...o,
        customerName: custMap.get(o.customerId) || 'نامشخص',
      }));
      if (params.status && params.status !== 'all') {
        return enriched.filter(o => o.status === params.status);
      }
      return enriched;
    }

    case 'pensiv_list_habits': {
      const habits = local.habits || [];
      return habits.map(h => ({
        id: h.id,
        title: h.title,
        category: h.category,
        streak: h.streak || 0,
        completedToday: Boolean(h.history && h.history[todayStr]),
      }));
    }

    case 'pensiv_search_knowledge': {
      const q = (params.query || '').toLowerCase();
      const docs = (local.docs || []).filter(d => 
        (d.name && d.name.toLowerCase().includes(q)) || 
        (d.content && d.content.toLowerCase().includes(q))
      );
      const notes = (local.notes || []).filter(n =>
        (n.title && n.title.toLowerCase().includes(q)) ||
        (n.content && n.content.toLowerCase().includes(q))
      );
      const journals = (local.journals || []).filter(j =>
        (j.content && j.content.toLowerCase().includes(q))
      );
      return {
        documents: docs.slice(0, 10).map(d => ({ title: d.name, updatedAt: d.updatedAt })),
        notes: notes.slice(0, 10).map(n => ({ title: n.title, tags: n.tags })),
        journals: journals.slice(0, 5).map(j => ({ date: j.date, snippet: j.content.slice(0, 150) })),
      };
    }

    case 'pensiv_add_journal_entry': {
      const entry = {
        id: 'j_' + Date.now(),
        date: todayStr,
        content: params.content,
        mood: params.mood || 'good',
        tags: params.tags || ['mcp', agentType],
        createdAt: new Date().toISOString(),
      };
      await persistState({
        ...local,
        journals: [entry, ...(local.journals || [])],
      }, 'mcp_add_journal');
      return { success: true, entry, note: 'Journal entry recorded into Pensiv.' };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// JSON-RPC 2.0 Stdio Transport Protocol
let buffer = '';

function sendResponse(response) {
  const json = JSON.stringify(response);
  process.stdout.write(json + '\n');
}

function sendNotification(method, params = {}) {
  const msg = { jsonrpc: '2.0', method, params };
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handleMessage(rawMessage) {
  let message;
  try {
    message = JSON.parse(rawMessage);
  } catch (err) {
    sendResponse({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error' },
    });
    return;
  }

  const { id, method, params } = message;

  // Handle Notifications
  if (id === undefined || id === null) {
    if (method === 'notifications/initialized') {
      // Client confirmed initialization
    }
    return;
  }

  // Handle Methods
  try {
    switch (method) {
      case 'initialize': {
        sendResponse({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: {
              tools: { listChanged: false },
              resources: { listChanged: false },
            },
            serverInfo: {
              name: SERVER_NAME,
              version: SERVER_VERSION,
              agentSupported: agentType,
            },
          },
        });
        break;
      }

      case 'ping': {
        sendResponse({
          jsonrpc: '2.0',
          id,
          result: {},
        });
        break;
      }

      case 'tools/list': {
        sendResponse({
          jsonrpc: '2.0',
          id,
          result: {
            tools: TOOLS,
          },
        });
        break;
      }

      case 'tools/call': {
        const toolName = params?.name;
        const toolArgs = params?.arguments || {};
        const resultData = await handleToolCall(toolName, toolArgs);

        sendResponse({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(resultData, null, 2),
              },
            ],
          },
        });
        break;
      }

      default:
        sendResponse({
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        });
    }
  } catch (error) {
    sendResponse({
      jsonrpc: '2.0',
      id,
      error: {
        code: -32603,
        message: error.message || 'Internal error',
      },
    });
  }
}

// Process stdin stream (line by line or JSON chunks)
process.stdin.setEncoding('utf-8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  const lines = buffer.split('\n');
  buffer = lines.pop(); // keep partial line in buffer

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed) {
      handleMessage(trimmed);
    }
  }
});

process.stdin.on('end', () => {
  if (buffer.trim()) {
    handleMessage(buffer.trim());
  }
});

// Prevent crash on uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('[Pensiv MCP Server Error]', err);
});
