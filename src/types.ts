/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Habit {
  id: string;
  name: string;
  description?: string;
  category: string; // e.g., "سلامتی", "کار", "شخصی", "ذهن"
  streak: number;
  maxStreak: number;
  history: { [date: string]: boolean }; // key is YYYY-MM-DD
  color: string;
  createdAt: string;
  startTime?: string; // HH:MM
  endTime?: string; // HH:MM
}

export interface Journal {
  id: string;
  title: string;
  content: string;
  mood: 'happy' | 'calm' | 'tired' | 'stressed' | 'sad' | 'productive';
  tags: string[];
  date: string; // YYYY-MM-DD
  createdAt: string;
  todayLearned?: string;
  negatives?: string[];
  positives?: string[];
  ideas?: string[];
  todayNote?: string;
  gratitude?: string[];
}

export interface GoalResourceTag {
  id: string;
  type: 'link' | 'course' | 'voice';
  title: string;
  url?: string;
  voiceUrl?: string;
}

export interface PlannerEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  category: 'work' | 'personal' | 'health' | 'learning';
  completed: boolean;
  color?: string; // Color code or name
  recurring?: 'none' | 'daily' | 'weekly' | 'monthly';
  recurringDaysOfWeek?: number[]; // JS Day indices: 6=Saturday, 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday
  recurringDayOfMonth?: number; // Day 1 to 31 of month
  completedDates?: string[]; // Array of YYYY-MM-DD dates marked as done
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  url: string;
  coverUrl: string;
  duration?: string;
  isOffline?: boolean;
}

export interface FocusSession {
  id: string;
  durationMinutes: number;
  date: string; // YYYY-MM-DD
  mode: 'work' | 'short_break' | 'long_break';
  completed: boolean;
  timestamp: string;
}

export type AppSkin = 'antigravity' | 'classic' | 'darktech' | 'liquidglass' | 'glassmorphism' | 'neumorphism';

export type AppModuleId = 
  | 'habits'
  | 'journals'
  | 'planner'
  | 'tasks'
  | 'focus'
  | 'books'
  | 'goals'
  | 'mindmaps'
  | 'notes'
  | 'docs'
  | 'finance'
  | 'crm'
  | 'player'
  | 'mcp';

export interface MCPServerConfig {
  id: string;
  name: string;
  transport: 'stdio' | 'sse' | 'http';
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  enabled: boolean;
  status?: 'connected' | 'disconnected' | 'error';
  lastPing?: string;
  description?: string;
}

export interface Settings {
  theme: 'light' | 'dark' | 'auto';
  skin?: AppSkin;
  userName: string;
  notificationsEnabled?: boolean;
  enabledModules?: Partial<Record<AppModuleId, boolean>>;
  isProUnlocked?: boolean;
  syncDirectoryName?: string;
  syncDirectoryPath?: string;
  autoDirectorySyncEnabled?: boolean;
  autoLoadOnStartup?: boolean;
  autoBackupOnExit?: boolean;
  autoPeriodicBackup?: boolean;
  lastDirectorySyncTime?: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  status: 'reading' | 'completed' | 'wishlist';
  currentPage: number;
  totalPages: number;
  rating?: number;
  notes?: string;
  category?: string;
  coverColor?: string;
  startDate?: string;
  finishDate?: string;
}

export interface GoalMilestone {
  id: string;
  title: string;
  completed: boolean;
}

export interface Goal {
  id: string;
  title: string;
  description?: string;
  category: 'career' | 'personal' | 'financial' | 'health' | 'learning';
  targetDate: string;
  progress: number;
  status: 'in_progress' | 'completed' | 'on_hold';
  milestones: GoalMilestone[];
  color?: string;
  tags?: GoalResourceTag[];
}

export type MindMapResourceType = 'voice' | 'audio' | 'youtube' | 'video' | 'document' | 'note' | 'link';

export interface MindMapResource {
  id: string;
  type: MindMapResourceType;
  title: string;
  url?: string;         // YouTube URL, Web link, Audio URL
  content?: string;     // Document / Pamphlet / Markdown text / Note
  duration?: number;    // Duration in seconds for voice / audio
  fileType?: string;    // mp3, webm, pdf, doc, etc.
  author?: string;      // Author / Source
  targetNodeId?: string; // 'all_nodes' | 'map' | specific node id
  createdAt: string;
}

export interface MindMapNode {
  id: string;
  title: string;
  parentId: string | null;
  color?: string;
  notes?: string;
  x?: number;
  y?: number;
  completed?: boolean;
  resources?: MindMapResource[];
}

export interface MindMapConnection {
  id: string;
  fromId: string;
  toId: string;
  label?: string;
}

export interface MindMap {
  id: string;
  title: string;
  nodes: MindMapNode[];
  connections?: MindMapConnection[];
  resources?: MindMapResource[];
  createdAt: string;
  updatedAt: string;
}

