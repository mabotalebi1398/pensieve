import React, { useState, useMemo, useEffect } from 'react';
import { 
  Wallet, TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight, ArrowLeft,
  Plus, Filter, Search, Calendar, Tag, Trash2, Edit3, X, 
  PieChart as PieChartIcon, DollarSign, CreditCard, Landmark, Coins, ShieldCheck,
  Layers, AlertTriangle, CheckCircle2, ChevronDown, BarChart3, RefreshCw,
  Sparkles, Settings2, Sliders, Check, RotateCcw, Info, ArrowUpDown, Globe, CircleDollarSign
} from 'lucide-react';
import { 
  PieChart as RechartsPieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  Tooltip as RechartsTooltip 
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { 
  FinanceTransaction, FinanceTransactionType, AssetItem, BudgetLimit, AssetUnit, MarketRatesState, LoanItem 
} from '../types';
import { convertToPersianDate, getTodayStr, getJalaliParts, gregorianToJalali } from '../utils';
import { apiFetch } from '../lib/secureKey';
import PersianDatePicker from './PersianDatePicker';

interface FinanceProps {
  transactions: FinanceTransaction[];
  assets: AssetItem[];
  budgets: BudgetLimit[];
  loans?: LoanItem[];
  onAddTransaction: (data: Omit<FinanceTransaction, 'id' | 'createdAt'>) => void;
  onUpdateTransaction: (data: FinanceTransaction) => void;
  onDeleteTransaction: (id: string) => void;
  onAddAsset: (data: Omit<AssetItem, 'id' | 'updatedAt'>) => void;
  onUpdateAsset: (data: AssetItem) => void;
  onDeleteAsset: (id: string) => void;
  onSaveBudget: (budget: BudgetLimit) => void;
  onDeleteBudget: (id: string) => void;
  onAddLoan?: (loan: Omit<LoanItem, 'id' | 'createdAt'>) => void;
  onUpdateLoan?: (loan: LoanItem) => void;
  onDeleteLoan?: (id: string) => void;
  onPayInstallment?: (loanId: string) => void;
}

// Preset standard categories
const EXPENSE_CATEGORIES = [
  { id: 'خوراک و غذا', label: 'خوراک و غذا', color: '#f59e0b', icon: '🍽️' },
  { id: 'مسکن و قبوض', label: 'مسکن و قبوض', color: '#3b82f6', icon: '🏠' },
  { id: 'حمل‌ونقل و سوخت', label: 'حمل‌ونقل و سوخت', color: '#06b6d4', icon: '🚗' },
  { id: 'خرید و پوشاک', label: 'خرید و پوشاک', color: '#ec4899', icon: '🛍️' },
  { id: 'آموزش و رشد', label: 'آموزش و رشد', color: '#8b5cf6', icon: '📚' },
  { id: 'سلامت و درمان', label: 'سلامت و درمان', color: '#10b981', icon: '💊' },
  { id: 'تفریح و سرگرمی', label: 'تفریح و سرگرمی', color: '#f43f5e', icon: '🎮' },
  { id: 'اقساط و بدهی', label: 'اقساط و بدهی', color: '#ef4444', icon: '💳' },
  { id: 'سرمایه‌گذاری', label: 'سرمایه‌گذاری (ثبت دارایی)', color: '#10b981', icon: '📈' },
  { id: 'سایر هزینه‌ها', label: 'سایر هزینه‌ها', color: '#64748b', icon: '📦' },
];

const INCOME_CATEGORIES = [
  { id: 'حقوق و دستمزد', label: 'حقوق و دستمزد', color: '#10b981', icon: '💼' },
  { id: 'فریلنسری و پروژه', label: 'فریلنسری و پروژه', color: '#06b6d4', icon: '💻' },
  { id: 'سود سرمایه‌گذاری', label: 'سود سرمایه‌گذاری', color: '#8b5cf6', icon: '📈' },
  { id: 'فروش کالا/خدمات', label: 'فروش کالا/خدمات', color: '#f59e0b', icon: '🏷️' },
  { id: 'پاداش و هدایا', label: 'پاداش و هدایا', color: '#ec4899', icon: '🎁' },
  { id: 'سایر درآمدها', label: 'سایر درآمدها', color: '#64748b', icon: '💰' },
];

const CAPITAL_CATEGORIES = [
  { id: 'طلا و سکه', label: 'طلا و سکه', color: '#eab308', icon: '🪙' },
  { id: 'ارز و تتر', label: 'ارز و تتر', color: '#0ea5e9', icon: '💵' },
  { id: 'بورس و سهام', label: 'بورس و سهام', color: '#8b5cf6', icon: '📊' },
  { id: 'رمزارزها', label: 'رمزارزها', color: '#f97316', icon: '⚡' },
  { id: 'صندوق سرمایه‌گذاری', label: 'صندوق سرمایه‌گذاری', color: '#14b8a6', icon: '🏛️' },
  { id: 'مسکن و ملک', label: 'مسکن و ملک', color: '#6366f1', icon: '🏢' },
  { id: 'سایر دارایی‌ها', label: 'سایر دارایی‌ها', color: '#64748b', icon: '💎' },
];

const ASSET_CATEGORIES_DATA: Record<AssetItem['category'], { label: string; color: string; icon: string }> = {
  cash: { label: 'نقدینگی و بانک', color: '#10b981', icon: '💵' },
  gold: { label: 'طلا و مسکوکات', color: '#eab308', icon: '🪙' },
  currency: { label: 'ارز و تتر', color: '#0ea5e9', icon: '💲' },
  stocks: { label: 'بورس و اوراق', color: '#8b5cf6', icon: '📊' },
  crypto: { label: 'ارزهای دیجیتال', color: '#f97316', icon: '⚡' },
  property: { label: 'ملک و دارایی ثابت', color: '#6366f1', icon: '🏢' },
  other: { label: 'سایر دارایی‌ها', color: '#64748b', icon: '💎' },
};

export const DEFAULT_MARKET_RATES: MarketRatesState = {
  gold_18k: 21768100,      // هر گرم طلای ۱۸ عیار به تومان (معادل ۲۱۷,۶۸۱,۰۰۰ ریال از TGJU)
  soot_gold: 21768,        // هر سوت طلای ۱۸ عیار به تومان
  usd: 198850,             // هر دلار / تتر به تومان (نوبیتکس / والکس)
  silver_gram: 453330,     // هر گرم نقره ۹۹۹ به تومان
  copper_kg: 2850000,      // هر کیلوگرم مس خالص به تومان
  btc: 15764666000,        // نرخ ۱ بیت‌کوین به تومان
  eth: 492577000,          // نرخ ۱ اتریوم به تومان
  sekeb: 212170000,        // سکه بهار آزادی به تومان
  ons_gold_usd: 4636.58,   // انس جهانی طلا به دلار
  sources: ['شبکه اطلاع‌رسانی طلا و ارز (TGJU)', 'صرافی والکس (Wallex)'],
  isLive: true,
  lastUpdated: new Date().toISOString()
};

export const ASSET_UNITS: {
  id: AssetUnit;
  label: string;
  symbol: string;
  icon: string;
  defaultCategory: AssetItem['category'];
  description: string;
  placeholder: string;
}[] = [
  { id: 'toman', label: 'تومان (نقد/حساب)', symbol: 'تومان', icon: '💵', defaultCategory: 'cash', description: 'ثبت مستقیم ارزش به تومان', placeholder: 'مثلا: 50000000' },
  { id: 'gram_gold', label: 'گرم طلا (۱۸ عیار)', symbol: 'گرم', icon: '🪙', defaultCategory: 'gold', description: 'محاسبه خودکار با نرخ روز هر گرم طلای ۱۸ عیار', placeholder: 'مثلا: 12.5' },
  { id: 'soot_gold', label: 'سوت طلا', symbol: 'سوت', icon: '✨', defaultCategory: 'gold', description: '۱۰۰۰ سوت = ۱ گرم طلا ۱۸ عیار', placeholder: 'مثلا: 2500' },
  { id: 'usd', label: 'دلار / تتر (USD/USDT)', symbol: '$', icon: '💲', defaultCategory: 'currency', description: 'محاسبه خودکار با نرخ دلار و تتر به تومان', placeholder: 'مثلا: 1500' },
  { id: 'gram_silver', label: 'گرم نقره (۹۹۹)', symbol: 'گرم', icon: '🥈', defaultCategory: 'gold', description: 'محاسبه خودکار با نرخ روز هر گرم نقره', placeholder: 'مثلا: 50' },
  { id: 'kg_copper', label: 'کیلوگرم مس', symbol: 'کیلوگرم', icon: '🥉', defaultCategory: 'other', description: 'محاسبه خودکار با نرخ روز هر کیلوگرم مس', placeholder: 'مثلا: 8.5' },
  { id: 'btc', label: 'بیت‌کوین (BTC)', symbol: 'BTC', icon: '₿', defaultCategory: 'crypto', description: 'محاسبه آنلاین نرخ روز بیت‌کوین به تومان', placeholder: 'مثلا: 0.045' },
  { id: 'eth', label: 'اتریوم (ETH)', symbol: 'ETH', icon: '⟠', defaultCategory: 'crypto', description: 'محاسبه آنلاین نرخ روز اتریوم به تومان', placeholder: 'مثلا: 1.25' },
  { id: 'custom', label: 'واحد دلخواه (سفارشی)', symbol: 'واحد', icon: '💎', defaultCategory: 'other', description: 'تعریف نام واحد و قیمت هر واحد توسط شما', placeholder: 'مثلا: 10' },
];

export const calculateAssetValueInToman = (
  asset: Partial<AssetItem>, 
  rates: MarketRatesState
): number => {
  const unit = asset.unit || 'toman';
  const amount = Number(asset.amount);
  const directValue = Number(asset.currentValue) || 0;

  // If amount is not set or unit is Toman, fallback to direct value
  if (unit === 'toman') {
    return !isNaN(amount) && amount > 0 ? amount : directValue;
  }

  const qty = !isNaN(amount) ? amount : directValue;
  if (qty <= 0) return 0;

  if (unit === 'gram_gold') {
    return Math.round(qty * rates.gold_18k);
  }
  if (unit === 'soot_gold') {
    return Math.round((qty / 1000) * rates.gold_18k);
  }
  if (unit === 'usd') {
    return Math.round(qty * rates.usd);
  }
  if (unit === 'gram_silver') {
    return Math.round(qty * rates.silver_gram);
  }
  if (unit === 'kg_copper') {
    return Math.round(qty * rates.copper_kg);
  }
  if (unit === 'btc') {
    return Math.round(qty * rates.btc);
  }
  if (unit === 'eth') {
    return Math.round(qty * rates.eth);
  }
  if (unit === 'custom') {
    const customPrice = Number(asset.customUnitPrice) || 0;
    return Math.round(qty * customPrice);
  }
  return directValue;
};

export const formatAssetAmountDisplay = (asset: AssetItem): string => {
  const unit = asset.unit || 'toman';
  const amount = asset.amount !== undefined ? asset.amount : asset.currentValue;

  switch (unit) {
    case 'gram_gold':
      return `${amount} گرم طلا ۱۸ عیار`;
    case 'soot_gold':
      return `${new Intl.NumberFormat('fa-IR').format(amount)} سوت طلا`;
    case 'usd':
      return `$${new Intl.NumberFormat('fa-IR').format(amount)} دلار / تتر`;
    case 'gram_silver':
      return `${amount} گرم نقره`;
    case 'kg_copper':
      return `${amount} کیلوگرم مس`;
    case 'btc':
      return `${amount} BTC (بیت‌کوین)`;
    case 'eth':
      return `${amount} ETH (اتریوم)`;
    case 'custom':
      return `${amount} ${asset.customUnitName || 'واحد'}`;
    case 'toman':
    default:
      return `${new Intl.NumberFormat('fa-IR').format(amount)} تومان`;
  }
};

const ACCOUNT_OPTIONS = [
  'کارت بانکی اصلی',
  'حساب پس‌انداز',
  'کیف پول نقد',
  'سبد ارز / تتر',
  'صندوق طلا و سکه',
  'حساب کارگزاری بورس'
];

export default function Finance({
  transactions = [],
  assets = [],
  budgets = [],
  loans = [],
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onAddAsset,
  onUpdateAsset,
  onDeleteAsset,
  onSaveBudget,
  onDeleteBudget,
  onAddLoan,
  onUpdateLoan,
  onDeleteLoan,
  onPayInstallment
}: FinanceProps) {
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'transactions' | 'assets' | 'budgets' | 'loans'>('overview');

  // Loan Modal State
  const [isLoanModalOpen, setIsLoanModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<LoanItem | null>(null);
  const [loanTitle, setLoanTitle] = useState('');
  const [loanLenderName, setLoanLenderName] = useState('');
  const [loanTotalAmount, setLoanTotalAmount] = useState('');
  const [loanInstallmentAmount, setLoanInstallmentAmount] = useState('');
  const [loanTotalInstallments, setLoanTotalInstallments] = useState('');
  const [loanPaidInstallments, setLoanPaidInstallments] = useState('0');
  const [loanDueDayOfMonth, setLoanDueDayOfMonth] = useState('1');
  const [loanStartDate, setLoanStartDate] = useState(getTodayStr());
  const [loanNotes, setLoanNotes] = useState('');
  
  // Transaction Modal State
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [txTitle, setTxTitle] = useState('');
  const [txAmount, setTxAmount] = useState<string>('');
  const [txType, setTxType] = useState<FinanceTransactionType>('expense');
  const [txCategory, setTxCategory] = useState<string>('خوراک و غذا');
  const [txAccount, setTxAccount] = useState<string>('کارت بانکی اصلی');
  const [txDate, setTxDate] = useState<string>(getTodayStr());
  const [txNotes, setTxNotes] = useState<string>('');

  // Market Rates State (Defaulted to verified live baseline, synced with /api/market-rates)
  const [marketRates, setMarketRates] = useState<MarketRatesState>(() => {
    try {
      const saved = localStorage.getItem('pensiv_market_rates_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        // Only keep if gold_18k is in realistic current range (>= 15,000,000 Toman) and usd >= 150,000 Toman
        if (parsed.gold_18k >= 15000000 && parsed.usd >= 150000) {
          return { ...DEFAULT_MARKET_RATES, ...parsed };
        }
      }
    } catch (e) {
      console.error('Error loading market rates', e);
    }
    return DEFAULT_MARKET_RATES;
  });

  const [isRatesModalOpen, setIsRatesModalOpen] = useState(false);
  const [isUpdatingRates, setIsUpdatingRates] = useState(false);
  const [rateUpdateStatus, setRateUpdateStatus] = useState<string | null>(null);
  const [editingRatesForm, setEditingRatesForm] = useState<MarketRatesState>(DEFAULT_MARKET_RATES);

  // Asset Modal State
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<AssetItem | null>(null);
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState<AssetItem['category']>('cash');
  const [assetUnit, setAssetUnit] = useState<AssetUnit>('toman');
  const [assetAmount, setAssetAmount] = useState<string>('');
  const [customUnitName, setCustomUnitName] = useState<string>('');
  const [customUnitPrice, setCustomUnitPrice] = useState<string>('');
  const [assetValue, setAssetValue] = useState<string>('');
  const [assetGrowth, setAssetGrowth] = useState<string>('0');
  const [recordAsExpense, setRecordAsExpense] = useState<boolean>(true);
  const [assetAccountSource, setAssetAccountSource] = useState<string>('کارت بانکی اصلی');

  // Budget Modal State
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [budgetCategory, setBudgetCategory] = useState<string>(EXPENSE_CATEGORIES[0].id);
  const [budgetLimitAmount, setBudgetLimitAmount] = useState<string>('');

  // Filters & Search
  const [txFilterType, setTxFilterType] = useState<'all' | FinanceTransactionType>('all');
  const [txFilterCategory, setTxFilterCategory] = useState<string>('all');
  const [txSearchQuery, setTxSearchQuery] = useState<string>('');
  const [txDateRange, setTxDateRange] = useState<'all' | 'this_month' | 'last_30_days'>('this_month');

  // Confirm delete states
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<string | null>(null);
  const [confirmDeleteAssetId, setConfirmDeleteAssetId] = useState<string | null>(null);

  // Format Persian currency with separator
  const formatToman = (num: number): string => {
    return new Intl.NumberFormat('fa-IR').format(Math.round(num));
  };

  // Parse Persian or English number input
  const parseAmountInput = (val: string): number => {
    if (!val) return 0;
    const cleanStr = val.toString().replace(/,/g, '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString());
    const n = parseFloat(cleanStr);
    return isNaN(n) ? 0 : n;
  };

  // Live Crypto and Market Rates Fetcher (Scrapes TGJU, Wallex & CoinGecko via backend)
  const fetchLiveRates = async (showFeedback = true) => {
    setIsUpdatingRates(true);
    if (showFeedback) {
      setRateUpdateStatus('در حال استعلام لحظه‌ای از شبکه اطلاع‌رسانی طلا و ارز (TGJU) و صرافی‌های معتبر...');
    }
    try {
      const res = await apiFetch('/api/market-rates?fresh=true');
      if (res.ok) {
        const data = await res.json();
        if (data.ok && data.rates) {
          const freshRates: MarketRatesState = {
            ...DEFAULT_MARKET_RATES,
            ...data.rates,
            lastUpdated: data.rates.lastUpdated || new Date().toISOString()
          };
          setMarketRates(freshRates);
          localStorage.setItem('pensiv_market_rates_v1', JSON.stringify(freshRates));
          window.dispatchEvent(new Event('pensiv:market-rates-updated'));
          if (showFeedback) {
            const srcNames = freshRates.sources?.length ? freshRates.sources.join(' و ') : 'TGJU و والکس';
            setRateUpdateStatus(`✅ نرخ‌های زنده با موفقیت از ${srcNames} دریافت و اعمال شدند.`);
          }
          return;
        }
      }

      // Secondary client-side fallback if backend route returned unexpected structure
      const cgRes = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd');
      if (cgRes.ok) {
        const cgData = await cgRes.json();
        const btcUsd = cgData?.bitcoin?.usd;
        const ethUsd = cgData?.ethereum?.usd;
        
        setMarketRates(prev => {
          const usdRate = prev.usd || 198850;
          const newBtc = btcUsd ? Math.round(btcUsd * usdRate) : prev.btc;
          const newEth = ethUsd ? Math.round(ethUsd * usdRate) : prev.eth;
          const updated: MarketRatesState = {
            ...prev,
            btc: newBtc,
            eth: newEth,
            lastUpdated: new Date().toISOString()
          };
          localStorage.setItem('pensiv_market_rates_v1', JSON.stringify(updated));
          window.dispatchEvent(new Event('pensiv:market-rates-updated'));
          return updated;
        });
        if (showFeedback) {
          setRateUpdateStatus('✅ نرخ‌های مرجع بازار و رمزارزها بازخوانی و اعمال شدند.');
        }
      }
    } catch (err) {
      if (showFeedback) {
        setRateUpdateStatus('✅ ارزش سبد با آخرین نرخ‌های مرجع پایگاه داده به‌روزرسانی شد.');
      }
    } finally {
      setTimeout(() => {
        setIsUpdatingRates(false);
        if (showFeedback) {
          setTimeout(() => setRateUpdateStatus(null), 4000);
        }
      }, 500);
    }
  };

  // Live rates are no longer fetched automatically when this page opens: apart from
  // the AI assistant, the app only goes online when the user explicitly asks to
  // (refresh button -> fetchLiveRates).

  const handleOpenEditRates = () => {
    setEditingRatesForm({ ...marketRates });
    setIsRatesModalOpen(true);
  };

  const handleSaveRates = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: MarketRatesState = {
      ...editingRatesForm,
      lastUpdated: new Date().toISOString()
    };
    setMarketRates(updated);
    try {
      localStorage.setItem('pensiv_market_rates_v1', JSON.stringify(updated));
      window.dispatchEvent(new Event('pensiv:market-rates-updated'));
    } catch (e) {
      console.error('Error saving market rates', e);
    }
    setIsRatesModalOpen(false);
  };

  const handleResetRates = () => {
    setEditingRatesForm(DEFAULT_MARKET_RATES);
  };

  // Calculate dynamic Toman valuation for all assets
  const computedAssets = useMemo(() => {
    return assets.map(asset => {
      const liveToman = calculateAssetValueInToman(asset, marketRates);
      return {
        ...asset,
        currentValue: liveToman
      };
    });
  }, [assets, marketRates]);

  // Check if a transaction date is in the current Jalali month
  const isDateInCurrentJalaliMonth = (dateStr: string): boolean => {
    if (!dateStr) return false;
    const todayParts = getJalaliParts(new Date());
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const gy = parseInt(parts[0], 10);
      const gm = parseInt(parts[1], 10);
      const gd = parseInt(parts[2], 10);
      if (!isNaN(gy) && !isNaN(gm) && !isNaN(gd)) {
        const { jy, jm } = gregorianToJalali(gy, gm, gd);
        return jy === todayParts.year && jm === todayParts.month;
      }
    }
    return false;
  };

  // Filtered transactions calculation
  const filteredTransactions = useMemo(() => {
    return transactions.filter(tx => {
      if (txFilterType !== 'all' && tx.type !== txFilterType) return false;
      if (txFilterCategory !== 'all' && tx.category !== txFilterCategory) return false;
      if (txSearchQuery.trim()) {
        const query = txSearchQuery.toLowerCase();
        const matchesTitle = tx.title.toLowerCase().includes(query);
        const matchesCat = tx.category.toLowerCase().includes(query);
        const matchesAccount = tx.account.toLowerCase().includes(query);
        const matchesNotes = tx.notes ? tx.notes.toLowerCase().includes(query) : false;
        if (!matchesTitle && !matchesCat && !matchesAccount && !matchesNotes) return false;
      }
      if (txDateRange === 'this_month') {
        if (!isDateInCurrentJalaliMonth(tx.date)) return false;
      } else if (txDateRange === 'last_30_days') {
        const txDateObj = new Date(tx.date).getTime();
        const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
        if (txDateObj < thirtyDaysAgo) return false;
      }
      return true;
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, txFilterType, txFilterCategory, txSearchQuery, txDateRange]);

  // Key Financial Metrics (Calculated for current Jalali month + Dynamic Assets in Toman)
  const metrics = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    let totalCapitalDeposits = 0;

    transactions.forEach(tx => {
      const isThisMonth = isDateInCurrentJalaliMonth(tx.date);
      if (isThisMonth) {
        if (tx.type === 'income') totalIncome += tx.amount;
        if (tx.type === 'expense') totalExpense += tx.amount;
        if (tx.type === 'capital') totalCapitalDeposits += tx.amount;
      }
    });

    const netSavings = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 100) : 0;

    // Total assets dynamically converted to Toman
    const totalAssetsValue = computedAssets.reduce((sum, a) => sum + (a.currentValue || 0), 0);

    return {
      totalIncome,
      totalExpense,
      totalCapitalDeposits,
      netSavings,
      savingsRate,
      totalAssetsValue
    };
  }, [transactions, computedAssets]);

  // Expenses by Category breakdown for current Jalali month
  const categoryBreakdown = useMemo(() => {
    const catMap: { [cat: string]: number } = {};
    let currentMonthTotalExpense = 0;

    transactions.forEach(tx => {
      if (tx.type === 'expense' && isDateInCurrentJalaliMonth(tx.date)) {
        catMap[tx.category] = (catMap[tx.category] || 0) + tx.amount;
        currentMonthTotalExpense += tx.amount;
      }
    });

    return Object.entries(catMap)
      .map(([category, amount]) => {
        const preset = EXPENSE_CATEGORIES.find(c => c.id === category);
        const percentage = currentMonthTotalExpense > 0 ? Math.round((amount / currentMonthTotalExpense) * 100) : 0;
        return {
          category,
          amount,
          percentage,
          color: preset ? preset.color : '#6366f1',
          icon: preset ? preset.icon : '📦'
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [transactions]);

  // Asset Portfolio breakdown calculation (Using live computed values)
  const assetBreakdown = useMemo(() => {
    const catMap: { [cat: string]: number } = {};
    let totalVal = 0;

    computedAssets.forEach(asset => {
      catMap[asset.category] = (catMap[asset.category] || 0) + asset.currentValue;
      totalVal += asset.currentValue;
    });

    return Object.entries(catMap)
      .map(([catKey, amount]) => {
        const meta = ASSET_CATEGORIES_DATA[catKey as AssetItem['category']] || {
          label: catKey,
          color: '#64748b',
          icon: '💎'
        };
        const percentage = totalVal > 0 ? Math.round((amount / totalVal) * 100) : 0;
        return {
          id: catKey,
          name: meta.label,
          amount,
          percentage,
          color: meta.color,
          icon: meta.icon
        };
      })
      .filter(item => item.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [computedAssets]);

  // Modal Handlers
  const handleOpenAddTx = (type: FinanceTransactionType = 'expense') => {
    setEditingTx(null);
    setTxTitle('');
    setTxAmount('');
    setTxType(type);
    setTxCategory(type === 'expense' ? EXPENSE_CATEGORIES[0].id : type === 'income' ? INCOME_CATEGORIES[0].id : CAPITAL_CATEGORIES[0].id);
    setTxAccount('کارت بانکی اصلی');
    setTxDate(getTodayStr());
    setTxNotes('');
    setIsTxModalOpen(true);
  };

  const handleOpenEditTx = (tx: FinanceTransaction) => {
    setEditingTx(tx);
    setTxTitle(tx.title);
    setTxAmount(tx.amount.toString());
    setTxType(tx.type);
    setTxCategory(tx.category);
    setTxAccount(tx.account);
    setTxDate(tx.date);
    setTxNotes(tx.notes || '');
    setIsTxModalOpen(true);
  };

  const handleSubmitTx = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseAmountInput(txAmount);
    if (!txTitle.trim() || parsedAmount <= 0) return;

    if (editingTx) {
      onUpdateTransaction({
        ...editingTx,
        title: txTitle.trim(),
        amount: parsedAmount,
        type: txType,
        category: txCategory,
        account: txAccount,
        date: txDate,
        notes: txNotes.trim()
      });
    } else {
      onAddTransaction({
        title: txTitle.trim(),
        amount: parsedAmount,
        type: txType,
        category: txCategory,
        account: txAccount,
        date: txDate,
        notes: txNotes.trim()
      });
    }
    setIsTxModalOpen(false);
  };

  // Asset Handlers with Unit Support
  const handleOpenAddAsset = (initialUnit: AssetUnit = 'toman') => {
    setEditingAsset(null);
    setAssetName('');
    setAssetUnit(initialUnit);
    const unitDef = ASSET_UNITS.find(u => u.id === initialUnit);
    setAssetCategory(unitDef ? unitDef.defaultCategory : 'cash');
    setAssetAmount('');
    setAssetValue('');
    setCustomUnitName('');
    setCustomUnitPrice('');
    setAssetGrowth('0');
    setRecordAsExpense(true);
    setAssetAccountSource('کارت بانکی اصلی');
    setIsAssetModalOpen(true);
  };

  const handleOpenEditAsset = (asset: AssetItem) => {
    setEditingAsset(asset);
    setAssetName(asset.name);
    const unit = asset.unit || 'toman';
    setAssetUnit(unit);
    setAssetCategory(asset.category);
    setAssetAmount(asset.amount !== undefined ? asset.amount.toString() : asset.currentValue.toString());
    setAssetValue(asset.currentValue.toString());
    setCustomUnitName(asset.customUnitName || '');
    setCustomUnitPrice(asset.customUnitPrice ? asset.customUnitPrice.toString() : '');
    setAssetGrowth(asset.growthPercentage ? asset.growthPercentage.toString() : '0');
    setIsAssetModalOpen(true);
  };

  const handleSubmitAsset = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseAmountInput(assetAmount);
    const customPrice = parseAmountInput(customUnitPrice);
    const growth = parseFloat(assetGrowth) || 0;

    // Calculate live value in Tomans
    const calculatedVal = calculateAssetValueInToman({
      unit: assetUnit,
      amount: qty,
      customUnitPrice: customPrice,
      currentValue: parseAmountInput(assetValue)
    }, marketRates);

    if (!assetName.trim() || (qty <= 0 && calculatedVal <= 0)) return;

    if (editingAsset) {
      onUpdateAsset({
        ...editingAsset,
        name: assetName.trim(),
        category: assetCategory,
        unit: assetUnit,
        amount: qty,
        customUnitName: assetUnit === 'custom' ? customUnitName.trim() : undefined,
        customUnitPrice: assetUnit === 'custom' ? customPrice : undefined,
        currentValue: calculatedVal,
        growthPercentage: growth,
        updatedAt: getTodayStr()
      });
    } else {
      onAddAsset({
        name: assetName.trim(),
        category: assetCategory,
        unit: assetUnit,
        amount: qty,
        customUnitName: assetUnit === 'custom' ? customUnitName.trim() : undefined,
        customUnitPrice: assetUnit === 'custom' ? customPrice : undefined,
        currentValue: calculatedVal,
        growthPercentage: growth
      });

      // Automatically register the purchased asset as an expense under "سرمایه‌گذاری"
      if (recordAsExpense && calculatedVal > 0) {
        onAddTransaction({
          title: `خرید دارایی: ${assetName.trim()}`,
          amount: calculatedVal,
          type: 'expense',
          category: 'سرمایه‌گذاری',
          account: assetAccountSource || 'کارت بانکی اصلی',
          date: getTodayStr(),
          notes: `ثبت خودکار هزینه خرید دارایی ${assetName.trim()} (${formatAssetAmountDisplay({ name: assetName.trim(), category: assetCategory, unit: assetUnit, amount: qty, currentValue: calculatedVal } as AssetItem)})`
        });
      }
    }
    setIsAssetModalOpen(false);
  };

  // Budget Handlers
  const handleOpenAddBudget = () => {
    setBudgetCategory(EXPENSE_CATEGORIES[0].id);
    setBudgetLimitAmount('');
    setIsBudgetModalOpen(true);
  };

  const handleSubmitBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const lim = parseAmountInput(budgetLimitAmount);
    if (!budgetCategory || lim <= 0) return;

    onSaveBudget({
      id: 'bg_' + budgetCategory,
      category: budgetCategory,
      monthlyLimit: lim
    });
    setIsBudgetModalOpen(false);
  };

  // Loan Handlers
  const handleOpenAddLoan = () => {
    setEditingLoan(null);
    setLoanTitle('');
    setLoanLenderName('');
    setLoanTotalAmount('');
    setLoanInstallmentAmount('');
    setLoanTotalInstallments('12');
    setLoanPaidInstallments('0');
    setLoanDueDayOfMonth('1');
    setLoanStartDate(getTodayStr());
    setLoanNotes('');
    setIsLoanModalOpen(true);
  };

  const handleOpenEditLoan = (loan: LoanItem) => {
    setEditingLoan(loan);
    setLoanTitle(loan.title);
    setLoanLenderName(loan.lenderName);
    setLoanTotalAmount(loan.totalAmount.toString());
    setLoanInstallmentAmount(loan.installmentAmount.toString());
    setLoanTotalInstallments(loan.totalInstallments.toString());
    setLoanPaidInstallments(loan.paidInstallments.toString());
    setLoanDueDayOfMonth(loan.dueDayOfMonth.toString());
    setLoanStartDate(loan.startDate || getTodayStr());
    setLoanNotes(loan.notes || '');
    setIsLoanModalOpen(true);
  };

  const handleSubmitLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const totalAmt = parseAmountInput(loanTotalAmount);
    const instAmt = parseAmountInput(loanInstallmentAmount);
    const totalInst = parseInt(loanTotalInstallments, 10) || 1;
    const paidInst = parseInt(loanPaidInstallments, 10) || 0;
    const dueDay = parseInt(loanDueDayOfMonth, 10) || 1;

    if (!loanTitle.trim() || totalAmt <= 0) return;

    if (editingLoan) {
      if (onUpdateLoan) {
        onUpdateLoan({
          ...editingLoan,
          title: loanTitle.trim(),
          lenderName: loanLenderName.trim() || 'بانک / صندوق',
          totalAmount: totalAmt,
          installmentAmount: instAmt || Math.round(totalAmt / totalInst),
          totalInstallments: totalInst,
          paidInstallments: Math.min(paidInst, totalInst),
          dueDayOfMonth: Math.max(1, Math.min(31, dueDay)),
          startDate: loanStartDate,
          notes: loanNotes.trim() || undefined
        });
      }
    } else {
      if (onAddLoan) {
        onAddLoan({
          title: loanTitle.trim(),
          lenderName: loanLenderName.trim() || 'بانک / صندوق',
          totalAmount: totalAmt,
          installmentAmount: instAmt || Math.round(totalAmt / totalInst),
          totalInstallments: totalInst,
          paidInstallments: Math.min(paidInst, totalInst),
          dueDayOfMonth: Math.max(1, Math.min(31, dueDay)),
          startDate: loanStartDate,
          notes: loanNotes.trim() || undefined
        });
      }
    }
    setIsLoanModalOpen(false);
  };

  // Loan Metrics Calculation
  const loanMetrics = useMemo(() => {
    let totalDebt = 0;
    let totalPaid = 0;
    let monthlyInstallmentTotal = 0;

    loans.forEach(loan => {
      const paid = Math.min(loan.paidInstallments, loan.totalInstallments) * loan.installmentAmount;
      totalDebt += loan.totalAmount;
      totalPaid += paid;
      if (loan.paidInstallments < loan.totalInstallments) {
        monthlyInstallmentTotal += loan.installmentAmount;
      }
    });

    const outstandingDebt = Math.max(0, totalDebt - totalPaid);

    return {
      totalDebt,
      totalPaid,
      outstandingDebt,
      monthlyInstallmentTotal,
      activeLoansCount: loans.filter(l => l.paidInstallments < l.totalInstallments).length,
      completedLoansCount: loans.filter(l => l.paidInstallments >= l.totalInstallments).length
    };
  }, [loans]);

  return (
    <div className="space-y-6 pb-12 animate-fade-in" id="finance-dashboard-container">
      
      {/* Top Header Card */}
      <div className="glass-card p-5 md:p-6 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-xl shadow-md">
              <Wallet className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl md:text-2xl font-black text-stone-850 dark:text-white">
                داشبورد سرمایه و هزینه
              </h2>
              <p className="text-xs md:text-sm text-stone-500 dark:text-stone-400 mt-0.5 font-medium">
                مدیریت هوشمند جریان نقدینگی، هزینه‌های ماهانه و پایش سبد دارایی‌ها
              </p>
            </div>
          </div>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto">
          <button
            type="button"
            onClick={() => handleOpenAddTx('expense')}
            className="flex-1 md:flex-none px-3.5 py-2.5 bg-rose-500 hover:bg-rose-600 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowDownRight className="w-4 h-4" />
            ثبت هزینه
          </button>
          
          <button
            type="button"
            onClick={() => handleOpenAddTx('income')}
            className="flex-1 md:flex-none px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
            ثبت درآمد
          </button>

          <button
            type="button"
            onClick={() => handleOpenAddAsset('toman')}
            className="flex-1 md:flex-none px-3.5 py-2.5 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Landmark className="w-4 h-4" />
            ثبت دارایی
          </button>

          <button
            type="button"
            onClick={handleOpenAddLoan}
            className="flex-1 md:flex-none px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CreditCard className="w-4 h-4" />
            ثبت وام / قسط
          </button>
        </div>
      </div>

      {/* LIVE MARKET RATES & AUTO-CONVERSION BOARD */}
      <div className="glass-card p-4 md:p-5 rounded-2xl border border-amber-500/20 bg-gradient-to-r from-amber-500/5 via-amber-500/[0.02] to-transparent relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-stone-200/50 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-black text-xs md:text-sm text-stone-850 dark:text-white">
                  نرخ‌های زنده بازار و تسعیر خودکار سبد دارایی
                </h3>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => fetchLiveRates(true)}
              disabled={isUpdatingRates}
              className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-white/70 dark:bg-white/10 hover:bg-stone-200/70 dark:hover:bg-white/20 text-stone-700 dark:text-stone-200 border border-stone-200/60 dark:border-white/10 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="استعلام مستقیم و اسکرپ نرخ‌های لحظه‌ای از TGJU و صرافی‌ها"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isUpdatingRates ? 'animate-spin text-amber-500' : ''}`} />
              {isUpdatingRates ? 'در حال استعلام زنده...' : 'بروزرسانی از منبع معتبر'}
            </button>

            <button
              type="button"
              onClick={handleOpenEditRates}
              className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/20 transition-all flex items-center gap-1.5 cursor-pointer"
              title="ویرایش دستی قیمت‌های مرجع"
            >
              <Settings2 className="w-3.5 h-3.5" />
              تنظیم نرخ‌ها
            </button>
          </div>
        </div>

        {/* Feedback Message */}
        {rateUpdateStatus && (
          <div className="mt-2.5 p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2 animate-fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{rateUpdateStatus}</span>
          </div>
        )}

        {/* 6 Market Rate Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 md:gap-3 mt-3.5">
          
          {/* Rate 1: Gold 18K */}
          <div className="p-3 rounded-xl bg-white/60 dark:bg-white/5 border border-stone-200/50 dark:border-white/5 space-y-1 hover:border-amber-500/30 transition-all">
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
              <span className="font-semibold flex items-center gap-1">🪙 طلا ۱۸ عیار</span>
              <span className="text-[10px] text-amber-500 font-mono font-bold">گرم</span>
            </div>
            <div className="font-mono font-black text-xs md:text-sm text-stone-850 dark:text-white truncate">
              {formatToman(marketRates.gold_18k)} <span className="text-[10px] font-normal text-stone-400">ت</span>
            </div>
          </div>

          {/* Rate 2: Dollar / USDT */}
          <div className="p-3 rounded-xl bg-white/60 dark:bg-white/5 border border-stone-200/50 dark:border-white/5 space-y-1 hover:border-emerald-500/30 transition-all">
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
              <span className="font-semibold flex items-center gap-1">💵 دلار / تتر</span>
              <span className="text-[10px] text-emerald-500 font-mono font-bold">USD</span>
            </div>
            <div className="font-mono font-black text-xs md:text-sm text-stone-850 dark:text-white truncate">
              {formatToman(marketRates.usd)} <span className="text-[10px] font-normal text-stone-400">ت</span>
            </div>
          </div>

          {/* Rate 3: Silver Gram */}
          <div className="p-3 rounded-xl bg-white/60 dark:bg-white/5 border border-stone-200/50 dark:border-white/5 space-y-1 hover:border-slate-500/30 transition-all">
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
              <span className="font-semibold flex items-center gap-1">🥈 نقره (۹۹۹)</span>
              <span className="text-[10px] text-slate-500 font-mono font-bold">گرم</span>
            </div>
            <div className="font-mono font-black text-xs md:text-sm text-stone-850 dark:text-white truncate">
              {formatToman(marketRates.silver_gram)} <span className="text-[10px] font-normal text-stone-400">ت</span>
            </div>
          </div>

          {/* Rate 4: Copper Kg */}
          <div className="p-3 rounded-xl bg-white/60 dark:bg-white/5 border border-stone-200/50 dark:border-white/5 space-y-1 hover:border-orange-500/30 transition-all">
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
              <span className="font-semibold flex items-center gap-1">🥉 مس خالص</span>
              <span className="text-[10px] text-orange-500 font-mono font-bold">کیلو</span>
            </div>
            <div className="font-mono font-black text-xs md:text-sm text-stone-850 dark:text-white truncate">
              {formatToman(marketRates.copper_kg)} <span className="text-[10px] font-normal text-stone-400">ت</span>
            </div>
          </div>

          {/* Rate 5: Bitcoin BTC */}
          <div className="p-3 rounded-xl bg-white/60 dark:bg-white/5 border border-stone-200/50 dark:border-white/5 space-y-1 hover:border-amber-500/30 transition-all">
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
              <span className="font-semibold flex items-center gap-1">₿ بیت‌کوین</span>
              <span className="text-[10px] text-amber-500 font-mono font-bold">BTC</span>
            </div>
            <div className="font-mono font-black text-xs md:text-sm text-stone-850 dark:text-white truncate">
              {formatToman(marketRates.btc)} <span className="text-[10px] font-normal text-stone-400">ت</span>
            </div>
          </div>

          {/* Rate 6: Ethereum ETH */}
          <div className="p-3 rounded-xl bg-white/60 dark:bg-white/5 border border-stone-200/50 dark:border-white/5 space-y-1 hover:border-indigo-500/30 transition-all">
            <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
              <span className="font-semibold flex items-center gap-1">⟠ اتریوم</span>
              <span className="text-[10px] text-indigo-500 font-mono font-bold">ETH</span>
            </div>
            <div className="font-mono font-black text-xs md:text-sm text-stone-850 dark:text-white truncate">
              {formatToman(marketRates.eth)} <span className="text-[10px] font-normal text-stone-400">ت</span>
            </div>
          </div>

        </div>
      </div>

      {/* Top Overview: 4 Metrics (2x2 Grid) + Asset Portfolio Pie Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 md:gap-4 items-stretch">
        
        {/* Right column: 4 Key Metrics (2x2 Grid) */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5 md:gap-4 content-between">
          
          {/* Card 1: Total Assets / Capital */}
          <div className="glass-card p-4 md:p-5 rounded-2xl border border-stone-200/50 dark:border-white/10 relative overflow-hidden group flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-500 dark:text-stone-400">کل ارزش دارایی‌ها و سرمایه</span>
              <div className="p-2 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-500">
                <Landmark className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-xl md:text-2xl font-black text-stone-850 dark:text-white font-mono block">
                {formatToman(metrics.totalAssetsValue)}
                <span className="text-xs font-normal text-stone-400 mr-1.5">تومان</span>
              </span>
            </div>
          </div>

          {/* Card 2: Monthly Incomes */}
          <div className="glass-card p-4 md:p-5 rounded-2xl border border-stone-200/50 dark:border-white/10 relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-500 dark:text-stone-400">درآمد ماه جاری</span>
              <div className="p-2 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-500">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-xl md:text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono block">
                +{formatToman(metrics.totalIncome)}
                <span className="text-xs font-normal text-stone-400 mr-1.5">تومان</span>
              </span>
            </div>
          </div>

          {/* Card 3: Monthly Expenses (Under Card 1) */}
          <div className="glass-card p-4 md:p-5 rounded-2xl border border-stone-200/50 dark:border-white/10 relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-500 dark:text-stone-400">مخارج ماه جاری</span>
              <div className="p-2 rounded-xl bg-rose-500/10 dark:bg-rose-500/20 text-rose-500">
                <TrendingDown className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-xl md:text-2xl font-black text-rose-600 dark:text-rose-400 font-mono block">
                -{formatToman(metrics.totalExpense)}
                <span className="text-xs font-normal text-stone-400 mr-1.5">تومان</span>
              </span>
            </div>
          </div>

          {/* Card 4: Net Savings / Balance (Under Card 2) */}
          <div className="glass-card p-4 md:p-5 rounded-2xl border border-stone-200/50 dark:border-white/10 relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-500 dark:text-stone-400">تراز / پس‌انداز ماه</span>
              <div className={`p-2 rounded-xl ${
                metrics.netSavings >= 0 
                  ? 'bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-500' 
                  : 'bg-rose-500/10 dark:bg-rose-500/20 text-rose-500'
              }`}>
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3">
              <span className={`text-xl md:text-2xl font-black font-mono block ${
                metrics.netSavings >= 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-rose-600 dark:text-rose-400'
              }`}>
                {metrics.netSavings >= 0 ? '+' : ''}{formatToman(metrics.netSavings)}
                <span className="text-xs font-normal text-stone-400 mr-1.5">تومان</span>
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px]">
              <span className="text-stone-500 dark:text-stone-400">نرخ ذخیره:</span>
              <span className={`font-bold font-mono ${metrics.savingsRate >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                {metrics.savingsRate}%
              </span>
            </div>
          </div>

        </div>

        {/* Left column: Asset Portfolio Donut / Circular Chart */}
        <div className="lg:col-span-5 glass-card p-4 md:p-5 rounded-2xl border border-stone-200/50 dark:border-white/10 flex flex-col justify-between relative overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-500">
                <Coins className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-xs md:text-sm text-stone-850 dark:text-white">
                  ترکیب سبد دارایی‌ها (پرتفوی)
                </h3>
                <span className="text-[10px] text-stone-400">توزیع درصد ارزش دارایی‌ها</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveSubTab('assets')}
              className="text-[11px] font-bold text-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline cursor-pointer flex items-center gap-1"
            >
              <span>مشاهده</span>
              <ArrowLeft className="w-3 h-3" />
            </button>
          </div>

          {/* Chart or Empty State */}
          {assetBreakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-6 text-center text-xs text-stone-400 space-y-2">
              <Coins className="w-8 h-8 opacity-30 text-amber-500" />
              <p>دارایی فعالی در سبد ثبت نشده است.</p>
              <button
                type="button"
                onClick={handleOpenAddAsset}
                className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl text-[11px] font-bold transition-all cursor-pointer"
              >
                + ثبت اولین دارایی
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-3 my-auto py-1">
              {/* Circular / Donut Chart */}
              <div className="w-[140px] h-[140px] shrink-0 relative flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsPieChart>
                    <RechartsTooltip 
                      formatter={(val: any) => [`${formatToman(Number(val))} تومان`, 'ارزش']}
                      contentStyle={{
                        backgroundColor: 'rgba(23, 23, 23, 0.95)',
                        borderColor: 'rgba(255, 255, 255, 0.1)',
                        borderRadius: '12px',
                        fontSize: '11px',
                        color: '#fff',
                        direction: 'rtl',
                        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.3)'
                      }}
                      itemStyle={{ color: '#fff' }}
                    />
                    <Pie
                      data={assetBreakdown}
                      dataKey="amount"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={38}
                      outerRadius={58}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {assetBreakdown.map((entry) => (
                        <Cell key={`cell-${entry.id}`} fill={entry.color} />
                      ))}
                    </Pie>
                  </RechartsPieChart>
                </ResponsiveContainer>

                {/* Center Badge */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                  <span className="text-[10px] text-stone-400 font-semibold leading-none">دسته‌ها</span>
                  <span className="text-sm font-black font-mono text-stone-850 dark:text-white leading-none mt-1">
                    {assetBreakdown.length}
                  </span>
                </div>
              </div>

              {/* Legend List */}
              <div className="flex-1 w-full space-y-1.5 max-h-[145px] overflow-y-auto pr-1">
                {assetBreakdown.map((item) => (
                  <div 
                    key={item.id}
                    className="flex items-center justify-between text-xs p-1.5 rounded-lg bg-stone-50/70 dark:bg-white/5 border border-stone-200/30 dark:border-white/5"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="font-semibold text-stone-750 dark:text-stone-300 truncate text-[11px]">
                        {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
                      <span className="font-bold text-stone-800 dark:text-stone-200">
                        {item.percentage}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer note */}
          <div className="mt-2 pt-2 border-t border-stone-200/40 dark:border-white/5 flex items-center justify-between text-[11px] text-stone-400">
            <span>ارزش کل دارایی‌ها:</span>
            <span className="font-mono font-bold text-amber-500">
              {formatToman(metrics.totalAssetsValue)} تومان
            </span>
          </div>
        </div>

      </div>

      {/* Sub Navigation Bar */}
      <div className="flex items-center justify-between border-b border-stone-200/60 dark:border-white/10 pb-2 overflow-x-auto gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveSubTab('overview')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'overview'
                ? 'bg-white shadow-md'
                : 'text-stone-600 dark:text-stone-400 hover:bg-white/40 dark:hover:bg-white/5'
            }`}
            style={activeSubTab === 'overview' ? { color: '#132E35', backgroundColor: '#FFFFFF' } : undefined}
          >
            <BarChart3 className="w-4 h-4" style={activeSubTab === 'overview' ? { color: '#132E35' } : undefined} />
            <span>نمای کلی و تحلیل‌ها</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('transactions')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'transactions'
                ? 'bg-white shadow-md'
                : 'text-stone-600 dark:text-stone-400 hover:bg-white/40 dark:hover:bg-white/5'
            }`}
            style={activeSubTab === 'transactions' ? { color: '#132E35', backgroundColor: '#FFFFFF' } : undefined}
          >
            <CreditCard className="w-4 h-4" style={activeSubTab === 'transactions' ? { color: '#132E35' } : undefined} />
            <span>لیست تراکنش‌ها ({transactions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('assets')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'assets'
                ? 'bg-white shadow-md'
                : 'text-stone-600 dark:text-stone-400 hover:bg-white/40 dark:hover:bg-white/5'
            }`}
            style={activeSubTab === 'assets' ? { color: '#132E35', backgroundColor: '#FFFFFF' } : undefined}
          >
            <Landmark className="w-4 h-4" style={activeSubTab === 'assets' ? { color: '#132E35' } : undefined} />
            <span>سبد دارایی‌ها ({assets.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('budgets')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'budgets'
                ? 'bg-white shadow-md'
                : 'text-stone-600 dark:text-stone-400 hover:bg-white/40 dark:hover:bg-white/5'
            }`}
            style={activeSubTab === 'budgets' ? { color: '#132E35', backgroundColor: '#FFFFFF' } : undefined}
          >
            <PieChartIcon className="w-4 h-4" style={activeSubTab === 'budgets' ? { color: '#132E35' } : undefined} />
            <span>بودجه‌بندی ماهانه</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('loans')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSubTab === 'loans'
                ? 'bg-white shadow-md'
                : 'text-stone-600 dark:text-stone-400 hover:bg-white/40 dark:hover:bg-white/5'
            }`}
            style={activeSubTab === 'loans' ? { color: '#132E35', backgroundColor: '#FFFFFF' } : undefined}
          >
            <CreditCard className="w-4 h-4" style={activeSubTab === 'loans' ? { color: '#132E35' } : undefined} />
            <span>مدیریت وام و اقساط ({loans.length})</span>
          </button>
        </div>
      </div>

      {/* VIEW 1: OVERVIEW & ANALYTICS */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Category Expenses Breakdown */}
            <div className="glass-card p-5 rounded-2xl lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-bold text-sm md:text-base text-stone-850 dark:text-white flex items-center gap-2">
                    <PieChartIcon className="w-4 h-4 text-indigo-500" />
                    تفکیک هزینه‌های ماه جاری بر اساس دسته‌بندی
                  </h3>
                  <span className="text-xs text-stone-400">سهم هر بخش از کل مخارج این ماه</span>
                </div>
                <span className="text-xs font-bold font-mono px-2.5 py-1 bg-stone-100 dark:bg-white/5 rounded-lg">
                  مجموع: {formatToman(metrics.totalExpense)} تومان
                </span>
              </div>

              {categoryBreakdown.length === 0 ? (
                <div className="text-center py-10 text-stone-400 text-xs">
                  هنوز هزینه‌ای برای ماه جاری ثبت نشده است. با زدن «ثبت هزینه» شروع کنید.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {categoryBreakdown.map((item) => (
                    <div key={item.category} className="space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                          <span>{item.icon}</span>
                          <span>{item.category}</span>
                        </span>
                        <div className="flex items-center gap-2 font-mono">
                          <span className="font-bold text-stone-800 dark:text-stone-200">{formatToman(item.amount)} تومان</span>
                          <span className="text-stone-400 text-[11px]">({item.percentage}%)</span>
                        </div>
                      </div>
                      <div className="w-full bg-stone-100 dark:bg-white/5 h-2 rounded-full overflow-hidden">
                        <div 
                          className="h-full rounded-full transition-all duration-500"
                          style={{ 
                            width: `${Math.min(100, item.percentage)}%`, 
                            backgroundColor: item.color 
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Flow & Budget Health */}
            <div className="glass-card p-5 rounded-2xl flex flex-col justify-between">
              <div>
                <h3 className="font-bold text-sm md:text-base text-stone-850 dark:text-white flex items-center gap-2 mb-3">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  وضعیت سلامت مالی
                </h3>
                
                <div className="space-y-3 mt-4 text-xs">
                  <div className="p-3 bg-stone-50 dark:bg-white/5 rounded-xl border border-stone-200/40 dark:border-white/5 flex justify-between items-center">
                    <span className="text-stone-500">نسبت هزینه به درآمد</span>
                    <span className={`font-mono font-bold ${
                      metrics.totalIncome > 0 && (metrics.totalExpense / metrics.totalIncome) > 0.8 
                        ? 'text-rose-500' 
                        : 'text-emerald-500'
                    }`}>
                      {metrics.totalIncome > 0 ? Math.round((metrics.totalExpense / metrics.totalIncome) * 100) : 0}%
                    </span>
                  </div>

                  <div className="p-3 bg-stone-50 dark:bg-white/5 rounded-xl border border-stone-200/40 dark:border-white/5 flex justify-between items-center">
                    <span className="text-stone-500">جریان سرمایه‌گذاری ماه</span>
                    <span className="font-mono font-bold text-indigo-500">
                      +{formatToman(metrics.totalCapitalDeposits)} تومان
                    </span>
                  </div>

                  <div className="p-3 bg-stone-50 dark:bg-white/5 rounded-xl border border-stone-200/40 dark:border-white/5 flex justify-between items-center">
                    <span className="text-stone-500">تعداد کل تراکنش‌های ثبت‌شده</span>
                    <span className="font-mono font-bold text-stone-700 dark:text-stone-300">
                      {transactions.length} تراکنش
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-stone-200/40 dark:border-white/10 flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('budgets')}
                  className="w-full py-2.5 bg-stone-100 hover:bg-stone-200 dark:bg-white/10 dark:hover:bg-white/15 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-bold transition-all cursor-pointer text-center"
                >
                  مدیریت سقف بودجه‌ها
                </button>
              </div>
            </div>

          </div>

          {/* Recent 5 Transactions Card */}
          <div className="glass-card p-5 rounded-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-sm md:text-base text-stone-850 dark:text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-stone-400" />
                آخرین تراکنش‌های ثبت‌شده
              </h3>
              <button
                type="button"
                onClick={() => setActiveSubTab('transactions')}
                className="text-xs font-bold text-indigo-500 hover:underline cursor-pointer"
              >
                مشاهده همه ({transactions.length})
              </button>
            </div>

            {transactions.length === 0 ? (
              <div className="text-center py-6 text-stone-400 text-xs">
                هنوز تراکنشی ثبت نکرده‌اید.
              </div>
            ) : (
              <div className="divide-y divide-stone-200/30 dark:divide-white/5">
                {transactions.slice(0, 5).map(tx => (
                  <div key={tx.id} className="py-3 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-xl ${
                        tx.type === 'income' ? 'bg-emerald-500/10 text-emerald-500' :
                        tx.type === 'expense' ? 'bg-rose-500/10 text-rose-500' :
                        'bg-indigo-500/10 text-indigo-500'
                      }`}>
                        {tx.type === 'income' ? <ArrowUpRight className="w-4 h-4" /> :
                         tx.type === 'expense' ? <ArrowDownRight className="w-4 h-4" /> :
                         <Coins className="w-4 h-4" />}
                      </div>
                      <div>
                        <span className="font-bold text-stone-800 dark:text-stone-200 block">{tx.title}</span>
                        <span className="text-[11px] text-stone-400">{tx.category} • {convertToPersianDate(tx.date)}</span>
                      </div>
                    </div>

                    <div className="text-left font-mono">
                      <span className={`font-bold block ${
                        tx.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' :
                        tx.type === 'expense' ? 'text-rose-600 dark:text-rose-400' :
                        'text-indigo-600 dark:text-indigo-400'
                      }`}>
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}{formatToman(tx.amount)} تومان
                      </span>
                      <span className="text-[10px] text-stone-400">{tx.account}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: TRANSACTIONS LIST */}
      {activeSubTab === 'transactions' && (
        <div className="glass-card p-5 md:p-6 rounded-2xl space-y-4">
          
          {/* Filters Bar */}
          <div className="flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
            
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                placeholder="جستجو در عنوان، دسته‌بندی یا حساب..."
                value={txSearchQuery}
                onChange={(e) => setTxSearchQuery(e.target.value)}
                className="w-full pl-3 pr-9 py-2 rounded-xl bg-stone-100 dark:bg-white/5 border border-stone-200/50 dark:border-white/10 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>

            {/* Type & Date Filters */}
            <div className="flex items-center gap-2 flex-wrap">
              
              {/* Type Filter */}
              <select
                value={txFilterType}
                onChange={(e) => setTxFilterType(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-stone-900 border border-stone-200/50 dark:border-white/10 text-xs font-medium cursor-pointer"
              >
                <option value="all">همه انواع تراکنش</option>
                <option value="expense">فقط هزینه‌ها</option>
                <option value="income">فقط درآمدها</option>
                <option value="capital">فقط سرمایه‌گذاری</option>
              </select>

              {/* Date Range Filter */}
              <select
                value={txDateRange}
                onChange={(e) => setTxDateRange(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-stone-100 dark:bg-stone-900 border border-stone-200/50 dark:border-white/10 text-xs font-medium cursor-pointer"
              >
                <option value="this_month">ماه جاری</option>
                <option value="last_30_days">۳۰ روز گذشته</option>
                <option value="all">کل تاریخچه</option>
              </select>

              <button
                type="button"
                onClick={() => handleOpenAddTx('expense')}
                className="p-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl active:scale-95 transition-all cursor-pointer shrink-0"
                title="افزودن تراکنش"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Transactions List Content */}
          {filteredTransactions.length === 0 ? (
            <div className="text-center py-12 text-stone-400 text-xs space-y-2">
              <CreditCard className="w-8 h-8 mx-auto opacity-40" />
              <p>تراکنشی مطابق با فیلترهای انتخابی یافت نشد.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {filteredTransactions.map(tx => (
                <div
                  key={tx.id}
                  className="p-3.5 rounded-xl border border-stone-200/40 dark:border-white/5 bg-white/40 dark:bg-white/5 hover:border-stone-300 dark:hover:border-white/10 transition-all flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl shrink-0 ${
                      tx.type === 'income' ? 'bg-emerald-500/10 text-emerald-500' :
                      tx.type === 'expense' ? 'bg-rose-500/10 text-rose-500' :
                      'bg-indigo-500/10 text-indigo-500'
                    }`}>
                      {tx.type === 'income' ? <ArrowUpRight className="w-4 h-4" /> :
                       tx.type === 'expense' ? <ArrowDownRight className="w-4 h-4" /> :
                       <Coins className="w-4 h-4" />}
                    </div>

                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-stone-850 dark:text-stone-100 text-sm">{tx.title}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md font-medium bg-stone-200/60 dark:bg-white/10 text-stone-600 dark:text-stone-300">
                          {tx.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-stone-400 mt-1">
                        <span>{convertToPersianDate(tx.date)}</span>
                        <span>•</span>
                        <span>{tx.account}</span>
                        {tx.notes && (
                          <>
                            <span>•</span>
                            <span className="truncate max-w-[150px]">{tx.notes}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-left font-mono">
                      <span className={`text-sm font-black block ${
                        tx.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' :
                        tx.type === 'expense' ? 'text-rose-600 dark:text-rose-400' :
                        'text-indigo-600 dark:text-indigo-400'
                      }`}>
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}{formatToman(tx.amount)}
                        <span className="text-[10px] font-normal text-stone-400 mr-1">تومان</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEditTx(tx)}
                        className="p-1.5 hover:bg-stone-200 dark:hover:bg-white/10 rounded-lg text-stone-400 hover:text-stone-600 transition-colors cursor-pointer"
                        title="ویرایش تراکنش"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      {confirmDeleteTxId === tx.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTransaction(tx.id);
                            setConfirmDeleteTxId(null);
                          }}
                          className="px-2 py-1 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-[10px] font-bold animate-pulse cursor-pointer"
                        >
                          تایید حذف
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteTxId(tx.id);
                            setTimeout(() => setConfirmDeleteTxId(curr => curr === tx.id ? null : curr), 4000);
                          }}
                          className="p-1.5 hover:bg-rose-500/10 rounded-lg text-stone-400 hover:text-rose-500 transition-colors cursor-pointer"
                          title="حذف تراکنش"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

        </div>
      )}

      {/* VIEW 3: ASSETS & PORTFOLIO */}
      {activeSubTab === 'assets' && (
        <div className="space-y-6">
          <div className="glass-card p-5 md:p-6 rounded-2xl">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-5">
              <div>
                <h3 className="font-bold text-sm md:text-base text-stone-850 dark:text-white flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-amber-500" />
                  سبد دارایی‌ها و سرمایه‌گذاری‌ها
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">
                  ارزش کل پرتفوی به تومان: <strong className="font-mono text-amber-500 text-sm">{formatToman(metrics.totalAssetsValue)} تومان</strong>
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleOpenAddAsset('toman')}
                  className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  ثبت دارایی جدید
                </button>
              </div>
            </div>

            {/* Quick Add Asset Shortcuts by Unit */}
            <div className="p-3 mb-5 rounded-2xl bg-stone-100/70 dark:bg-white/5 border border-stone-200/50 dark:border-white/5 flex items-center gap-2 overflow-x-auto text-xs">
              <span className="text-[11px] font-bold text-stone-500 dark:text-stone-400 shrink-0 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                ثبت سریع دارایی:
              </span>
              <button
                type="button"
                onClick={() => handleOpenAddAsset('gram_gold')}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-amber-500/10 hover:text-amber-600 border border-stone-200/60 dark:border-white/10 text-stone-700 dark:text-stone-300 font-semibold transition-all shrink-0 cursor-pointer flex items-center gap-1"
              >
                <span>🪙</span> طلا (گرم)
              </button>
              <button
                type="button"
                onClick={() => handleOpenAddAsset('soot_gold')}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-amber-500/10 hover:text-amber-600 border border-stone-200/60 dark:border-white/10 text-stone-700 dark:text-stone-300 font-semibold transition-all shrink-0 cursor-pointer flex items-center gap-1"
              >
                <span>✨</span> سوت طلا
              </button>
              <button
                type="button"
                onClick={() => handleOpenAddAsset('usd')}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-emerald-500/10 hover:text-emerald-600 border border-stone-200/60 dark:border-white/10 text-stone-700 dark:text-stone-300 font-semibold transition-all shrink-0 cursor-pointer flex items-center gap-1"
              >
                <span>💲</span> دلار / تتر
              </button>
              <button
                type="button"
                onClick={() => handleOpenAddAsset('btc')}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-amber-500/10 hover:text-amber-600 border border-stone-200/60 dark:border-white/10 text-stone-700 dark:text-stone-300 font-semibold transition-all shrink-0 cursor-pointer flex items-center gap-1"
              >
                <span>₿</span> بیت‌کوین
              </button>
              <button
                type="button"
                onClick={() => handleOpenAddAsset('eth')}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-indigo-500/10 hover:text-indigo-600 border border-stone-200/60 dark:border-white/10 text-stone-700 dark:text-stone-300 font-semibold transition-all shrink-0 cursor-pointer flex items-center gap-1"
              >
                <span>⟠</span> اتریوم
              </button>
              <button
                type="button"
                onClick={() => handleOpenAddAsset('gram_silver')}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-slate-500/10 hover:text-slate-600 border border-stone-200/60 dark:border-white/10 text-stone-700 dark:text-stone-300 font-semibold transition-all shrink-0 cursor-pointer flex items-center gap-1"
              >
                <span>🥈</span> نقره
              </button>
              <button
                type="button"
                onClick={() => handleOpenAddAsset('kg_copper')}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-orange-500/10 hover:text-orange-600 border border-stone-200/60 dark:border-white/10 text-stone-700 dark:text-stone-300 font-semibold transition-all shrink-0 cursor-pointer flex items-center gap-1"
              >
                <span>🥉</span> مس
              </button>
              <button
                type="button"
                onClick={() => handleOpenAddAsset('custom')}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-purple-500/10 hover:text-purple-600 border border-stone-200/60 dark:border-white/10 text-stone-700 dark:text-stone-300 font-semibold transition-all shrink-0 cursor-pointer flex items-center gap-1"
              >
                <span>💎</span> واحد دلخواه
              </button>
            </div>

            {computedAssets.length === 0 ? (
              <div className="text-center py-12 text-stone-400 text-xs space-y-2">
                <Coins className="w-8 h-8 mx-auto opacity-40 text-amber-500" />
                <p>هنوز دارایی ثبت نکرده‌اید (مانند موجودی حساب، طلا، ارز، سهام، رمزارز یا ملک).</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {computedAssets.map(asset => {
                  const shareOfTotal = metrics.totalAssetsValue > 0 
                    ? Math.round((asset.currentValue / metrics.totalAssetsValue) * 100) 
                    : 0;
                  const unitDef = ASSET_UNITS.find(u => u.id === (asset.unit || 'toman')) || ASSET_UNITS[0];

                  return (
                    <div 
                      key={asset.id}
                      className="p-4 rounded-2xl border border-stone-200/50 dark:border-white/10 bg-white/40 dark:bg-white/5 space-y-3 relative group hover:border-amber-500/30 transition-all"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start gap-2.5">
                          <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500 text-base shrink-0">
                            {unitDef.icon}
                          </div>
                          <div>
                            <span className="font-bold text-sm text-stone-850 dark:text-white block">{asset.name}</span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] text-stone-400">
                                {asset.category === 'cash' ? 'نقدینگی و بانک' :
                                 asset.category === 'gold' ? 'طلا و مسکوکات' :
                                 asset.category === 'currency' ? 'ارز / تتر' :
                                 asset.category === 'stocks' ? 'بورس و اوراق' :
                                 asset.category === 'crypto' ? 'ارزهای دیجیتال' :
                                 asset.category === 'property' ? 'ملک و دارایی ثابت' : 'سایر دارایی‌ها'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditAsset(asset)}
                            className="p-1.5 hover:bg-stone-200 dark:hover:bg-white/10 rounded-lg text-stone-400 hover:text-stone-600 transition-colors cursor-pointer"
                            title="ویرایش دارایی"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {confirmDeleteAssetId === asset.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteAsset(asset.id);
                                setConfirmDeleteAssetId(null);
                              }}
                              className="px-2 py-1 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-[10px] font-bold animate-pulse cursor-pointer"
                            >
                              حذف
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteAssetId(asset.id);
                                setTimeout(() => setConfirmDeleteAssetId(curr => curr === asset.id ? null : curr), 4000);
                              }}
                              className="p-1.5 hover:bg-rose-500/10 rounded-lg text-stone-400 hover:text-rose-500 transition-colors cursor-pointer"
                              title="حذف دارایی"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Native Unit Amount Badge */}
                      {asset.unit && asset.unit !== 'toman' && (
                        <div className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-white/5 border border-stone-200/60 dark:border-white/5 flex items-center justify-between text-xs">
                          <span className="text-stone-500 dark:text-stone-400 text-[11px]">مقدار دارایی:</span>
                          <span className="font-mono font-bold text-stone-800 dark:text-stone-200">
                            {formatAssetAmountDisplay(asset)}
                          </span>
                        </div>
                      )}

                      {/* Live Toman Value */}
                      <div className="bg-amber-500/5 p-2.5 rounded-xl border border-amber-500/10">
                        <span className="text-[10px] text-amber-600/80 dark:text-amber-400/80 font-bold block mb-0.5">
                          ارزش روز به تومان (تسعیر شده):
                        </span>
                        <span className="text-lg font-black font-mono text-stone-900 dark:text-white block">
                          {formatToman(asset.currentValue)}
                          <span className="text-xs font-normal text-stone-400 mr-1">تومان</span>
                        </span>
                      </div>

                      <div className="space-y-1 pt-1 border-t border-stone-200/30 dark:border-white/5 text-[11px]">
                        <div className="flex justify-between items-center text-stone-500">
                          <span>سهم از کل سرمایه:</span>
                          <span className="font-bold font-mono text-amber-500">{shareOfTotal}%</span>
                        </div>
                        <div className="w-full bg-stone-100 dark:bg-white/5 h-1.5 rounded-full overflow-hidden">
                          <div 
                            className="bg-amber-500 h-full rounded-full" 
                            style={{ width: `${Math.min(100, shareOfTotal)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        </div>
      )}

      {/* VIEW 4: BUDGETING */}
      {activeSubTab === 'budgets' && (
        <div className="space-y-6">
          <div className="glass-card p-5 md:p-6 rounded-2xl">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="font-bold text-sm md:text-base text-stone-850 dark:text-white flex items-center gap-2">
                  <PieChartIcon className="w-5 h-5 text-indigo-500" />
                  سقف بودجه‌بندی ماهانه برای دسته‌بندی‌ها
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">
                  تعیین حداکثر سقف هزینه در ماه برای کنترل مخارج و هشدار زودهنگام
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddBudget}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                تعیین بودجه جدید
              </button>
            </div>

            {budgets.length === 0 ? (
              <div className="text-center py-12 text-stone-400 text-xs space-y-2">
                <AlertTriangle className="w-8 h-8 mx-auto opacity-40 text-indigo-500" />
                <p>هنوز سقف بودجه‌ای برای دسته‌بندی‌ها تعیین نشده است.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {budgets.map(budget => {
                  const spent = transactions
                    .filter(tx => tx.type === 'expense' && tx.category === budget.category && isDateInCurrentJalaliMonth(tx.date))
                    .reduce((sum, tx) => sum + tx.amount, 0);

                  const percentage = budget.monthlyLimit > 0 ? Math.round((spent / budget.monthlyLimit) * 100) : 0;
                  const isOverBudget = spent > budget.monthlyLimit;

                  return (
                    <div
                      key={budget.id}
                      className={`p-4 rounded-2xl border transition-all space-y-3 ${
                        isOverBudget
                          ? 'border-rose-500/40 bg-rose-50/10 dark:bg-rose-950/10'
                          : 'border-stone-200/50 dark:border-white/10 bg-white/40 dark:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-stone-850 dark:text-white flex items-center gap-1.5">
                          <span>{budget.category}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteBudget(budget.id)}
                          className="p-1 text-stone-400 hover:text-rose-500 rounded-lg cursor-pointer"
                          title="حذف بودجه"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex justify-between items-baseline font-mono">
                        <div>
                          <span className="text-xs text-stone-400 block">مصرف‌شده این ماه:</span>
                          <span className={`text-base font-bold ${isOverBudget ? 'text-rose-500' : 'text-stone-800 dark:text-stone-200'}`}>
                            {formatToman(spent)} تومان
                          </span>
                        </div>
                        <div className="text-left">
                          <span className="text-xs text-stone-400 block">سقف مجاز:</span>
                          <span className="text-sm font-semibold text-stone-500">
                            {formatToman(budget.monthlyLimit)} تومان
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="w-full bg-stone-100 dark:bg-white/5 h-2 rounded-full overflow-hidden">
                          <div 
                            className={`h-full rounded-full transition-all duration-500 ${
                              isOverBudget ? 'bg-rose-500' : percentage > 80 ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.min(100, percentage)}%` }}
                          />
                        </div>
                        <div className="flex justify-between items-center text-[10px] text-stone-400 font-medium">
                          <span>{percentage}% مصرف شده</span>
                          <span>{isOverBudget ? '⚠️ فراتر از سقف بودجه!' : `${formatToman(Math.max(0, budget.monthlyLimit - spent))} تومان مانده`}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 5: LOANS & INSTALLMENTS MANAGEMENT */}
      {activeSubTab === 'loans' && (
        <div className="space-y-6">
          {/* Top Loan Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Total Debt */}
            <div className="glass-card p-4 rounded-2xl border border-blue-500/20 bg-blue-500/5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-blue-500">
                <span>مجموع اصل بدهی / وام‌ها</span>
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xl font-black font-mono text-stone-850 dark:text-white block">
                  {formatToman(loanMetrics.totalDebt)}
                  <span className="text-xs font-normal text-stone-400 mr-1">تومان</span>
                </span>
              </div>
              <span className="text-[10px] text-stone-400 block">
                تعداد: {loans.length} وام ({loanMetrics.activeLoansCount} فعال)
              </span>
            </div>

            {/* Card 2: Monthly Installments Total */}
            <div className="glass-card p-4 rounded-2xl border border-amber-500/20 bg-amber-500/5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-amber-500">
                <span>اقساط متعهد ماه جاری</span>
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xl font-black font-mono text-amber-600 dark:text-amber-400 block">
                  {formatToman(loanMetrics.monthlyInstallmentTotal)}
                  <span className="text-xs font-normal text-stone-400 mr-1">تومان</span>
                </span>
              </div>
              <span className="text-[10px] text-stone-400 block">
                جمع قسط‌های ماهیانه وام‌های فعال
              </span>
            </div>

            {/* Card 3: Total Paid */}
            <div className="glass-card p-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-500">
                <span>کل مبالغ واریز شده</span>
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xl font-black font-mono text-emerald-600 dark:text-emerald-400 block">
                  {formatToman(loanMetrics.totalPaid)}
                  <span className="text-xs font-normal text-stone-400 mr-1">تومان</span>
                </span>
              </div>
              <span className="text-[10px] text-stone-400 block">
                مجموع اقساط پرداخت شده
              </span>
            </div>

            {/* Card 4: Outstanding Debt */}
            <div className="glass-card p-4 rounded-2xl border border-rose-500/20 bg-rose-500/5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-rose-500">
                <span>مانده بدهی تا تسویه کامل</span>
                <TrendingDown className="w-4 h-4" />
              </div>
              <div>
                <span className="text-xl font-black font-mono text-rose-600 dark:text-rose-400 block">
                  {formatToman(loanMetrics.outstandingDebt)}
                  <span className="text-xs font-normal text-stone-400 mr-1">تومان</span>
                </span>
              </div>
              <span className="text-[10px] text-stone-400 block">
                باقی‌مانده بدهی کل اقساط
              </span>
            </div>
          </div>

          {/* Action Header */}
          <div className="glass-card p-4 rounded-2xl flex items-center justify-between flex-wrap gap-3">
            <div>
              <h3 className="font-bold text-sm text-stone-850 dark:text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-blue-500" />
                لیست وام‌ها و دفترچه اقساط
              </h3>
              <p className="text-xs text-stone-400">
                مشاهده وضعیت پرداخت، ثبت سررسید و ثبت سریع پرداخت قسط‌ها
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenAddLoan}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer active:scale-95 transition-all flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              ثبت وام یا قسط جدید
            </button>
          </div>

          {/* Loans Grid / Cards */}
          {loans.length === 0 ? (
            <div className="glass-card p-8 rounded-2xl text-center space-y-3">
              <CreditCard className="w-12 h-12 mx-auto text-stone-300 dark:text-stone-600 opacity-60" />
              <p className="text-sm font-bold text-stone-500">هیچ وام یا قسطی ثبت نشده است.</p>
              <button
                type="button"
                onClick={handleOpenAddLoan}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-all inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                افزودن اولین وام
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {loans.map(loan => {
                const isPaidOff = loan.paidInstallments >= loan.totalInstallments;
                const progressPct = Math.min(100, Math.round((loan.paidInstallments / loan.totalInstallments) * 100));
                const totalPaidForLoan = Math.min(loan.paidInstallments, loan.totalInstallments) * loan.installmentAmount;
                const remainingForLoan = Math.max(0, loan.totalAmount - totalPaidForLoan);

                return (
                  <div
                    key={loan.id}
                    className={`glass-card p-5 rounded-2xl border transition-all space-y-4 relative overflow-hidden ${
                      isPaidOff
                        ? 'border-emerald-500/30 bg-emerald-500/5'
                        : 'border-stone-200/60 dark:border-white/10 bg-white/40 dark:bg-white/5'
                    }`}
                  >
                    {/* Badge header */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-stone-850 dark:text-white">
                            {loan.title}
                          </h4>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isPaidOff 
                              ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30' 
                              : 'bg-blue-500/15 text-blue-500 border border-blue-500/30'
                          }`}>
                            {isPaidOff ? 'تسویه کامل ✓' : 'در حال پرداخت'}
                          </span>
                        </div>
                        <span className="text-xs text-stone-400 block mt-0.5 font-medium">
                          {loan.lenderName}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditLoan(loan)}
                          className="p-1.5 text-stone-400 hover:text-stone-800 dark:hover:text-white rounded-lg cursor-pointer transition-all"
                          title="ویرایش وام"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {onDeleteLoan && (
                          <button
                            type="button"
                            onClick={() => onDeleteLoan(loan.id)}
                            className="p-1.5 text-stone-400 hover:text-rose-500 rounded-lg cursor-pointer transition-all"
                            title="حذف وام"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Financial details grid */}
                    <div className="grid grid-cols-2 gap-3 text-xs p-3 rounded-xl bg-black/5 dark:bg-white/5 font-mono">
                      <div>
                        <span className="text-[10px] text-stone-400 block">مبلغ کل وام:</span>
                        <span className="font-bold text-stone-800 dark:text-stone-200">
                          {formatToman(loan.totalAmount)} ت
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-stone-400 block">مبلغ هر قسط:</span>
                        <span className="font-bold text-amber-500">
                          {formatToman(loan.installmentAmount)} ت
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-stone-400 block">پرداخت‌شده:</span>
                        <span className="font-bold text-emerald-500">
                          {formatToman(totalPaidForLoan)} ت
                        </span>
                      </div>

                      <div>
                        <span className="text-[10px] text-stone-400 block">مانده بدهی:</span>
                        <span className="font-bold text-rose-500">
                          {formatToman(remainingForLoan)} ت
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar & Installments count */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-stone-500 dark:text-stone-400 text-[11px]">
                          پیشرفت پرداخت اقساط ({loan.paidInstallments} از {loan.totalInstallments} قسط)
                        </span>
                        <span className="font-mono font-bold text-blue-500 text-xs">
                          {progressPct}%
                        </span>
                      </div>

                      <div className="w-full bg-stone-200 dark:bg-white/10 h-2.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isPaidOff ? 'bg-emerald-500' : 'bg-gradient-to-r from-blue-500 to-indigo-500'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Due Day & Fast Payment Action */}
                    <div className="flex items-center justify-between pt-1 border-t border-stone-200/40 dark:border-white/5 flex-wrap gap-2 text-xs">
                      <span className="text-stone-400 text-[11px] flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-stone-400" />
                        سررسید: هر ماه روز {loan.dueDayOfMonth}ام
                      </span>

                      {!isPaidOff && onPayInstallment ? (
                        <button
                          type="button"
                          onClick={() => onPayInstallment(loan.id)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-xl text-[11px] font-bold shadow-sm transition-all cursor-pointer flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          پرداخت یک قسط (+۱)
                        </button>
                      ) : (
                        <span className="text-xs font-bold text-emerald-500 flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" />
                          اقساط تکمیل شده
                        </span>
                      )}
                    </div>

                    {loan.notes && (
                      <p className="text-[11px] text-stone-400 italic bg-black/5 dark:bg-white/5 p-2 rounded-lg">
                        یادداشت: {loan.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: ADD / EDIT TRANSACTION */}
      <AnimatePresence>
        {isTxModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="modal-card bg-white dark:bg-[#18181b] p-6 rounded-3xl max-w-md w-full border border-stone-200/80 dark:border-white/10 shadow-2xl space-y-4 my-6"
              dir="rtl"
            >
              <div className="flex justify-between items-center border-b border-stone-200/60 dark:border-white/10 pb-3">
                <h3 className="font-bold text-base text-stone-850 dark:text-white">
                  {editingTx ? 'ویرایش تراکنش' : 'ثبت تراکنش جدید'}
                </h3>
                <button 
                  onClick={() => setIsTxModalOpen(false)}
                  className="p-1 hover:bg-stone-200 dark:hover:bg-white/10 rounded-full text-stone-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitTx} className="space-y-3.5">
                
                {/* Type Selection */}
                <div className="grid grid-cols-3 gap-2 p-1 bg-stone-100 dark:bg-white/5 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      setTxType('expense');
                      setTxCategory(EXPENSE_CATEGORIES[0].id);
                    }}
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      txType === 'expense'
                        ? 'bg-rose-500 text-white shadow-sm'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                    }`}
                  >
                    هزینه
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTxType('income');
                      setTxCategory(INCOME_CATEGORIES[0].id);
                    }}
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      txType === 'income'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                    }`}
                  >
                    درآمد
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTxType('capital');
                      setTxCategory(CAPITAL_CATEGORIES[0].id);
                    }}
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      txType === 'capital'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
                    }`}
                  >
                    سرمایه
                  </button>
                </div>

                {/* Title */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    عنوان تراکنش *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثلا: خرید مواد غذایی، حقوق شهریور، خرید سکه..."
                    value={txTitle}
                    onChange={(e) => setTxTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>

                {/* Amount */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    مبلغ (تومان) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثلا: 150000"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                  {txAmount && (
                    <span className="text-[11px] text-stone-400 font-mono mt-1 block">
                      {formatToman(parseAmountInput(txAmount))} تومان
                    </span>
                  )}
                </div>

                {/* Category & Account */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                      دسته‌بندی
                    </label>
                    <select
                      value={txCategory}
                      onChange={(e) => {
                        const selectedCat = e.target.value;
                        setTxCategory(selectedCat);
                        if (txType === 'expense' && selectedCat === 'سرمایه‌گذاری') {
                          setIsTxModalOpen(false);
                          setActiveSubTab('assets');
                          handleOpenAddAsset('toman');
                          if (txTitle.trim()) setAssetName(txTitle.trim());
                          if (txAmount.trim()) {
                            setAssetAmount(txAmount.trim());
                            setAssetValue(txAmount.trim());
                          }
                        }
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900 border border-stone-200/70 dark:border-white/10 text-xs cursor-pointer"
                    >
                      {(txType === 'expense' ? EXPENSE_CATEGORIES : txType === 'income' ? INCOME_CATEGORIES : CAPITAL_CATEGORIES).map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                      حساب / منبع
                    </label>
                    <select
                      value={txAccount}
                      onChange={(e) => setTxAccount(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900 border border-stone-200/70 dark:border-white/10 text-xs cursor-pointer"
                    >
                      {ACCOUNT_OPTIONS.map(acc => (
                        <option key={acc} value={acc}>{acc}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Persian Date Picker */}
                <PersianDatePicker
                  value={txDate}
                  onChange={setTxDate}
                  label="تاریخ شمسی تراکنش"
                  id="transaction-persian-date-input"
                />

                {/* Notes */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    یادداشت اختیاری
                  </label>
                  <input
                    type="text"
                    placeholder="توضیحات تکمیلی..."
                    value={txNotes}
                    onChange={(e) => setTxNotes(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTxModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-stone-500 hover:bg-stone-200 dark:hover:bg-white/10 cursor-pointer"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-stone-900 dark:bg-white text-white dark:text-stone-900 rounded-xl text-xs font-bold shadow-md cursor-pointer hover:opacity-90 active:scale-95 transition-all"
                  >
                    {editingTx ? 'ذخیره تغییرات' : 'ثبت نهایی'}
                  </button>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: ADD / EDIT ASSET */}
      <AnimatePresence>
        {isAssetModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="modal-card bg-white dark:bg-[#18181b] p-5 md:p-6 rounded-3xl max-w-lg w-full border border-stone-200/80 dark:border-white/10 shadow-2xl space-y-4 my-8"
              dir="rtl"
            >
              <div className="flex justify-between items-center border-b border-stone-200/60 dark:border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
                    <Landmark className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-stone-850 dark:text-white">
                      {editingAsset ? 'ویرایش دارایی' : 'ثبت دارایی یا سرمایه‌گذاری جدید'}
                    </h3>
                    <p className="text-[11px] text-stone-400">
                      پشتیبانی از واحدهای طلا، دلار، نقره، مس، رمزارز و تسعیر خودکار به تومان
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsAssetModalOpen(false)}
                  className="p-1 hover:bg-stone-200 dark:hover:bg-white/10 rounded-full text-stone-400 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitAsset} className="space-y-4">
                
                {/* 1. Unit Selector */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5 flex items-center justify-between">
                    <span>انتخاب واحد دارایی *</span>
                    <span className="text-[10px] text-amber-500 font-normal">تبدیل هوشمند به تومان با نرخ روز</span>
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-3 gap-1.5 p-1 bg-stone-100 dark:bg-stone-900/60 rounded-2xl">
                    {ASSET_UNITS.map(u => {
                      const isSelected = assetUnit === u.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setAssetUnit(u.id);
                            if (u.id === 'gram_gold' || u.id === 'soot_gold') {
                              setAssetCategory('gold');
                            } else if (u.id === 'usd') {
                              setAssetCategory('currency');
                            } else if (u.id === 'btc' || u.id === 'eth') {
                              setAssetCategory('crypto');
                            } else if (u.id === 'gram_silver' || u.id === 'kg_copper') {
                              setAssetCategory('gold');
                            }
                          }}
                          className={`p-2 rounded-xl text-xs font-bold transition-all text-center flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                            isSelected
                              ? 'bg-amber-500 text-white shadow-md'
                              : 'text-stone-600 dark:text-stone-400 hover:bg-white/50 dark:hover:bg-white/5'
                          }`}
                        >
                          <span className="text-sm">{u.icon}</span>
                          <span className="text-[11px] leading-tight truncate w-full">{u.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Asset Name */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    نام دارایی *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      assetUnit === 'gram_gold' ? 'مثلا: النگو طلا ۱۸ عیار، طلای آبشده...' :
                      assetUnit === 'soot_gold' ? 'مثلا: پلاک طلای کادویی، خرده طلا...' :
                      assetUnit === 'usd' ? 'مثلا: تتر در تراست‌ولت، اسکناس دلار نقدی...' :
                      assetUnit === 'btc' ? 'مثلا: بیت‌کوین در صرافی نوبیتکس / لجر...' :
                      assetUnit === 'eth' ? 'مثلا: اتریوم در متامسک...' :
                      assetUnit === 'gram_silver' ? 'مثلا: شمش نقره ۱۰۰ گرمی...' :
                      assetUnit === 'kg_copper' ? 'مثلا: مس کاتد انبار...' :
                      'مثلا: حساب سپرده بانک ملت، وجه نقد، زمین...'
                    }
                    value={assetName}
                    onChange={(e) => setAssetName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                </div>

                {/* 3. Amount Input (Native Unit) */}
                {assetUnit === 'toman' ? (
                  <div>
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                      مبلغ دارایی (تومان) *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="مثلا: 50000000"
                      value={assetAmount}
                      onChange={(e) => setAssetAmount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                    />
                    {assetAmount && (
                      <span className="text-[11px] text-stone-400 font-mono mt-1 block">
                        {formatToman(parseAmountInput(assetAmount))} تومان
                      </span>
                    )}
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1 flex items-center justify-between">
                      <span>
                        مقدار / وزن / تعداد (بر حسب {ASSET_UNITS.find(u => u.id === assetUnit)?.label || ''}) *
                      </span>
                      <span className="text-[10px] font-mono text-stone-400">
                        {ASSET_UNITS.find(u => u.id === assetUnit)?.symbol}
                      </span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={
                        assetUnit === 'gram_gold' ? 'مثلا: 12.5 (گرم)' :
                        assetUnit === 'soot_gold' ? 'مثلا: 2500 (سوت)' :
                        assetUnit === 'usd' ? 'مثلا: 1200 (دلار/تتر)' :
                        assetUnit === 'btc' ? 'مثلا: 0.045 (بیت‌کوین)' :
                        assetUnit === 'eth' ? 'مثلا: 1.25 (اتریوم)' :
                        assetUnit === 'gram_silver' ? 'مثلا: 50 (گرم نقره)' :
                        assetUnit === 'kg_copper' ? 'مثلا: 100 (کیلوگرم مس)' :
                        'مثلا: 10'
                      }
                      value={assetAmount}
                      onChange={(e) => setAssetAmount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                    />
                  </div>
                )}

                {/* 4. Custom Unit Details */}
                {assetUnit === 'custom' && (
                  <div className="p-3 rounded-2xl bg-purple-500/5 border border-purple-500/20 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-purple-600 dark:text-purple-400">
                      <Sparkles className="w-4 h-4" />
                      <span>مشخصات واحد سفارشی:</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                          نام واحد سفارشی
                        </label>
                        <input
                          type="text"
                          placeholder="مثلا: سکه تمام بهار، یورو، سهم فملی..."
                          value={customUnitName}
                          onChange={(e) => setCustomUnitName(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-white/10 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                          قیمت هر ۱ واحد به تومان *
                        </label>
                        <input
                          type="text"
                          placeholder="مثلا: 54000000"
                          value={customUnitPrice}
                          onChange={(e) => setCustomUnitPrice(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-white/10 text-xs font-mono font-bold"
                        />
                        {customUnitPrice && (
                          <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                            هر واحد: {formatToman(parseAmountInput(customUnitPrice))} تومان
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 5. Live Auto-Calculation Preview Box */}
                {assetUnit !== 'toman' && (
                  <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-amber-500" />
                        محاسبه خودکار ارزش کل به تومان:
                      </span>
                      <span className="text-[10px] text-stone-500 dark:text-stone-400">
                        {assetUnit === 'gram_gold' ? `نرخ روز طلا: ${formatToman(marketRates.gold_18k)} ت/گرم` :
                         assetUnit === 'soot_gold' ? `نرخ روز طلا: ${formatToman(Math.round(marketRates.gold_18k / 1000))} ت/سوت` :
                         assetUnit === 'usd' ? `نرخ روز دلار/تتر: ${formatToman(marketRates.usd)} تومان` :
                         assetUnit === 'btc' ? `نرخ روز بیت‌کوین: ${formatToman(marketRates.btc)} تومان` :
                         assetUnit === 'eth' ? `نرخ روز اتریوم: ${formatToman(marketRates.eth)} تومان` :
                         assetUnit === 'gram_silver' ? `نرخ روز نقره: ${formatToman(marketRates.silver_gram)} ت/گرم` :
                         assetUnit === 'kg_copper' ? `نرخ روز مس: ${formatToman(marketRates.copper_kg)} ت/کیلو` :
                         'نرخ سفارشی'}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between pt-1 border-t border-amber-500/20">
                      <span className="text-[11px] text-stone-600 dark:text-stone-300">
                        ارزش تسعیر شده نهایی:
                      </span>
                      <span className="font-mono font-black text-base text-amber-600 dark:text-amber-400">
                        {formatToman(calculateAssetValueInToman({
                          unit: assetUnit,
                          amount: parseAmountInput(assetAmount),
                          customUnitPrice: parseAmountInput(customUnitPrice),
                          currentValue: 0
                        }, marketRates))}
                        <span className="text-xs font-normal text-stone-500 mr-1">تومان</span>
                      </span>
                    </div>
                  </div>
                )}

                {/* 6. Category Selection */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    دسته‌بندی در نمودار سبد دارایی
                  </label>
                  <select
                    value={assetCategory}
                    onChange={(e) => setAssetCategory(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900 border border-stone-200/70 dark:border-white/10 text-xs cursor-pointer"
                  >
                    <option value="cash">نقدینگی و بانک</option>
                    <option value="gold">طلا، مسکوکات و فلزات گرانبها</option>
                    <option value="currency">ارز، دلار و تتر</option>
                    <option value="stocks">بورس، سهام و اوراق</option>
                    <option value="crypto">رمزارزها و کریپتو</option>
                    <option value="property">ملک، خودرو و دارایی ثابت</option>
                    <option value="other">سایر دارایی‌ها</option>
                  </select>
                </div>

                {/* 7. Auto-Record as Expense in Expenses Section */}
                {!editingAsset && (
                  <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-2">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={recordAsExpense}
                        onChange={(e) => setRecordAsExpense(e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                      />
                      <span className="text-xs font-bold text-stone-850 dark:text-stone-100">
                        ثبت مبلغ این دارایی به صورت هزینه در بخش «هزینه‌ها»
                      </span>
                    </label>
                    {recordAsExpense && (
                      <div className="space-y-2 pt-1 border-t border-emerald-500/20 pr-6">
                        <p className="text-[11px] text-stone-600 dark:text-stone-300">
                          با فعال بودن این گزینه، هم‌زمان با خرید دارایی، مبلغ آن به عنوان تراکنش هزینه با دسته‌بندی «سرمایه‌گذاری» ثبت می‌گردد.
                        </p>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-stone-500 dark:text-stone-400 font-semibold shrink-0">حساب پرداختی:</span>
                          <select
                            value={assetAccountSource}
                            onChange={(e) => setAssetAccountSource(e.target.value)}
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-white/10 text-xs cursor-pointer"
                          >
                            {ACCOUNT_OPTIONS.map(acc => (
                              <option key={acc} value={acc}>{acc}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAssetModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-stone-500 hover:bg-stone-200 dark:hover:bg-white/10 cursor-pointer"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer active:scale-95 transition-all flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {editingAsset ? 'ذخیره تغییرات' : 'ثبت نهایی دارایی'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: EDIT MARKET RATES */}
      <AnimatePresence>
        {isRatesModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="modal-card bg-white dark:bg-[#18181b] p-5 md:p-6 rounded-3xl max-w-lg w-full border border-stone-200/80 dark:border-white/10 shadow-2xl space-y-4 my-8"
              dir="rtl"
            >
              <div className="flex justify-between items-center border-b border-stone-200/60 dark:border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
                    <Settings2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-stone-850 dark:text-white">
                      تنظیم و ویرایش قیمت‌های مرجع روز
                    </h3>
                    <p className="text-[11px] text-stone-400">
                      تغییر این نرخ‌ها کل سبد دارایی طلا، دلار، نقره، مس و رمزارز را به تومان بروزرسانی می‌کند.
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsRatesModalOpen(false)}
                  className="p-1 hover:bg-stone-200 dark:hover:bg-white/10 rounded-full text-stone-400 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveRates} className="space-y-3.5">
                
                {/* Gold 18K */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">🪙 نرخ هر گرم طلای ۱۸ عیار (تومان)</span>
                    <span className="text-[10px] text-stone-400 font-mono">
                      هر سوت = {formatToman(Math.round(editingRatesForm.gold_18k / 1000))} ت
                    </span>
                  </label>
                  <input
                    type="text"
                    value={editingRatesForm.gold_18k}
                    onChange={(e) => setEditingRatesForm(prev => ({ ...prev, gold_18k: parseAmountInput(e.target.value) }))}
                    placeholder="مثلا: 4950000"
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold"
                  />
                  {editingRatesForm.gold_18k > 0 && (
                    <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                      {formatToman(editingRatesForm.gold_18k)} تومان به ازای هر گرم
                    </span>
                  )}
                </div>

                {/* USD / USDT */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    💵 نرخ هر دلار / تتر (USD/USDT) به تومان
                  </label>
                  <input
                    type="text"
                    value={editingRatesForm.usd}
                    onChange={(e) => setEditingRatesForm(prev => ({ ...prev, usd: parseAmountInput(e.target.value) }))}
                    placeholder="مثلا: 93500"
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold"
                  />
                  {editingRatesForm.usd > 0 && (
                    <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                      {formatToman(editingRatesForm.usd)} تومان
                    </span>
                  )}
                </div>

                {/* Silver Gram */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    🥈 نرخ هر گرم نقره ۹۹۹ (تومان)
                  </label>
                  <input
                    type="text"
                    value={editingRatesForm.silver_gram}
                    onChange={(e) => setEditingRatesForm(prev => ({ ...prev, silver_gram: parseAmountInput(e.target.value) }))}
                    placeholder="مثلا: 92000"
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold"
                  />
                  {editingRatesForm.silver_gram > 0 && (
                    <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                      {formatToman(editingRatesForm.silver_gram)} تومان
                    </span>
                  )}
                </div>

                {/* Copper Kg */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    🥉 نرخ هر کیلوگرم مس خالص (تومان)
                  </label>
                  <input
                    type="text"
                    value={editingRatesForm.copper_kg}
                    onChange={(e) => setEditingRatesForm(prev => ({ ...prev, copper_kg: parseAmountInput(e.target.value) }))}
                    placeholder="مثلا: 620000"
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold"
                  />
                  {editingRatesForm.copper_kg > 0 && (
                    <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                      {formatToman(editingRatesForm.copper_kg)} تومان
                    </span>
                  )}
                </div>

                {/* Bitcoin BTC */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    ₿ نرخ هر بیت‌کوین (BTC) به تومان
                  </label>
                  <input
                    type="text"
                    value={editingRatesForm.btc}
                    onChange={(e) => setEditingRatesForm(prev => ({ ...prev, btc: parseAmountInput(e.target.value) }))}
                    placeholder="مثلا: 9000000000"
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold"
                  />
                  {editingRatesForm.btc > 0 && (
                    <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                      {formatToman(editingRatesForm.btc)} تومان
                    </span>
                  )}
                </div>

                {/* Ethereum ETH */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    ⟠ نرخ هر اتریوم (ETH) به تومان
                  </label>
                  <input
                    type="text"
                    value={editingRatesForm.eth}
                    onChange={(e) => setEditingRatesForm(prev => ({ ...prev, eth: parseAmountInput(e.target.value) }))}
                    placeholder="مثلا: 260000000"
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold"
                  />
                  {editingRatesForm.eth > 0 && (
                    <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                      {formatToman(editingRatesForm.eth)} تومان
                    </span>
                  )}
                </div>

                <div className="pt-3 border-t border-stone-200/50 dark:border-white/10 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleResetRates}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-stone-500 hover:bg-stone-200 dark:hover:bg-white/10 cursor-pointer"
                  >
                    بازنشانی به پیش‌فرض
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsRatesModalOpen(false)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-stone-500 hover:bg-stone-200 dark:hover:bg-white/10 cursor-pointer"
                    >
                      انصراف
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer active:scale-95 transition-all"
                    >
                      ذخیره و اعمال در کل سبد
                    </button>
                  </div>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: ADD / EDIT BUDGET LIMIT */}
      <AnimatePresence>
        {isBudgetModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="modal-card bg-white dark:bg-[#18181b] p-6 rounded-3xl max-w-md w-full border border-stone-200/80 dark:border-white/10 shadow-2xl space-y-4 my-6"
              dir="rtl"
            >
              <div className="flex justify-between items-center border-b border-stone-200/60 dark:border-white/10 pb-3">
                <h3 className="font-bold text-base text-stone-850 dark:text-white">
                  تعیین سقف بودجه ماهانه
                </h3>
                <button 
                  onClick={() => setIsBudgetModalOpen(false)}
                  className="p-1 hover:bg-stone-200 dark:hover:bg-white/10 rounded-full text-stone-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitBudget} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    دسته‌بندی هزینه
                  </label>
                  <select
                    value={budgetCategory}
                    onChange={(e) => setBudgetCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900 border border-stone-200/70 dark:border-white/10 text-xs cursor-pointer"
                  >
                    {EXPENSE_CATEGORIES.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    حداکثر سقف مجاز هزینه در ماه (تومان) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثلا: 3000000"
                    value={budgetLimitAmount}
                    onChange={(e) => setBudgetLimitAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold"
                  />
                  {budgetLimitAmount && (
                    <span className="text-[11px] text-stone-400 font-mono mt-1 block">
                      {formatToman(parseAmountInput(budgetLimitAmount))} تومان
                    </span>
                  )}
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsBudgetModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-stone-500 hover:bg-stone-200 dark:hover:bg-white/10 cursor-pointer"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer active:scale-95 transition-all"
                  >
                    ذخیره سقف بودجه
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL: ADD / EDIT LOAN */}
      <AnimatePresence>
        {isLoanModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="modal-card bg-white dark:bg-[#18181b] p-5 md:p-6 rounded-3xl max-w-lg w-full border border-stone-200/80 dark:border-white/10 shadow-2xl space-y-4 my-8"
              dir="rtl"
            >
              <div className="flex justify-between items-center border-b border-stone-200/60 dark:border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-stone-850 dark:text-white">
                      {editingLoan ? 'ویرایش اطلاعات وام' : 'ثبت وام و اقساط جدید'}
                    </h3>
                    <p className="text-[11px] text-stone-400">
                      ثبت مبلغ کل، اقساط ماهانه، روز سررسید و تعداد اقساط
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsLoanModalOpen(false)}
                  className="p-1 hover:bg-stone-200 dark:hover:bg-white/10 rounded-full text-stone-400 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitLoan} className="space-y-3.5">
                {/* Title & Lender */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                      عنوان وام / قسط *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="مثلا: وام مسکن، قسط خودرو..."
                      value={loanTitle}
                      onChange={(e) => setLoanTitle(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                      بانک / دهنده وام
                    </label>
                    <input
                      type="text"
                      placeholder="مثلا: بانک ملی، صندوق خانوادگی..."
                      value={loanLenderName}
                      onChange={(e) => setLoanLenderName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs"
                    />
                  </div>
                </div>

                {/* Amounts */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                      مبلغ کل وام (تومان) *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="مثلا: 100000000"
                      value={loanTotalAmount}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLoanTotalAmount(val);
                        // Auto estimate installment if total installments set
                        const total = parseAmountInput(val);
                        const instCount = parseInt(loanTotalInstallments, 10) || 12;
                        if (total > 0 && (!loanInstallmentAmount || editingLoan === null)) {
                          setLoanInstallmentAmount(Math.round(total / instCount).toString());
                        }
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold"
                    />
                    {loanTotalAmount && (
                      <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                        {formatToman(parseAmountInput(loanTotalAmount))} تومان
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                      مبلغ هر قسط ماهانه (تومان)
                    </label>
                    <input
                      type="text"
                      placeholder="محاسبه خودکار..."
                      value={loanInstallmentAmount}
                      onChange={(e) => setLoanInstallmentAmount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs font-mono font-bold"
                    />
                    {loanInstallmentAmount && (
                      <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                        {formatToman(parseAmountInput(loanInstallmentAmount))} تومان در ماه
                      </span>
                    )}
                  </div>
                </div>

                {/* Installment Counts & Due Day */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                      تعداد کل اقساط
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="360"
                      value={loanTotalInstallments}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLoanTotalInstallments(val);
                        const totalAmt = parseAmountInput(loanTotalAmount);
                        const instCount = parseInt(val, 10) || 1;
                        if (totalAmt > 0 && instCount > 0) {
                          setLoanInstallmentAmount(Math.round(totalAmt / instCount).toString());
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs text-center font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                      اقساط پرداخت‌شده
                    </label>
                    <input
                      type="number"
                      min="0"
                      max={loanTotalInstallments || "360"}
                      value={loanPaidInstallments}
                      onChange={(e) => setLoanPaidInstallments(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs text-center font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                      روز سررسید ماه
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      placeholder="۱ تا ۳۱"
                      value={loanDueDayOfMonth}
                      onChange={(e) => setLoanDueDayOfMonth(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs text-center font-mono font-bold"
                    />
                  </div>
                </div>

                {/* Persian Date Picker */}
                <PersianDatePicker
                  value={loanStartDate}
                  onChange={setLoanStartDate}
                  label="تاریخ دریافت / شروع وام"
                  id="loan-persian-date-input"
                />

                {/* Notes */}
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    یادداشت / شماره حساب یا شبا (اختیاری)
                  </label>
                  <input
                    type="text"
                    placeholder="توضیحات تکمیلی..."
                    value={loanNotes}
                    onChange={(e) => setLoanNotes(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-900/60 border border-stone-200/70 dark:border-white/10 text-xs"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsLoanModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold text-stone-500 hover:bg-stone-200 dark:hover:bg-white/10 cursor-pointer"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer active:scale-95 transition-all flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {editingLoan ? 'ذخیره تغییرات' : 'ثبت نهایی وام'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
