/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { 
  AppState, Habit, Journal, PlannerEvent, Track, FocusSession, 
  Book, Goal, Note, CRMCustomer, CRMOrder, DocFileItem, DashboardWidgetConfig,
  MCPServerConfig 
} from './types';
import { setGeminiApiKey } from './lib/secureKey';

// One-time migration: an old localStorage state / backup file may still carry a
// plaintext Gemini key. Move it into the OS credential store and strip it from
// the state so it can never be written to localStorage, backups or Drive again.
export function migrateAndStripLegacyApiKey(state: any): any {
  const legacyKey = state?.settings?.customApiKey;
  if (typeof legacyKey === 'string' && legacyKey.trim()) {
    setGeminiApiKey(legacyKey.trim()).catch(() => {});
  }
  if (state?.settings && 'customApiKey' in state.settings) {
    const { customApiKey, ...restSettings } = state.settings;
    return { ...state, settings: restSettings };
  }
  return state;
}

// Audio Chime notification helper using Web Audio API
export function playNotificationChime() {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;
    
    // First tone (E5 = 659.25Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now);
    gain1.gain.setValueAtTime(0.2, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.35);

    // Second tone (A5 = 880Hz)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.18);
    gain2.gain.setValueAtTime(0.25, now + 0.18);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.18);
    osc2.stop(now + 0.65);
  } catch (err) {
    console.log('Audio Context error:', err);
  }
}

// Persian date formatting helpers
export const JALALI_MONTH_DAYS = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29];

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند'
];

export function isJalaliLeapYear(jy: number): boolean {
  const r = (jy - 979) % 33;
  return [1, 5, 9, 13, 17, 22, 26, 30].includes(r);
}

export function getDaysInJalaliMonth(jy: number, jm: number): number {
  if (jm >= 1 && jm <= 6) return 31;
  if (jm >= 7 && jm <= 11) return 30;
  if (jm === 12) {
    return isJalaliLeapYear(jy) ? 30 : 29;
  }
  return 30;
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  let jy2 = jy - 979;
  let jm2 = jm - 1;
  let jd2 = jd - 1;

  let j_day_no = 365 * jy2 + Math.floor(jy2 / 33) * 8 + Math.floor(((jy2 % 33) + 3) / 4);
  for (let i = 0; i < jm2; ++i) {
    j_day_no += JALALI_MONTH_DAYS[i];
  }
  j_day_no += jd2;

  let g_day_no = j_day_no + 79;

  let gy = 1600 + 400 * Math.floor(g_day_no / 146097);
  g_day_no %= 146097;

  let leap = true;
  if (g_day_no >= 36525) {
    g_day_no--;
    gy += 100 * Math.floor(g_day_no / 36524);
    g_day_no %= 36524;

    if (g_day_no >= 365) {
      g_day_no++;
    } else {
      leap = false;
    }
  }

  gy += 4 * Math.floor(g_day_no / 1461);
  g_day_no %= 1461;

  if (g_day_no >= 366) {
    leap = false;
    g_day_no--;
    gy += Math.floor(g_day_no / 365);
    g_day_no %= 365;
  }

  const g_days_in_month = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (let i = 0; g_day_no >= g_days_in_month[i]; i++) {
    g_day_no -= g_days_in_month[i];
    gm = i + 1;
  }
  gm++;
  const gd = g_day_no + 1;

  return { gy, gm, gd };
}

export function gregorianToJalali(gy: number, gm: number, gd: number): { jy: number; jm: number; jd: number } {
  const g_days_in_month = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  let gy2 = gy - 1600;
  let gm2 = gm - 1;
  let gd2 = gd - 1;

  let g_day_no = 365 * gy2 + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400);

  for (let i = 0; i < gm2; ++i) {
    g_day_no += g_days_in_month[i];
  }
  if (gm2 > 1 && ((gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0)) {
    g_day_no++;
  }
  g_day_no += gd2;

  let j_day_no = g_day_no - 79;

  let j_np = Math.floor(j_day_no / 12053);
  j_day_no %= 12053;

  let jy = 979 + 33 * j_np + 4 * Math.floor(j_day_no / 1461);
  j_day_no %= 1461;

  if (j_day_no >= 366) {
    jy += Math.floor((j_day_no - 1) / 365);
    j_day_no = (j_day_no - 1) % 365;
  }

  let jm = 0;
  for (let i = 0; i < 11 && j_day_no >= JALALI_MONTH_DAYS[i]; ++i) {
    j_day_no -= JALALI_MONTH_DAYS[i];
    jm = i + 1;
  }
  jm++;
  let jd = j_day_no + 1;

  return { jy, jm, jd };
}