export type FinanceTransactionType = 'expense' | 'income' | 'capital';

export interface FinanceTransaction {
  id: string;
  title: string;
  amount: number; // in Tomans
  type: FinanceTransactionType;
  category: string;
  account: string;
  date: string; // YYYY-MM-DD
  notes?: string;
  createdAt: string;
}

export type AssetUnit = 
  | 'toman'       // تومان
  | 'gram_gold'   // گرم طلا ۱۸ عیار
  | 'soot_gold'   // سوت طلا
  | 'usd'         // دلار / تتر
  | 'gram_silver' // گرم نقره
  | 'kg_copper'   // کیلوگرم مس
  | 'btc'         // بیت‌کوین
  | 'eth'         // اتریوم
  | 'custom';     // واحد دلخواه

export interface AssetItem {
  id: string;
  name: string;
  category: 'cash' | 'gold' | 'currency' | 'stocks' | 'crypto' | 'property' | 'other';
  currentValue: number; // in Tomans (computed or direct)
  amount?: number; // quantity (e.g., 10.5 grams, 2500 soot, 0.05 BTC)
  unit?: AssetUnit;
  customUnitName?: string;
  customUnitPrice?: number; // price per custom unit in Tomans
  growthPercentage?: number;
  updatedAt: string;
}

export interface MarketRatesState {
  gold_18k: number;     // Toman per gram
  soot_gold?: number;   // Toman per soot
  usd: number;          // Toman per USD/USDT
  silver_gram: number;  // Toman per gram
  copper_kg: number;    // Toman per kg
  btc: number;          // Toman per 1 BTC
  eth: number;          // Toman per 1 ETH
  sekeb?: number;       // Toman per Bahar Azadi coin
  ons_gold_usd?: number; // USD per Ounce
  sources?: string[];
  isLive?: boolean;
  lastUpdated: string;  // ISO timestamp
}

export interface BudgetLimit {
  id: string;
  category: string;
  monthlyLimit: number; // in Tomans
}

export interface LoanItem {
  id: string;
  title: string;
  lenderName: string;
  totalAmount: number; // in Tomans
  installmentAmount: number; // in Tomans
  totalInstallments: number;
  paidInstallments: number;
  dueDayOfMonth: number; // 1 to 31
  startDate?: string;
  notes?: string;
  createdAt: string;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  pinned: boolean;
  color?: string;
  createdAt: string;
  updatedAt: string;
}

// CRM Entities
export interface CRMCustomer {
  id: string;
  name: string;
  company?: string;
  phone?: string;
  email?: string;
  totalOrders: number;
  totalSpent: number; // in Tomans
  status: 'active' | 'potential' | 'inactive';
  notes?: string;
  tags?: string[];
  createdAt: string;
}

export type CRMOrderStatus = 'lead' | 'negotiation' | 'confirmed' | 'delivered' | 'cancelled';

export interface CRMOrderItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number; // in Tomans
}

export interface CRMOrder {
  id: string;
  orderNumber: string;
  title: string;
  customerId: string;
  customerName: string;
  amount: number; // in Tomans
  status: CRMOrderStatus;
  date: string; // YYYY-MM-DD
  deliveryDate?: string;
  priority?: 'high' | 'medium' | 'low';
  items?: CRMOrderItem[];
  notes?: string;
  createdAt: string;
}

// Docs / Pamphlet Entities (Directory Tree & Word-like Documents)
export interface DocFileItem {
  id: string;
  name: string;
  type: 'file' | 'folder';
  parentId: string | null; // null represents root
  content?: string; // Rich formatted text / HTML
  tags?: string[];
  favorite?: boolean;
  color?: string;
  createdAt: string;
  updatedAt: string;
}

// Dashboard Widgets Customization
export interface DashboardWidgetConfig {
  id: string; // 'clock' | 'player' | 'finance' | 'weekly_planner' | 'habits_chart' | 'crm_summary' | 'tasks_summary' | 'goals_summary'
  title: string;
  visible: boolean;
  size: '1x' | '2x' | 'full'; // grid span width
}

export interface AppState {
  habits: Habit[];
  journals: Journal[];
  events: PlannerEvent[];
  tracks: Track[];
  focusSessions: FocusSession[];
  books?: Book[];
  goals?: Goal[];
  mindMaps?: MindMap[];
  notes?: Note[];
  financeTransactions?: FinanceTransaction[];
  assets?: AssetItem[];
  budgets?: BudgetLimit[];
  loans?: LoanItem[];
  crmCustomers?: CRMCustomer[];
  crmOrders?: CRMOrder[];
  docs?: DocFileItem[];
  mcpServers?: MCPServerConfig[];
  dashboardWidgets?: DashboardWidgetConfig[];
  settings: Settings;
}
