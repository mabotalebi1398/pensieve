/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  Users, Briefcase, Plus, Search, Filter, TrendingUp, DollarSign, 
  CheckCircle2, Clock, X, ChevronRight, Phone, Mail, Building, 
  Trash2, Edit3, ArrowRight, ArrowLeft, Tag, Layers, FileSpreadsheet,
  GripVertical
} from 'lucide-react';
import { CRMCustomer, CRMOrder, CRMOrderStatus } from '../types';
import { convertToPersianDate } from '../utils';
import PersianDatePicker from './PersianDatePicker';

interface CRMProps {
  customers: CRMCustomer[];
  orders: CRMOrder[];
  onAddCustomer: (customer: Omit<CRMCustomer, 'id' | 'createdAt'>) => void;
  onUpdateCustomer: (customer: CRMCustomer) => void;
  onDeleteCustomer: (id: string) => void;
  onAddOrder: (order: Omit<CRMOrder, 'id' | 'createdAt'>) => void;
  onUpdateOrder: (order: CRMOrder) => void;
  onDeleteOrder: (id: string) => void;
}

const ORDER_COLUMNS: { id: CRMOrderStatus; label: string; color: string; bgBadge: string }[] = [
  { id: 'lead', label: 'سرنخ‌های جدید', color: 'border-amber-500/40 text-amber-500', bgBadge: 'bg-amber-500/10' },
  { id: 'negotiation', label: 'مذاکره و پیش‌فاکتور', color: 'border-sky-500/40 text-sky-500', bgBadge: 'bg-sky-500/10' },
  { id: 'confirmed', label: 'تأیید و در دست اجرا', color: 'border-indigo-500/40 text-indigo-500', bgBadge: 'bg-indigo-500/10' },
  { id: 'delivered', label: 'تحویل و تسویه‌شده', color: 'border-emerald-500/40 text-emerald-500', bgBadge: 'bg-emerald-500/10' },
  { id: 'cancelled', label: 'لغو / بایگانی', color: 'border-rose-500/40 text-rose-500', bgBadge: 'bg-rose-500/10' }
];