export function getJalaliParts(date: Date = new Date()): { year: number; month: number; day: number } {
  const gy = date.getFullYear();
  const gm = date.getMonth() + 1;
  const gd = date.getDate();
  const { jy, jm, jd } = gregorianToJalali(gy, gm, gd);
  return { year: jy, month: jm, day: jd };
}

export function jalaliToDateStr(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  const year = gy;
  const month = String(gm).padStart(2, '0');
  const day = String(gd).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPersianDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      dateStyle: 'full'
    }).format(date);
  } catch (e) {
    return date.toLocaleDateString('fa-IR');
  }
}

export function getPersianDayNameAndDate(date: Date = new Date()): { dayName: string; persianDateString: string } {
  try {
    const weekdayFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long' });
    const dateFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    return {
      dayName: weekdayFormatter.format(date),
      persianDateString: dateFormatter.format(date)
    };
  } catch (e) {
    return {
      dayName: 'امروز',
      persianDateString: date.toLocaleDateString('fa-IR')
    };
  }
}

export function formatTimeFa(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(date);
  } catch (e) {
    return date.toLocaleTimeString('fa-IR');
  }
}

export function getTodayStr(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPastDateStr(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Convert YYYY-MM-DD to Persian Date representation
export function convertToPersianDate(dateStr: string): string {
  try {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const gy = parseInt(parts[0], 10);
      const gm = parseInt(parts[1], 10);
      const gd = parseInt(parts[2], 10);
      if (!isNaN(gy) && !isNaN(gm) && !isNaN(gd)) {
        const { jy, jm, jd } = gregorianToJalali(gy, gm, gd);
        const monthName = JALALI_MONTH_NAMES[jm - 1] || '';
        return `${jd} ${monthName} ${jy}`;
      }
    }
    const d = new Date(dateStr + (dateStr.includes('T') ? '' : 'T00:00:00'));
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(d);
  } catch (e) {
    return dateStr;
  }
}

// Convert YYYY-MM-DD to full Persian date with Day of Week (e.g. شنبه، ۴ شهریور ۱۴۰۵)
export function getPersianFullDate(dateStr: string): string {
  try {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const gy = parseInt(parts[0], 10);
      const gm = parseInt(parts[1], 10);
      const gd = parseInt(parts[2], 10);
      const d = new Date(gy, gm - 1, gd);
      const weekdayFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long' });
      const dayName = weekdayFormatter.format(d);
      const { jy, jm, jd } = gregorianToJalali(gy, gm, gd);
      const monthName = JALALI_MONTH_NAMES[jm - 1] || '';
      return `${dayName}، ${jd} ${monthName} ${jy}`;
    }
    const d = new Date(dateStr + (dateStr.includes('T') ? '' : 'T00:00:00'));
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(d);
  } catch (e) {
    return dateStr;
  }
}

export const DEFAULT_TRACKS: Track[] = [];

export const INITIAL_BOOKS: Book[] = [];

export const INITIAL_GOALS: Goal[] = [];

export const INITIAL_NOTES: Note[] = [];

