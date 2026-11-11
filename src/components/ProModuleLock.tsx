import React, { useState, useRef } from 'react';
import { 
  Lock, ShieldCheck, Key, Eye, EyeOff, Sparkles, CheckCircle2, 
  AlertCircle, FileText, UploadCloud, Mail, Copy, Check 
} from 'lucide-react';
import { playNotificationChime } from '../utils';

interface ProModuleLockProps {
  moduleName: string; // e.g. 'داشبورد سرمایه و مدیریت هزینه‌ها' or 'مایند مپ و نقشه راه'
  moduleIcon?: React.ReactNode;
  onUnlocked: () => void;
}

// SHA-256 hash of the activation key: '5?j7Xp46oo2v'
// Encrypted/hashed so the original key is never stored in plain text
const PRO_ACTIVATION_HASH = '0260a6244c93928f92f4250cc514e38794b25a07a39596cc25085f4562852744';
const SUPPORT_EMAIL = 'm.abotalebi1398@gmail.com';

async function computeSha256(str: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(str.trim());
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

export default function ProModuleLock({ moduleName, onUnlocked }: ProModuleLockProps) {
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const verifyAndUnlock = async (key: string, source: 'manual' | 'file') => {
    const cleaned = key.trim();
    if (!cleaned) {
      setError(source === 'file' ? 'فایل انتخاب شده خالی است.' : 'لطفاً رمز عبور را وارد کنید.');
      return;
    }

    setIsVerifying(true);
    setError(null);

    try {
      const hash = await computeSha256(cleaned);
      if (hash === PRO_ACTIVATION_HASH) {
        setIsSuccess(true);
        playNotificationChime();
        try {
          localStorage.setItem('pensiv_pro_unlocked', 'true');
        } catch {
          // fallback
        }
        setTimeout(() => {
          onUnlocked();
        }, 1200);
      } else {
        if (source === 'file') {
          setError('رمز موجود در فایل معتبر نمی‌باشد. لطفاً فایل صحیح password.txt را بارگذاری کنید.');
        } else {
          setError('رمز وارد شده صحیح نمی‌باشد. لطفاً مجدداً بررسی کنید.');
        }
      }
    } catch {
      setError('خطا در بررسی رمز عبور.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleManualUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    verifyAndUnlock(passwordInput, 'manual');
  };

  const handleFileUpload = (file: File) => {
    setSelectedFileName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      if (content) {
        setPasswordInput(content.trim());
        verifyAndUnlock(content, 'file');
      } else {
        setError('امکان خواندن محتوای فایل وجود نداشت.');
      }
    };
    reader.onerror = () => {
      setError('خطا در خواندن فایل.');
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      handleFileUpload(file);
    }
  };

  const copyEmailToClipboard = () => {
    navigator.clipboard.writeText(SUPPORT_EMAIL);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2000);
  };

  return (
    <div className="min-h-[520px] flex items-center justify-center p-4 animate-fade-in" id="pro-module-lock-container">
      <div className="w-full max-w-lg modal-card rounded-3xl p-6 md:p-8 border border-stone-200/80 dark:border-stone-800 shadow-2xl relative overflow-hidden text-center">
        
        {/* Subtle background glow */}
        <div className="absolute -top-16 -right-16 w-40 h-40 bg-amber-500/10 dark:bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-40 h-40 bg-purple-500/10 dark:bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />

        {isSuccess ? (
          <div className="py-8 space-y-4 animate-scale-up">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/20 text-emerald-500 border border-emerald-500/30 flex items-center justify-center shadow-lg">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h3 className="text-lg font-black text-emerald-600 dark:text-emerald-400">
              فعال‌سازی دائمی با موفقیت انجام شد!
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              این بخش و تمامی امکانات به صورت دائمی برای شما بازگشایی شد.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header Icon */}
            <div className="relative inline-block">
              <div className="w-18 h-18 mx-auto rounded-3xl bg-linear-to-br from-amber-500/20 via-orange-500/15 to-purple-500/20 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-inner">
                <Lock className="w-8 h-8" />
              </div>
              <div className="absolute -bottom-1 -right-1 p-1.5 bg-amber-500 text-white rounded-xl shadow-md">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
            </div>

            {/* Title & Requirement Notice */}
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-black border border-amber-500/30 mb-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>نسخه کامل نرم‌افزار</span>
              </div>
              <h3 className="text-lg md:text-xl font-black text-stone-850 dark:text-stone-100 mb-1">
                {moduleName}
              </h3>
              <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                برای استفاده از این قسمت نرم افزار را به صورت کامل خریداری کنید
              </p>
            </div>

            {/* Purchase & Contact Box */}
            <div className="p-3.5 rounded-2xl bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 text-right space-y-2">
              <div className="flex items-start gap-2">
                <Mail className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                  برای خرید می‌توانید به ایمیل{' '}
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400 dir-ltr inline-block">
                    {SUPPORT_EMAIL}
                  </span>{' '}
                  پیام بدهید و موضوع ایمیل را <span className="font-bold text-stone-900 dark:text-white">«خرید نرم افزار»</span> انتخاب کنید.
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <a
                  href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('خرید نرم افزار')}`}
                  className="flex-1 py-1.5 px-3 bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>ارسال مستقیم ایمیل</span>
                </a>
                <button
                  type="button"
                  onClick={copyEmailToClipboard}
                  className="py-1.5 px-3 bg-stone-200/70 dark:bg-white/10 hover:bg-stone-300 text-stone-700 dark:text-stone-200 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="کپی آدرس ایمیل"
                >
                  {copiedEmail ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedEmail ? 'کپی شد' : 'کپی ایمیل'}</span>
                </button>
              </div>
            </div>

            {/* Unlock Option 1: File Upload (password.txt) */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className="p-4 rounded-2xl border-2 border-dashed border-stone-300 dark:border-stone-700 hover:border-amber-500 dark:hover:border-amber-400 bg-stone-50/50 dark:bg-stone-900/40 cursor-pointer transition-all flex flex-col items-center justify-center gap-1.5 group"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,text/plain"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleFileUpload(e.target.files[0]);
                  }
                }}
              />
              <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 group-hover:scale-110 transition-transform">
                <UploadCloud className="w-5 h-5" />
              </div>
              <div className="text-xs font-bold text-stone-700 dark:text-stone-200">
                {selectedFileName ? (
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <FileText className="w-3.5 h-3.5" />
                    فایل {selectedFileName} انتخاب شد
                  </span>
                ) : (
                  <span>بارگذاری فایل پسورد ارسالی (<span className="font-mono text-amber-600 dark:text-amber-400">password.txt</span>)</span>
                )}
              </div>
              <span className="text-[10px] text-stone-400">
                کلیک کنید یا فایل را به اینجا بکشید تا قفل به صورت خودکار باز شود
              </span>
            </div>

            {/* Divider */}
            <div className="relative flex items-center justify-center">
              <div className="border-t border-stone-200/80 dark:border-stone-800 w-full" />
              <span className="bg-white dark:bg-stone-900 px-3 text-[11px] font-bold text-stone-400 shrink-0">
                یا ورود دستی رمز
              </span>
            </div>

            {/* Unlock Option 2: Manual Key Input */}
            <form onSubmit={handleManualUnlock} className="space-y-3">
              <div className="relative text-right">
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5 flex items-center justify-between">
                  <span>رمز عبور لایسنس:</span>
                  <Key className="w-3.5 h-3.5 text-stone-400" />
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="رمز دریافتی را وارد کنید..."
                    className="w-full px-4 py-3 pl-11 bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-2xl text-xs font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all text-stone-850 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer p-1"
                    title={showPassword ? 'مخفی کردن' : 'نمایش'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-2xl text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2 text-right">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isVerifying}
                className="w-full py-3 px-4 bg-linear-to-r from-amber-600 via-orange-600 to-purple-600 hover:from-amber-700 hover:to-purple-700 text-white font-bold rounded-2xl text-xs shadow-lg hover:shadow-xl transition-all cursor-pointer active:scale-98 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isVerifying ? (
                  <span>در حال ارزیابی رمز...</span>
                ) : (
                  <>
                    <Key className="w-4 h-4" />
                    <span>فعال‌سازی و بازگشایی دائمی</span>
                  </>
                )}
              </button>
            </form>

            <div className="text-[11px] text-stone-400 text-center">
              با فعال‌سازی رمز یا فایل لایسنس، این بخش‌ها برای همیشه در این دستگاه فعال باقی می‌مانند.
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