export default function CRM({
  customers = [],
  orders = [],
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onAddOrder,
  onUpdateOrder,
  onDeleteOrder
}: CRMProps) {
  const [activeTab, setActiveTab] = useState<'kanban' | 'customers' | 'analytics'>('kanban');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Modals
  const [isAddOrderOpen, setIsAddOrderOpen] = useState(false);
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<CRMOrder | null>(null);

  // New Order Form state
  const [orderTitle, setOrderTitle] = useState('');
  const [orderCustomerId, setOrderCustomerId] = useState('');
  const [orderAmount, setOrderAmount] = useState('');
  const [orderStatus, setOrderStatus] = useState<CRMOrderStatus>('lead');
  const [orderPriority, setOrderPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [orderDeliveryDate, setOrderDeliveryDate] = useState('');
  const [orderNotes, setOrderNotes] = useState('');

  // New Customer Form state
  const [custName, setCustName] = useState('');
  const [custCompany, setCustCompany] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custNotes, setCustNotes] = useState('');
  const [custTag, setCustTag] = useState('');

  // Key Metrics
  const metrics = useMemo(() => {
    const totalRevenue = orders
      .filter(o => o.status === 'delivered')
      .reduce((sum, o) => sum + (o.amount || 0), 0);
    
    const pipelineValue = orders
      .filter(o => o.status === 'confirmed' || o.status === 'negotiation')
      .reduce((sum, o) => sum + (o.amount || 0), 0);

    const activeOrdersCount = orders.filter(o => o.status !== 'delivered' && o.status !== 'cancelled').length;
    const deliveredCount = orders.filter(o => o.status === 'delivered').length;
    const totalCount = orders.length;
    const successRate = totalCount > 0 ? Math.round((deliveredCount / totalCount) * 100) : 0;

    return { totalRevenue, pipelineValue, activeOrdersCount, successRate };
  }, [orders]);

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      const matchSearch = 
        order.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        order.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        order.orderNumber.toLowerCase().includes(searchQuery.toLowerCase());
      const matchStatus = statusFilter === 'all' || order.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [orders, searchQuery, statusFilter]);

  // Filtered Customers
  const filteredCustomers = useMemo(() => {
    return customers.filter(c => 
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.company && c.company.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (c.phone && c.phone.includes(searchQuery))
    );
  }, [customers, searchQuery]);

  const handleCreateOrderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderTitle.trim()) return;

    const customer = customers.find(c => c.id === orderCustomerId);
    const parsedAmount = parseInt(orderAmount.replace(/,/g, ''), 10) || 0;

    const newOrder: Omit<CRMOrder, 'id' | 'createdAt'> = {
      orderNumber: `ORD-${Math.floor(1000 + Math.random() * 9000)}`,
      title: orderTitle.trim(),
      customerId: orderCustomerId || (customers[0]?.id || 'guest'),
      customerName: customer ? `${customer.name} (${customer.company || 'شخصی'})` : (orderCustomerId || 'مشتری آزاد'),
      amount: parsedAmount,
      status: orderStatus,
      date: orderDate,
      deliveryDate: orderDeliveryDate || undefined,
      priority: orderPriority,
      notes: orderNotes.trim() || undefined
    };

    onAddOrder(newOrder);

    // If linked to a customer, update their spent & orders count
    if (customer) {
      onUpdateCustomer({
        ...customer,
        totalOrders: customer.totalOrders + 1,
        totalSpent: customer.totalSpent + parsedAmount
      });
    }

    setOrderTitle('');
    setOrderAmount('');
    setOrderNotes('');
    setIsAddOrderOpen(false);
  };

  const handleCreateCustomerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim()) return;

    onAddCustomer({
      name: custName.trim(),
      company: custCompany.trim() || undefined,
      phone: custPhone.trim() || undefined,
      email: custEmail.trim() || undefined,
      totalOrders: 0,
      totalSpent: 0,
      status: 'active',
      notes: custNotes.trim() || undefined,
      tags: custTag.trim() ? custTag.split(',').map(t => t.trim()) : []
    });

    setCustName('');
    setCustCompany('');
    setCustPhone('');
    setCustEmail('');
    setCustNotes('');
    setCustTag('');
    setIsAddCustomerOpen(false);
  };

  const handleMoveOrderStatus = (order: CRMOrder, newStatus: CRMOrderStatus) => {
    onUpdateOrder({
      ...order,
      status: newStatus
    });
  };

  // Drag and Drop state for Kanban columns & order cards
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null);
  const [dragOverColumnId, setDragOverColumnId] = useState<CRMOrderStatus | null>(null);

  const handleCardDragStart = (e: React.DragEvent, orderId: string) => {
    setDraggedOrderId(orderId);
    e.dataTransfer.setData('text/plain', orderId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleColumnDragOver = (e: React.DragEvent, columnId: CRMOrderStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumnId !== columnId) {
      setDragOverColumnId(columnId);
    }
  };

  const handleColumnDragLeave = (e: React.DragEvent, columnId: CRMOrderStatus) => {
    e.preventDefault();
    if (dragOverColumnId === columnId) {
      setDragOverColumnId(null);
    }
  };

  const handleColumnDrop = (e: React.DragEvent, targetColumnId: CRMOrderStatus) => {
    e.preventDefault();
    setDragOverColumnId(null);
    const orderId = draggedOrderId || e.dataTransfer.getData('text/plain');
    if (!orderId) return;

    const targetOrder = orders.find(o => o.id === orderId);
    if (targetOrder && targetOrder.status !== targetColumnId) {
      handleMoveOrderStatus(targetOrder, targetColumnId);
    }
    setDraggedOrderId(null);
  };

  const handleCardDragEnd = () => {
    setDraggedOrderId(null);
    setDragOverColumnId(null);
  };

  return (
    <div className="space-y-6 pb-12 animate-fade-in" id="crm-dashboard-view">
      {/* HEADER WITH METRICS */}
      <div className="glass-card p-6 rounded-2xl border border-stone-200/60 dark:border-white/10">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-stone-200/60 dark:border-white/10">
          <div>
            <h1 className="text-xl md:text-2xl font-black text-stone-900 dark:text-stone-100 flex items-center gap-2.5">
              <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl">
                <Briefcase className="w-5 h-5" />
              </div>
              داشبورد مدیریتی CRM و سفارش‌ها
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
              پیگیری پایپ‌لاین فروش، مشتریان فعال و وضعیت لحظه‌ای پروژه‌ها و قراردادها
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setIsAddCustomerOpen(true)}
              className="px-3.5 py-2 glass-btn rounded-xl text-xs font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1.5"
            >
              <Users className="w-4 h-4 text-indigo-500" />
              <span>مشتری جدید</span>
            </button>
            <button
              onClick={() => setIsAddOrderOpen(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>ثبت سفارش جدید</span>
            </button>
          </div>
        </div>

        {/* 4 Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-6">
          <div className="p-4 rounded-xl bg-white/40 dark:bg-white/5 border border-stone-200/60 dark:border-white/10">
            <div className="text-xs font-medium text-stone-500 dark:text-stone-400">درآمد محقق‌شده</div>
            <div className="text-lg md:text-xl font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {metrics.totalRevenue.toLocaleString('fa-IR')} <span className="text-xs font-sans">تومان</span>
            </div>
            <div className="text-[11px] text-stone-400 mt-1">سفارشات تحویل‌شده</div>
          </div>

          <div className="p-4 rounded-xl bg-white/40 dark:bg-white/5 border border-stone-200/60 dark:border-white/10">
            <div className="text-xs font-medium text-stone-500 dark:text-stone-400">ارزش در دست اقدام</div>
            <div className="text-lg md:text-xl font-mono font-bold text-indigo-600 dark:text-indigo-400 mt-1">
              {metrics.pipelineValue.toLocaleString('fa-IR')} <span className="text-xs font-sans">تومان</span>
            </div>
            <div className="text-[11px] text-stone-400 mt-1">پیش‌فاکتورها و قراردادها</div>
          </div>

          <div className="p-4 rounded-xl bg-white/40 dark:bg-white/5 border border-stone-200/60 dark:border-white/10">
            <div className="text-xs font-medium text-stone-500 dark:text-stone-400">سفارشات در جریان</div>
            <div className="text-lg md:text-xl font-mono font-bold text-stone-850 dark:text-stone-100 mt-1">
              {metrics.activeOrdersCount.toLocaleString('fa-IR')} <span className="text-xs font-sans">مورد</span>
            </div>
            <div className="text-[11px] text-stone-400 mt-1">از مجموع {orders.length} سفارش</div>
          </div>

          <div className="p-4 rounded-xl bg-white/40 dark:bg-white/5 border border-stone-200/60 dark:border-white/10">
            <div className="text-xs font-medium text-stone-500 dark:text-stone-400">تعداد مشتریان</div>
            <div className="text-lg md:text-xl font-mono font-bold text-stone-850 dark:text-stone-100 mt-1">
              {customers.length.toLocaleString('fa-IR')} <span className="text-xs font-sans">طرف‌حساب</span>
            </div>
            <div className="text-[11px] text-emerald-500 font-bold mt-1">نرخ موفقیت: {metrics.successRate}٪</div>
          </div>
        </div>
      </div>

      {/* NAVIGATION TABS & FILTER BAR */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-stone-200/50 dark:bg-stone-900/60 rounded-xl border border-stone-200/60 dark:border-white/10">
          <button
            onClick={() => setActiveTab('kanban')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'kanban' 
                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs' 
                : 'text-stone-500 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            پایپ‌لاین کانبان ({orders.length})
          </button>
          <button
            onClick={() => setActiveTab('customers')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'customers' 
                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs' 
                : 'text-stone-500 hover:text-stone-900 dark:hover:text-white'
            }`}
          >
            لیست مشتریان ({customers.length})
          </button>
        </div>

        {/* Search */}
        <div className="flex items-center gap-2 flex-1 sm:max-w-xs">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجوی سفارش، شماره یا مشتری..."
              className="w-full pr-9 pl-3 py-1.5 text-xs rounded-xl glass-input bg-white/50 dark:bg-stone-900/50 border border-stone-200/70 dark:border-white/10 text-stone-850 dark:text-stone-100 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* VIEW: KANBAN PIPELINE */}
      {activeTab === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 items-start">
          {ORDER_COLUMNS.map(col => {
            const colOrders = filteredOrders.filter(o => o.status === col.id);
            const colSum = colOrders.reduce((sum, o) => sum + (o.amount || 0), 0);
            const isColumnTarget = dragOverColumnId === col.id;

            return (
              <div 
                key={col.id} 
                onDragOver={(e) => handleColumnDragOver(e, col.id)}
                onDragLeave={(e) => handleColumnDragLeave(e, col.id)}
                onDrop={(e) => handleColumnDrop(e, col.id)}
                className={`flex flex-col rounded-2xl glass-card border p-3 min-h-[460px] transition-all duration-200 ${
                  isColumnTarget 
                    ? 'border-[#69818D] bg-[#2D4A53]/30 ring-2 ring-[#69818D]/50 shadow-xl' 
                    : 'border-stone-200/60 dark:border-white/10'
                }`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between pb-3 mb-2 border-b border-stone-200/50 dark:border-white/5">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${col.bgBadge} border ${col.color}`} />
                    <span className="text-xs font-bold text-stone-850 dark:text-stone-100">{col.label}</span>
                  </div>
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-stone-200/60 dark:bg-white/10 text-stone-600 dark:text-stone-300 font-bold">
                    {colOrders.length}
                  </span>
                </div>

                <div className="text-[11px] font-mono text-stone-400 pb-2 mb-2 border-b border-stone-200/30 dark:border-white/5">
                  مجموع: {colSum.toLocaleString('fa-IR')} تومان
                </div>

                {/* Cards List */}
                <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[640px] pr-0.5">
                  {colOrders.length === 0 ? (
                    <div className={`py-12 text-center text-[11px] border border-dashed rounded-xl transition-colors ${
                      isColumnTarget 
                        ? 'border-[#69818D] text-[#AFB3B7] font-bold bg-[#2D4A53]/20' 
                        : 'border-stone-300/40 dark:border-white/5 text-stone-400'
                    }`}>
                      {isColumnTarget ? 'کارت را اینجا رها کنید 🎯' : 'سفارشی در این مرحله نیست'}
                    </div>
                  ) : (
                    colOrders.map(order => {
                      const isDraggingThis = draggedOrderId === order.id;

                      return (
                        <div
                          key={order.id}
                          draggable={true}
                          onDragStart={(e) => handleCardDragStart(e, order.id)}
                          onDragEnd={handleCardDragEnd}
                          className={`p-3 rounded-xl bg-white/80 dark:bg-stone-900/80 border transition-all shadow-xs group cursor-grab active:cursor-grabbing ${
                            isDraggingThis 
                              ? 'opacity-40 scale-[0.98] border-[#69818D] border-dashed bg-[#2D4A53]/20' 
                              : 'border-stone-200/70 dark:border-white/10 hover:border-[#69818D]/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <div className="flex items-center gap-1.5 text-stone-400 group-hover:text-[#AFB3B7] transition-colors">
                              <GripVertical className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
                              <span className="text-[10px] font-mono font-bold text-indigo-500 dark:text-indigo-400">
                                {order.orderNumber}
                              </span>
                            </div>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                              order.priority === 'high' ? 'bg-rose-500/15 text-rose-500' :
                              order.priority === 'low' ? 'bg-stone-200 dark:bg-white/10 text-stone-500' :
                              'bg-amber-500/15 text-amber-500'
                            }`}>
                              {order.priority === 'high' ? 'فوری' : order.priority === 'low' ? 'عادی' : 'متوسط'}
                            </span>
                          </div>

                          <h4 className="text-xs font-bold text-stone-900 dark:text-stone-100 mt-1 line-clamp-2">
                            {order.title}
                          </h4>

                          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 flex items-center gap-1 truncate">
                            <Building className="w-3 h-3 shrink-0" />
                            <span className="truncate">{order.customerName}</span>
                          </div>

                          <div className="mt-2.5 pt-2 border-t border-stone-200/40 dark:border-white/5 flex items-center justify-between">
                            <div className="text-xs font-mono font-bold text-stone-850 dark:text-stone-100">
                              {order.amount.toLocaleString('fa-IR')} <span className="text-[10px] font-sans">تومان</span>
                            </div>
                            <div className="text-[10px] text-stone-400">
                              {convertToPersianDate(order.date)}
                            </div>
                          </div>

                          {/* Move Actions Row & Drag Hint */}
                          <div className="mt-2 pt-2 border-t border-stone-200/40 dark:border-white/5 flex items-center justify-between opacity-75 group-hover:opacity-100 transition-opacity">
                            <div className="flex items-center gap-1">
                              {col.id !== 'lead' && (
                                <button
                                  onClick={() => {
                                    const idx = ORDER_COLUMNS.findIndex(c => c.id === col.id);
                                    if (idx > 0) handleMoveOrderStatus(order, ORDER_COLUMNS[idx - 1].id);
                                  }}
                                  className="p-1 rounded hover:bg-stone-200 dark:hover:bg-white/10 text-stone-500 cursor-pointer"
                                  title="انتقال به ستون قبل"
                                >
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                              {col.id !== 'delivered' && col.id !== 'cancelled' && (
                                <button
                                  onClick={() => {
                                    const idx = ORDER_COLUMNS.findIndex(c => c.id === col.id);
                                    if (idx < ORDER_COLUMNS.length - 1) handleMoveOrderStatus(order, ORDER_COLUMNS[idx + 1].id);
                                  }}
                                  className="p-1 rounded hover:bg-stone-200 dark:hover:bg-white/10 text-stone-500 cursor-pointer"
                                  title="انتقال به ستون بعد"
                                >
                                  <ArrowLeft className="w-3 h-3" />
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => setSelectedOrder(order)}
                                className="text-[11px] text-indigo-400 hover:underline px-1 cursor-pointer"
                              >
                                جزئیات
                              </button>
                              <button
                                onClick={() => onDeleteOrder(order.id)}
                                className="p-1 rounded text-stone-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                title="حذف سفارش"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW: CUSTOMERS DIRECTORY */}
      {activeTab === 'customers' && (
        <div className="glass-card rounded-2xl border border-stone-200/60 dark:border-white/10 overflow-hidden">
          <div className="p-4 border-b border-stone-200/60 dark:border-white/10 flex items-center justify-between">
            <div className="text-xs font-bold text-stone-850 dark:text-stone-100">
              پرونده و سوابق مشتریان ({filteredCustomers.length})
            </div>
            <button
              onClick={() => setIsAddCustomerOpen(true)}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>مشتری جدید</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-stone-100/60 dark:bg-white/5 text-stone-500 dark:text-stone-400 border-b border-stone-200/60 dark:border-white/10">
                <tr>
                  <th className="p-3.5 font-bold">نام و نام خانوادگی</th>
                  <th className="p-3.5 font-bold">شرکت / سازمان</th>
                  <th className="p-3.5 font-bold">اطلاعات تماس</th>
                  <th className="p-3.5 font-bold">تعداد سفارش</th>
                  <th className="p-3.5 font-bold">مجموع خرید</th>
                  <th className="p-3.5 font-bold">برچسب‌ها</th>
                  <th className="p-3.5 font-bold text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200/50 dark:divide-white/5">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-stone-400">
                      هیچ مشتری مطابق با فیلتر یافت نشد.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map(cust => (
                    <tr key={cust.id} className="hover:bg-white/40 dark:hover:bg-white/5 transition-colors">
                      <td className="p-3.5 font-bold text-stone-900 dark:text-stone-100">
                        {cust.name}
                        {cust.notes && (
                          <div className="text-[10px] text-stone-400 font-normal truncate max-w-xs">{cust.notes}</div>
                        )}
                      </td>
                      <td className="p-3.5 text-stone-600 dark:text-stone-300">
                        {cust.company || '—'}
                      </td>
                      <td className="p-3.5 font-mono text-stone-600 dark:text-stone-300">
                        <div className="flex flex-col gap-0.5">
                          {cust.phone && <span className="flex items-center gap-1"><Phone className="w-3 h-3 text-stone-400" />{cust.phone}</span>}
                          {cust.email && <span className="flex items-center gap-1 text-[11px] text-stone-400"><Mail className="w-3 h-3" />{cust.email}</span>}
                        </div>
                      </td>
                      <td className="p-3.5 font-mono font-bold text-stone-850 dark:text-stone-100">
                        {cust.totalOrders}
                      </td>
                      <td className="p-3.5 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {cust.totalSpent.toLocaleString('fa-IR')} <span className="text-[10px] font-sans">تومان</span>
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-1 flex-wrap">
                          {cust.tags && cust.tags.map((t, i) => (
                            <span key={i} className="px-1.5 py-0.5 rounded bg-stone-200/60 dark:bg-white/10 text-[10px] text-stone-600 dark:text-stone-300">
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="p-3.5 text-center">
                        <button
                          onClick={() => onDeleteCustomer(cust.id)}
                          className="p-1.5 rounded-lg text-stone-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                          title="حذف مشتری"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: ADD ORDER */}
      {isAddOrderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="modal-card rounded-2xl max-w-md w-full p-6 animate-scale-in max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-stone-200 dark:border-stone-800">
              <h3 className="text-base font-bold">ثبت سفارش و پروژه جدید</h3>
              <button onClick={() => setIsAddOrderOpen(false)} className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrderSubmit} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-bold mb-1">عنوان سفارش / پروژه *</label>
                <input
                  type="text"
                  required
                  value={orderTitle}
                  onChange={e => setOrderTitle(e.target.value)}
                  placeholder="مثال: قرارداد پشتیبانی یا ساخت وبسایت"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">مشتری / طرف حساب *</label>
                {customers.length > 0 ? (
                  <select
                    value={orderCustomerId}
                    onChange={e => setOrderCustomerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 focus:outline-none"
                  >
                    <option value="">انتخاب مشتری...</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.name} {c.company ? `(${c.company})` : ''}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={orderCustomerId}
                    onChange={e => setOrderCustomerId(e.target.value)}
                    placeholder="نام مشتری یا شرکت"
                    className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">مبلغ قرارداد (تومان) *</label>
                  <input
                    type="text"
                    required
                    value={orderAmount}
                    onChange={e => setOrderAmount(e.target.value)}
                    placeholder="مثال: ۲۵,۰۰۰,۰۰۰"
                    className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">مرحله پایپ‌لاین</label>
                  <select
                    value={orderStatus}
                    onChange={e => setOrderStatus(e.target.value as CRMOrderStatus)}
                    className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  >
                    {ORDER_COLUMNS.map(col => (
                      <option key={col.id} value={col.id}>{col.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">اولویت</label>
                  <select
                    value={orderPriority}
                    onChange={e => setOrderPriority(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  >
                    <option value="high">فوری (بالا)</option>
                    <option value="medium">متوسط</option>
                    <option value="low">عادی</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <PersianDatePicker
                    value={orderDeliveryDate}
                    onChange={setOrderDeliveryDate}
                    label="موعد تحویل (شمسی)"
                    id="crm-delivery-date-picker"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">توضیحات و یادداشت</label>
                <textarea
                  rows={2}
                  value={orderNotes}
                  onChange={e => setOrderNotes(e.target.value)}
                  placeholder="جزییات توافقات، تسویه حساب یا پیش‌پرداخت..."
                  className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsAddOrderOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 shadow-md"
                >
                  ذخیره سفارش
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD CUSTOMER */}
      {isAddCustomerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="modal-card rounded-2xl max-w-md w-full p-6 animate-scale-in">
            <div className="flex items-center justify-between pb-4 border-b border-stone-200 dark:border-stone-800">
              <h3 className="text-base font-bold">ثبت مشتری یا طرف‌حساب جدید</h3>
              <button onClick={() => setIsAddCustomerOpen(false)} className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomerSubmit} className="space-y-4 pt-4">
              <div>
                <label className="block text-xs font-bold mb-1">نام و نام خانوادگی / مسئول *</label>
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={e => setCustName(e.target.value)}
                  placeholder="مثال: مهندس احمدی"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">شرکت یا عنوان تجاری</label>
                <input
                  type="text"
                  value={custCompany}
                  onChange={e => setCustCompany(e.target.value)}
                  placeholder="مثال: شرکت بازرگانی سپهر"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">شماره تماس</label>
                  <input
                    type="text"
                    value={custPhone}
                    onChange={e => setCustPhone(e.target.value)}
                    placeholder="۰۹۱۲..."
                    className="w-full px-3 py-2 rounded-xl text-xs font-mono border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">ایمیل</label>
                  <input
                    type="email"
                    value={custEmail}
                    onChange={e => setCustEmail(e.target.value)}
                    placeholder="info@..."
                    className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">برچسب‌ها (با ویرگول جدا کنید)</label>
                <input
                  type="text"
                  value={custTag}
                  onChange={e => setCustTag(e.target.value)}
                  placeholder="VIP, شرکتی, طراحی"
                  className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">یادداشت و ویژگی‌ها</label>
                <textarea
                  rows={2}
                  value={custNotes}
                  onChange={e => setCustNotes(e.target.value)}
                  placeholder="نیازمندی‌های خاص، تاریخچه ارتباط..."
                  className="w-full px-3 py-2 rounded-xl text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setIsAddCustomerOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 shadow-md"
                >
                  ثبت پرونده مشتری
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ORDER DETAILS */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop-blur">
          <div className="modal-card rounded-2xl max-w-lg w-full p-6 animate-scale-in">
            <div className="flex items-center justify-between pb-4 border-b border-stone-200 dark:border-stone-800">
              <div>
                <span className="text-xs font-mono font-bold text-indigo-500">{selectedOrder.orderNumber}</span>
                <h3 className="text-base font-bold mt-0.5">{selectedOrder.title}</h3>
              </div>
              <button onClick={() => setSelectedOrder(null)} className="p-1 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 py-4 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-stone-100/60 dark:bg-white/5">
                <div>
                  <span className="text-stone-400 block">مشتری:</span>
                  <span className="font-bold text-stone-800 dark:text-stone-200">{selectedOrder.customerName}</span>
                </div>
                <div>
                  <span className="text-stone-400 block">مبلغ کل قرارداد:</span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {selectedOrder.amount.toLocaleString('fa-IR')} تومان
                  </span>
                </div>
                <div>
                  <span className="text-stone-400 block">تاریخ ثبت:</span>
                  <span className="font-mono">{convertToPersianDate(selectedOrder.date)}</span>
                </div>
                <div>
                  <span className="text-stone-400 block">موعد تحویل:</span>
                  <span className="font-mono">{selectedOrder.deliveryDate ? convertToPersianDate(selectedOrder.deliveryDate) : 'تعیین نشده'}</span>
                </div>
              </div>

              {selectedOrder.items && selectedOrder.items.length > 0 && (
                <div>
                  <span className="font-bold block mb-1.5">اقلام و فاکتور تفکیکی:</span>
                  <div className="border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
                    {selectedOrder.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between p-2 border-b last:border-0 border-stone-200 dark:border-stone-800">
                        <span>{item.name} ({item.quantity} عدد)</span>
                        <span className="font-mono">{item.unitPrice.toLocaleString('fa-IR')} تومان</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedOrder.notes && (
                <div>
                  <span className="font-bold block mb-1">یادداشت‌های سفارش:</span>
                  <p className="p-3 rounded-xl bg-stone-100/60 dark:bg-white/5 text-stone-600 dark:text-stone-300">
                    {selectedOrder.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-stone-200 dark:border-stone-800">
              <button
                onClick={() => {
                  onDeleteOrder(selectedOrder.id);
                  setSelectedOrder(null);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-rose-500 hover:bg-rose-500/10 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف سفارش</span>
              </button>
              <button
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-stone-900 dark:bg-white text-white dark:text-stone-900"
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