export const DEFAULT_CRM_CUSTOMERS: CRMCustomer[] = [
  {
    id: 'cust_1',
    name: 'مهندس حسینی',
    company: 'فناوری داده پایا',
    phone: '۰۹۱۲۳۴۵۶۷۸۹',
    email: 'hosseini@paya-tech.ir',
    totalOrders: 3,
    totalSpent: 42000000,
    status: 'active',
    notes: 'مشتری کلیدی حوزه زیرساخت نرم‌افزاری، پرداخت‌های منظم',
    tags: ['شرکتی', 'VIP', 'نرم‌افزار'],
    createdAt: '2026-09-15'
  },
  {
    id: 'cust_2',
    name: 'خانم دکتر صادقی',
    company: 'کلینیک سلامت نوین',
    phone: '۰۹۳۵۹۸۷۶۵۴۳',
    email: 'info@novin-clinic.ir',
    totalOrders: 1,
    totalSpent: 16500000,
    status: 'active',
    notes: 'پروژه اتوماسیون نوبت‌دهی آنلاین',
    tags: ['پزشکی', 'اتوماسیون'],
    createdAt: '2026-09-28'
  },
  {
    id: 'cust_3',
    name: 'آقای کاظمی',
    company: 'استودیو معماری طاق',
    phone: '۰۹۱۸۱۱۱۲۲۳۳',
    email: 'kazemi@taq-studio.com',
    totalOrders: 2,
    totalSpent: 28000000,
    status: 'potential',
    notes: 'در مرحله ارسال پروپوزال برای سامانه رندرینگ ابری',
    tags: ['معماری', 'سرنخ'],
    createdAt: '2026-10-02'
  }
];

export const DEFAULT_CRM_ORDERS: CRMOrder[] = [
  {
    id: 'ord_1',
    orderNumber: 'ORD-101',
    title: 'توسعه پلتفرم مدیریت انبار و فاکتور',
    customerId: 'cust_1',
    customerName: 'مهندس حسینی (پایا)',
    amount: 24000000,
    status: 'confirmed',
    date: '2026-10-04',
    deliveryDate: '2026-11-10',
    priority: 'high',
    notes: 'قسط اول ۵۰٪ پرداخت شده است.',
    items: [
      { id: 'i1', name: 'پیاده‌سازی پنل مدیریت سفارشات', quantity: 1, unitPrice: 16000000 },
      { id: 'i2', name: 'ماژول گزارش‌گیری و خروجی اکسل', quantity: 1, unitPrice: 8000000 }
    ],
    createdAt: '2026-10-04'
  },
  {
    id: 'ord_2',
    orderNumber: 'ORD-102',
    title: 'پشتیبانی سه‌ماهه زیرساخت سرور و بک‌آپ',
    customerId: 'cust_1',
    customerName: 'مهندس حسینی (پایا)',
    amount: 18000000,
    status: 'delivered',
    date: '2026-09-20',
    deliveryDate: '2026-09-30',
    priority: 'medium',
    notes: 'تحویل داده شده و تسویه حساب کامل انجام گرفت.',
    createdAt: '2026-09-20'
  },
  {
    id: 'ord_3',
    orderNumber: 'ORD-103',
    title: 'طراحی پروتوتایپ و بازطراحی UI وبسایت',
    customerId: 'cust_2',
    customerName: 'دکتر صادقی (کلینیک نوین)',
    amount: 16500000,
    status: 'negotiation',
    date: '2026-10-08',
    deliveryDate: '2026-10-28',
    priority: 'high',
    notes: 'جلسه بررسی فایروال و تست نهایی روز یکشنبه.',
    items: [
      { id: 'i3', name: 'طراحی رابط کاربری Figma', quantity: 1, unitPrice: 11000000 },
      { id: 'i4', name: 'پیاده‌سازی واکنش‌گرا با Tailwind', quantity: 1, unitPrice: 5500000 }
    ],
    createdAt: '2026-10-08'
  },
  {
    id: 'ord_4',
    orderNumber: 'ORD-104',
    title: 'مشاوره راهکارهای هوش مصنوعی و اتوماسیون',
    customerId: 'cust_3',
    customerName: 'آقای کاظمی (استودیو طاق)',
    amount: 9500000,
    status: 'lead',
    date: '2026-10-12',
    priority: 'low',
    notes: 'ارسال پروپوزال فنی منتظر تایید هیئت مدیره',
    createdAt: '2026-10-12'
  }
];

export const DEFAULT_DOCS: DocFileItem[] = [
  {
    id: 'folder_uni',
    name: 'جزوات دانشگاهی و تخصصی',
    type: 'folder',
    parentId: null,
    color: '#8b5cf6',
    createdAt: '2026-10-01',
    updatedAt: '2026-10-01'
  },
  {
    id: 'folder_contracts',
    name: 'قراردادها و اسناد حقوقی',
    type: 'folder',
    parentId: null,
    color: '#0ea5e9',
    createdAt: '2026-10-02',
    updatedAt: '2026-10-02'
  },
  {
    id: 'doc_1',
    name: 'معماری سیستم‌های نرم‌افزاری و الگوهای طراحی',
    type: 'file',
    parentId: 'folder_uni',
    content: `<h1>معماری سیستم‌های توزیع‌شده و الگوهای مقیاس‌پذیری</h1>
<p>این جزوه خلاصه‌ای از اصول کلیدی طراحی سیستم‌های مقیاس‌پذیر در محیط‌های ابری و محلی است.</p>
<h2>۱. اصول Clean Architecture</h2>
<p>تفکیک منطق دامنه (Domain Logic) از فریم‌ورک‌ها و دیتابیس‌ها موجب تست‌پذیری حداکثری و مستقل بودن کد خواهد شد.</p>
<ul>
  <li><strong>مستقل از UI:</strong> رابط کاربری بدون تغییر در لایه هسته قابل تعویض است.</li>
  <li><strong>مستقل از دیتابیس:</strong> تغییر از دیتابیس محلی به کلاود هیچ اثری روی منطق اصلی ندارد.</li>
  <li><strong>قاعده وابستگی:</strong> جریان وابستگی‌ها همواره از بیرون به سمت لایه‌های درونی حرکت می‌کند.</li>
</ul>
<blockquote>طراحی تمیز هزینه‌های نگهداری کد را تا ۷۰ درصد کاهش می‌دهد.</blockquote>`,
    tags: ['معماری', 'برنامه‌نویسی'],
    favorite: true,
    createdAt: '2026-10-03',
    updatedAt: '2026-10-05'
  },
  {
    id: 'doc_2',
    name: 'قرارداد محرمانگی و توسعه نرم‌افزار',
    type: 'file',
    parentId: 'folder_contracts',
    content: `<h1>قرارداد حفظ محرمانگی اطلاعات (NDA) و تعهدات فنی</h1>
<p>این قرارداد فی‌مابین کارفرما و مجری با هدف حفظ و صیانت از داده‌های تجاری و کدهای منبع منعقد می‌گردد.</p>
<h2>ماده ۱: موضوع قرارداد</h2>
<p>کلیه اطلاعات فنی، دسترسی‌های سرور، سورس‌کد و پایگاه‌داده‌های مشترک به عنوان اطلاعات محرمانه تلقی می‌شوند.</p>
<h2>ماده ۲: مدت تعهدات</h2>
<p>تعهدات حفظ محرمانگی تا ۲۴ ماه پس از اتمام همکاری به قوت خود باقی خواهد بود.</p>`,
    tags: ['قرارداد', 'حقوقی'],
    favorite: false,
    createdAt: '2026-10-04',
    updatedAt: '2026-10-04'
  },
  {
    id: 'doc_3',
    name: 'برنامه استراتژیک رشد فصلی',
    type: 'file',
    parentId: null,
    content: `<h1>نقشه راه سه ماهه سوم</h1>
<p>تمرکز اصلی بر توسعه سهم بازار، تثبیت روابط مشتریان در CRM و بهینه‌سازی جریان کار روزانه قرار دارد.</p>`,
    tags: ['اهداف', 'استراتژی'],
    favorite: true,
    createdAt: '2026-10-06',
    updatedAt: '2026-10-06'
  }
];

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'clock', title: 'ساعت و تقویم زنده', visible: true, size: 'half' },
  { id: 'player', title: 'موزیک پلیر شخصی', visible: true, size: 'half' },
  { id: 'weekly_planner', title: 'برنامه‌ریزی هفتگی', visible: true, size: '2x' },
  { id: 'daily_habits', title: 'عادت‌های روزانه شما', visible: true, size: '1x' },
  { id: 'crm_summary', title: 'سفارش‌ها و پایپ‌لاین CRM', visible: true, size: '1x' },
  { id: 'habits_chart', title: 'نمودار فعالیت عادات', visible: true, size: '2x' },
  { id: 'finance', title: 'خلاصه وضعیت مالی', visible: true, size: '1x' },
  { id: 'tasks_summary', title: 'تسک‌های معوقه و امروز', visible: true, size: '1x' },
  { id: 'journal_recent', title: 'آخرین یادداشت‌های ژورنال', visible: true, size: '1x' },
  { id: 'goals_tracker', title: 'اهداف و تارگت‌های کلیدی', visible: true, size: 'half' },
  { id: 'docs_recent', title: 'اسناد و جزوات اخیر', visible: true, size: 'half' }
];

export const DEFAULT_MCP_SERVERS: MCPServerConfig[] = [
  {
    id: 'mcp_universal',
    name: 'Pensiv Universal MCP (اتصال سراسری و مستقل از سیستم‌عامل)',
    transport: 'sse',
    url: 'http://127.0.0.1:3000/api/mcp/sse',
    description: 'سرور جامع بر بستر HTTP/SSE - بدون نیاز به مسیر فایل، کاملاً مستقل از سیستم‌عامل (Windows, macOS, Linux) و سازگار با همه ایجنت‌ها',
    enabled: true,
    status: 'connected',
  },
  {
    id: 'mcp_universal_stdio',
    name: 'Pensiv Universal Stdio (پروسس محلی همه محیط‌ها)',
    transport: 'stdio',
    command: 'node',
    args: ['scripts/pensiv-mcp.cjs', '--agent=universal'],
    description: 'اجرای اسکریپت MCP از طریق Stdio با دسترسی مستقیم محلی به تسک‌ها، ژورنال‌ها و CRM در کلیه محیط‌ها',
    enabled: true,
    status: 'connected',
  },
  {
    id: 'mcp_antigravity',
    name: 'Antigravity Core Bridge (گوگل آنتی‌گرویتی)',
    transport: 'stdio',
    command: 'node',
    args: ['scripts/pensiv-mcp.cjs', '--agent=antigravity'],
    description: 'پل ارتباطی اختصاصی با Google Antigravity IDE برای همگام‌سازی بلادرنگ تسک‌ها، CRM و اسناد',
    enabled: true,
    status: 'connected',
  },
  {
    id: 'mcp_claude',
    name: 'Claude Context Protocol (کلاد دسکتاپ و کد)',
    transport: 'stdio',
    command: 'node',
    args: ['scripts/pensiv-mcp.cjs', '--agent=claude'],
    description: 'اتصال استاندارد با Anthropic Claude Desktop & Claude Code جهت تزریق داده‌های ذهن دوم Pensiv',
    enabled: true,
    status: 'connected',
  },
  {
    id: 'mcp_codex',
    name: 'Codex / Cursor Developer Agent (کدکس و کورسور)',
    transport: 'stdio',
    command: 'node',
    args: ['scripts/pensiv-mcp.cjs', '--agent=codex'],
    description: 'ابزارها، اسناد فنی، و پایپ‌لاین تسک‌ها برای محیط‌های توسعه OpenAI Codex و Cursor IDE',
    enabled: true,
    status: 'connected',
  }
];

export const INITIAL_STATE: AppState = {
  habits: [],
  journals: [],
  events: [],
  tracks: DEFAULT_TRACKS,
  focusSessions: [],
  books: INITIAL_BOOKS,
  goals: INITIAL_GOALS,
  notes: INITIAL_NOTES,
  financeTransactions: [],
  assets: [],
  budgets: [],
  crmCustomers: DEFAULT_CRM_CUSTOMERS,
  crmOrders: DEFAULT_CRM_ORDERS,
  docs: DEFAULT_DOCS,
  mcpServers: DEFAULT_MCP_SERVERS,
  dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
  settings: {
    theme: 'dark',
    userName: 'کاربر Pensiv',
    syncDirectoryPath: './pensiv_backups',
    autoLoadOnStartup: true,
    autoBackupOnExit: true,
    autoPeriodicBackup: true
  }
};

// Load state from local storage or return initial
export function loadSavedState(): AppState {
  const raw = loadSavedStateRaw();
  const clean = migrateAndStripLegacyApiKey(raw);
  if (clean !== raw) {
    try { localStorage.setItem('pensiv_app_state', JSON.stringify(clean)); } catch {}
  }
  return clean;
}

function loadSavedStateRaw(): AppState {
  try {
    const isLayoutV6 = localStorage.getItem('pensiv_dashboard_layout_v6');
    if (!isLayoutV6) {
      localStorage.setItem('pensiv_dashboard_layout_v6', 'true');
      const saved = localStorage.getItem('pensiv_app_state');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          parsed.dashboardWidgets = DEFAULT_DASHBOARD_WIDGETS;
          localStorage.setItem('pensiv_app_state', JSON.stringify(parsed));
        } catch {}
      }
    }

    const isMcpV4 = localStorage.getItem('pensiv_mcp_defaults_v4');
    if (!isMcpV4) {
      localStorage.setItem('pensiv_mcp_defaults_v4', 'true');
      const saved = localStorage.getItem('pensiv_app_state');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          parsed.mcpServers = DEFAULT_MCP_SERVERS;
          localStorage.setItem('pensiv_app_state', JSON.stringify(parsed));
        } catch {}
      }
    }

    const isCleared = localStorage.getItem('pensiv_app_cleared_v4');
    if (!isCleared) {
      localStorage.setItem('pensiv_app_cleared_v4', 'true');
      const saved = localStorage.getItem('pensiv_app_state');
      let base = INITIAL_STATE;
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          base = {
            ...INITIAL_STATE,
            ...parsed,
            crmCustomers: parsed.crmCustomers && parsed.crmCustomers.length > 0 ? parsed.crmCustomers : DEFAULT_CRM_CUSTOMERS,
            crmOrders: parsed.crmOrders && parsed.crmOrders.length > 0 ? parsed.crmOrders : DEFAULT_CRM_ORDERS,
            docs: parsed.docs && parsed.docs.length > 0 ? parsed.docs : DEFAULT_DOCS,
            dashboardWidgets: parsed.dashboardWidgets || DEFAULT_DASHBOARD_WIDGETS
          };
        } catch {
          base = INITIAL_STATE;
        }
      }
      localStorage.setItem('pensiv_app_state', JSON.stringify(base));
      return base;
    }

    const saved = localStorage.getItem('pensiv_app_state');
    if (saved) {
      const parsed = JSON.parse(saved);
      let tracks = Array.isArray(parsed.tracks) ? parsed.tracks : DEFAULT_TRACKS;
      // Filter out legacy soundhelix demo tracks
      tracks = tracks.filter((t: any) => !t.url || !t.url.includes('soundhelix.com'));
      if (tracks.length === 0) {
        tracks = DEFAULT_TRACKS;
      }
      return {
        ...INITIAL_STATE,
        ...parsed,
        tracks,
        books: parsed.books || [],
        goals: parsed.goals || [],
        notes: parsed.notes || [],
        financeTransactions: parsed.financeTransactions || [],
        assets: parsed.assets || [],
        budgets: parsed.budgets || [],
        crmCustomers: parsed.crmCustomers || DEFAULT_CRM_CUSTOMERS,
        crmOrders: parsed.crmOrders || DEFAULT_CRM_ORDERS,
        docs: parsed.docs || DEFAULT_DOCS,
        mcpServers: parsed.mcpServers && parsed.mcpServers.length > 0 ? parsed.mcpServers : DEFAULT_MCP_SERVERS,
        dashboardWidgets: parsed.dashboardWidgets || DEFAULT_DASHBOARD_WIDGETS,
        settings: { ...INITIAL_STATE.settings, ...(parsed.settings || {}) }
      };
    }
  } catch (e) {
    console.error('Error loading state from localStorage:', e);
  }
  return INITIAL_STATE;
}

// Check if a planner event occurs on a specific target date (supporting daily, weekly, monthly recurrence)
export function isEventOccurringOnDate(event: PlannerEvent, targetDateStr: string): boolean {
  if (!event) return false;
  if (!event.recurring || event.recurring === 'none') {
    return event.date === targetDateStr;
  }

  // Recurring events only occur on or after their start date
  if (targetDateStr < event.date) {
    return false;
  }

  if (event.recurring === 'daily') {
    return true;
  }

  if (event.recurring === 'weekly') {
    const targetDateObj = new Date(targetDateStr + 'T00:00:00');
    if (isNaN(targetDateObj.getTime())) return false;
    const targetDayOfWeek = targetDateObj.getDay(); // 0: Sun, 1: Mon, ... 6: Sat

    if (event.recurringDaysOfWeek && event.recurringDaysOfWeek.length > 0) {
      return event.recurringDaysOfWeek.includes(targetDayOfWeek);
    }
    const originDateObj = new Date(event.date + 'T00:00:00');
    return originDateObj.getDay() === targetDayOfWeek;
  }

  if (event.recurring === 'monthly') {
    const targetDateObj = new Date(targetDateStr + 'T00:00:00');
    if (isNaN(targetDateObj.getTime())) return false;
    const targetJalali = getJalaliParts(targetDateObj);
    
    if (event.recurringDayOfMonth && event.recurringDayOfMonth >= 1 && event.recurringDayOfMonth <= 31) {
      const maxDaysInTargetMonth = getDaysInJalaliMonth(targetJalali.year, targetJalali.month);
      const effectiveDay = Math.min(event.recurringDayOfMonth, maxDaysInTargetMonth);
      return targetJalali.day === effectiveDay;
    }

    const originDateObj = new Date(event.date + 'T00:00:00');
    const originJalali = getJalaliParts(originDateObj);
    return targetJalali.day === originJalali.day;
  }

  return event.date === targetDateStr;
}

// Check if an event is completed on a specific target date
export function isEventCompletedOnDate(event: PlannerEvent, targetDateStr: string): boolean {
  if (!event) return false;
  if (event.completedDates && event.completedDates.includes(targetDateStr)) {
    return true;
  }
  if (event.date === targetDateStr && event.completed) {
    return true;
  }
  // If it's a non-recurring event and marked completed, it's completed on its date
  if ((!event.recurring || event.recurring === 'none') && event.completed && (!targetDateStr || event.date === targetDateStr)) {
    return true;
  }
  return false;
}

// Check if an event is completed in general or on its scheduled date
export function isEventCompleted(event: PlannerEvent, targetDateStr?: string): boolean {
  if (!event) return false;
  if (targetDateStr) {
    return isEventCompletedOnDate(event, targetDateStr);
  }
  if (!event.recurring || event.recurring === 'none') {
    return Boolean(event.completed || (event.completedDates && event.completedDates.includes(event.date)));
  }
  // For recurring events without specified date, check today
  return isEventCompletedOnDate(event, getTodayStr());
}

// Get all overdue events scheduled before a reference date (e.g. today or selected date)
export function getOverdueEvents(events: PlannerEvent[], referenceDateStr: string, maxDaysLookback: number = 7): PlannerEvent[] {
  if (!events || !referenceDateStr) return [];
  const overdue: PlannerEvent[] = [];
  const refDateObj = new Date(referenceDateStr + 'T00:00:00');
  const hasValidRef = !isNaN(refDateObj.getTime());

  const formatLocalDate = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  for (const event of events) {
    if (!event) continue;

    const isRecurring = Boolean(event.recurring && event.recurring !== 'none');

    if (isRecurring) {
      if (!hasValidRef) continue;
      for (let offset = 1; offset <= maxDaysLookback; offset++) {
        const d = new Date(refDateObj);
        d.setDate(refDateObj.getDate() - offset);
        const pastDateStr = formatLocalDate(d);
        if (pastDateStr < event.date) break;
        if (isEventOccurringOnDate(event, pastDateStr) && !isEventCompletedOnDate(event, pastDateStr)) {
          overdue.push({ ...event, date: pastDateStr });
        }
      }
      continue;
    }

    // Non-recurring event: scheduled for a date strictly before reference date
    if (event.date < referenceDateStr) {
      const isDone = isEventCompletedOnDate(event, event.date) || event.completed;
      if (!isDone) {
        overdue.push(event);
      }
    }
  }

  // Sort by date descending (most recent past date first), then startTime
  return overdue.sort((a, b) => {
    const cmp = b.date.localeCompare(a.date);
    if (cmp !== 0) return cmp;
    return (a.startTime || '').localeCompare(b.startTime || '');
  });
}

// Save state to local storage
export function saveStateToStorage(state: AppState) {
  try {
    // Defensive: the Gemini key must never be persisted in AppState/localStorage.
    const safeState = state?.settings && 'customApiKey' in (state.settings as any)
      ? { ...state, settings: { ...state.settings, customApiKey: undefined } }
      : state;
    localStorage.setItem('pensiv_app_state', JSON.stringify(safeState));
  } catch (e) {
    console.error('Error saving state to localStorage:', e);
  }
}
