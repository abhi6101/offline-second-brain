import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  Brain,
  Lock,
  User,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Sun,
  Moon,
  CheckCircle2,
  Shield,
  Mail,
  Sparkles,
  KeyRound,
  RefreshCw,
} from 'lucide-react';

function InputField({
  label,
  type,
  value,
  onChange,
  onBlur,
  placeholder,
  icon: Icon,
  error,
  success,
  leftIcon,
  rightElement,
  autoFocus,
  disabled,
  ...props
}) {
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const hasValue = value && value.length > 0;

  return (
    <div className="relative">
      <label className={`block text-xs font-semibold mb-1.5 transition-colors duration-200 ${
        focused ? 'text-[#4285F4]' : error ? 'text-red-500' : 'text-[#0F172A] dark:text-slate-300'
      }`}>
        {label}
      </label>
      <div className={`relative transition-all duration-200 ${hasValue ? 'data-filled' : ''}`}>
        {Icon && (
          <div className={`absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-slate-500 transition-colors duration-200 ${
            focused ? 'text-[#4285F4]' : error ? 'text-red-500' : success ? 'text-emerald-500' : ''
          }`}>
          <Icon className="w-4.5 h-4.5" />
        </div>
        )}
        <input
          ref={inputRef}
          type={type}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          onFocus={() => setFocused(true)}
          placeholder={placeholder}
          disabled={disabled}
          className={`
            w-full rounded-xl py-3 text-sm text-[#0F172A] dark:text-slate-100 placeholder-[#64748B] dark:placeholder-slate-500
            transition-all duration-200
            focus:outline-none focus:ring-2 focus:ring-[#4285F4]/20
            ${Icon ? 'pl-11' : 'pl-4'}
            ${rightElement ? 'pr-12' : 'pr-4'}
            ${error
              ? 'bg-red-50 dark:bg-red-500/10 border-2 border-red-500/50 focus:border-red-500 focus:ring-red-500/20'
              : success
              ? 'bg-emerald-50 dark:bg-emerald-500/10 border-2 border-emerald-500/50 focus:border-emerald-500 focus:ring-emerald-500/20'
              : focused
              ? 'bg-white dark:bg-slate-900 border-2 border-[#4285F4]'
              : 'bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 hover:border-[#CBD5E1] dark:hover:border-slate-700'
            }
          `}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
            {rightElement}
          </div>
        )}
      </div>
      {error && (
        <p className="mt-1.5 text-xs text-red-500 flex items-center gap-1" role="alert">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{error}</span>
        </p>
      )}
      {success && (
        <p className="mt-1.5 text-xs text-emerald-500 flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{success}</span>
        </p>
      )}
    </div>
  );
}

function PasswordStrength({ password }) {
  if (!password) return null;

  const checks = [
    { test: password.length >= 8, label: '8+ characters' },
    { test: /[A-Z]/.test(password), label: 'Uppercase' },
    { test: /[a-z]/.test(password), label: 'Lowercase' },
    { test: /[0-9]/.test(password), label: 'Number' },
    { test: /[^A-Za-z0-9]/.test(password), label: 'Special char' },
  ];

  const passed = checks.filter(c => c.test).length;
  const strength = passed <= 1 ? 'weak' : passed <= 3 ? 'fair' : passed <= 4 ? 'good' : 'strong';
  const strengthLabels = { weak: 'Weak', fair: 'Fair', good: 'Good', strong: 'Strong' };
  const strengthColors = {
    weak: 'bg-red-500',
    fair: 'bg-amber-500',
    good: 'bg-lime-500',
    strong: 'bg-emerald-500',
  };

  return (
    <div className="mt-2 space-y-2" role="status" aria-live="polite">
      <div className="h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ease-out ${strengthColors[strength]}`}
          style={{ width: `${(passed / checks.length) * 100}%` }}
        />
      </div>
      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
        Password strength: <span className={`font-bold ${strength === 'weak' ? 'text-red-500' : strength === 'fair' ? 'text-amber-500' : strength === 'good' ? 'text-lime-600' : 'text-emerald-600'}`}>
          {strengthLabels[strength]}
        </span>
      </p>
      <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-500">
        {checks.map((check, i) => (
          <div
            key={i}
            className={`flex items-center gap-1.5 transition-colors ${
              check.test ? 'text-emerald-500' : 'text-slate-400'
            }`}
          >
            <CheckCircle2 className={`w-3 h-3 ${check.test ? 'text-current' : 'opacity-30'}`} />
            <span>{check.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AuthModal({ onBackHome, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode === 'signup' ? 'signup' : 'login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const SIGNUP_DRAFT_KEY = 'sb_signup_draft';

  const loadSignupDraft = () => {
    try {
      const raw = sessionStorage.getItem(SIGNUP_DRAFT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.verificationToken && parsed?.email && Number(parsed.expiresAt) > Date.now()) {
        return parsed;
      }
      sessionStorage.removeItem(SIGNUP_DRAFT_KEY);
    } catch {
      // ignore storage error
    }
    return null;
  };

  const saveSignupDraft = (draft) => {
    try {
      sessionStorage.setItem(SIGNUP_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage error
    }
  };

  const clearSignupDraft = () => {
    try {
      sessionStorage.removeItem(SIGNUP_DRAFT_KEY);
    } catch {
      // ignore storage error
    }
  };

  const initialDraft = initialMode === 'signup' ? loadSignupDraft() : null;

  const [usernameValid, setUsernameValid] = useState(false);
  const [passwordValid, setPasswordValid] = useState(false);
  const [formErrors, setFormErrors] = useState({ username: '', password: '' });
  const [signupStep, setSignupStep] = useState(initialDraft ? 3 : 1); // 1: Email, 2: Verify OTP, 3: Account Setup
  const [email, setEmail] = useState(initialDraft?.email || '');
  const [otp, setOtp] = useState('');
  const [verificationToken, setVerificationToken] = useState(initialDraft?.verificationToken || '');
  const [verifiedEmail, setVerifiedEmail] = useState(initialDraft?.email || '');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [infoMessage, setInfoMessage] = useState('');
  const formRef = useRef(null);

  const { login, getSignupStatus, requestOtp, verifyOtp, registerWithOtp } = useAuth();
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    const nextMode = initialMode === 'signup' ? 'signup' : 'login';
    setMode(nextMode);
    setError('');
    setFormErrors({ username: '', password: '' });
    setUsernameTouched(false);
    setPasswordTouched(false);
    setUsernameValid(false);
    setPasswordValid(false);
    const draft = nextMode === 'signup' ? loadSignupDraft() : null;
    if (draft) {
      setSignupStep(3);
      setEmail(draft.email);
      setVerifiedEmail(draft.email);
      setVerificationToken(draft.verificationToken);
    } else {
      setSignupStep(1);
      setEmail('');
      setVerificationToken('');
      setVerifiedEmail('');
    }
    setOtp('');
    setResendCooldown(0);
    setInfoMessage('');
    setTimeout(() => formRef.current?.querySelector('input')?.focus(), 100);
  }, [initialMode]);

  const validateUsername = (value) => {
    const trimmed = (value || '').trim();
    if (mode === 'login') {
      if (!trimmed) return 'Email is required';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'Please enter a valid email address';
      return '';
    }
    if (!trimmed) return 'Username is required';
    if (trimmed.length < 3) return 'Username must be at least 3 characters';
    if (trimmed.length > 30) return 'Username must be less than 30 characters';
    if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) return 'Only letters, numbers, _ and - allowed';
    return '';
  };

  const validatePassword = (value) => {
    if (!value) return 'Password is required';
    if (mode === 'signup' && value.length < 8) return 'Password must be at least 8 characters';
    if (mode === 'signup' && value.length > 128) return 'Password too long';
    return '';
  };

  const handleUsernameChange = (e) => {
    const value = e.target.value;
    setUsername(value);
    if (usernameTouched) {
      const err = validateUsername(value);
      setFormErrors(prev => ({ ...prev, username: err }));
      setUsernameValid(!err);
    }
  };

  const handleUsernameBlur = () => {
    if (!username) return;
    setUsernameTouched(true);
    const err = validateUsername(username);
    setFormErrors(prev => ({ ...prev, username: err }));
    setUsernameValid(!err);
  };

  const handlePasswordChange = (e) => {
    const value = e.target.value;
    setPassword(value);
    if (passwordTouched) {
      const err = validatePassword(value);
      setFormErrors(prev => ({ ...prev, password: err }));
      setPasswordValid(!err);
    }
  };

  const handlePasswordBlur = () => {
    if (!password) return;
    setPasswordTouched(true);
    const err = validatePassword(password);
    setFormErrors(prev => ({ ...prev, password: err }));
    setPasswordValid(!err);
  };

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setInfoMessage('');

    const normalized = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const statusData = await getSignupStatus(normalized);
      if (statusData?.status === 'REGISTERED') {
        clearSignupDraft();
        setMode('login');
        setUsername(normalized);
        setPassword('');
        setError('');
        setInfoMessage('An account with this email already exists. Please sign in.');
        return;
      }
      if (statusData?.status === 'VERIFIED_PENDING_PASSWORD' && statusData.verificationToken) {
        const exp = Number(statusData.expiresAt) || (Date.now() + 15 * 60 * 1000);
        saveSignupDraft({
          email: normalized,
          verificationToken: statusData.verificationToken,
          expiresAt: exp,
        });
        setEmail(normalized);
        setVerifiedEmail(normalized);
        setVerificationToken(statusData.verificationToken);
        setSignupStep(3);
        setInfoMessage('Email already verified. Set your password to complete signup.');
        return;
      }

      const data = await requestOtp(normalized);
      if (data?.status === 'VERIFIED_PENDING_PASSWORD' && data.verificationToken) {
        const exp = Number(data.expiresAt) || (Date.now() + 15 * 60 * 1000);
        saveSignupDraft({
          email: normalized,
          verificationToken: data.verificationToken,
          expiresAt: exp,
        });
        setEmail(normalized);
        setVerifiedEmail(normalized);
        setVerificationToken(data.verificationToken);
        setSignupStep(3);
        setInfoMessage(data.message || 'Email already verified. Set your password to complete signup.');
        return;
      }

      setEmail(normalized);
      setOtp('');
      setSignupStep(2);
      setResendCooldown(data?.cooldownSeconds || 60);
      setInfoMessage(data?.message || 'Verification code sent. Please check your inbox.');
    } catch (err) {
      const data = err.response?.data;
      if (data?.retryAfterSeconds) {
        setResendCooldown(Number(data.retryAfterSeconds));
      }
      setError(data?.message || 'Unable to send verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    const trimmedOtp = otp.trim();
    if (!/^\d{6}$/.test(trimmedOtp)) {
      setError('Please enter the 6-digit numeric OTP sent to your email.');
      return;
    }

    setLoading(true);
    try {
      const data = await verifyOtp(email.trim().toLowerCase(), trimmedOtp);
      const verifiedAddr = data.email || email.trim().toLowerCase();
      const exp = Number(data.expiresAt) || (Date.now() + 15 * 60 * 1000);
      saveSignupDraft({
        email: verifiedAddr,
        verificationToken: data.verificationToken,
        expiresAt: exp,
      });
      setVerificationToken(data.verificationToken);
      setVerifiedEmail(verifiedAddr);
      setSignupStep(3);
      setInfoMessage('');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    const usernameErr = mode === 'login' ? validateUsername(username) : '';
    const passwordErr = validatePassword(password);

    if (usernameErr || passwordErr) {
      setFormErrors({ username: usernameErr, password: passwordErr });
      if (mode === 'login') {
        setUsernameTouched(true);
        setUsernameValid(!usernameErr);
      }
      setPasswordTouched(true);
      setPasswordValid(!passwordErr);
      return;
    }

    setLoading(true);

    try {
      if (mode === 'login') {
        await login(username, password);
      } else {
        await registerWithOtp({ verificationToken, password });
        clearSignupDraft();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Authentication failed. Please verify credentials.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (newMode) => {
    setMode(newMode);
    setError('');
    setInfoMessage('');
    setFormErrors({ username: '', password: '' });
    setUsernameTouched(false);
    setPasswordTouched(false);
    setUsernameValid(false);
    setPasswordValid(false);
    setUsername('');
    setPassword('');
    setShowPassword(false);
    clearSignupDraft();
    setSignupStep(1);
    setEmail('');
    setOtp('');
    setVerificationToken('');
    setVerifiedEmail('');
    setResendCooldown(0);
    setTimeout(() => formRef.current?.querySelector('input')?.focus(), 100);
  };

  const isFormValid = mode === 'login'
    ? Boolean(username.trim() && password)
    : Boolean(password);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F8FAFC] via-[#F1F5F9] to-[#E2E8F0] dark:from-[#090D16] dark:via-[#0F172A] dark:to-[#1E293B] text-[#0F172A] dark:text-slate-100 flex flex-col transition-colors duration-300">
      {/* Animated background elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div className="absolute -top-40 -right-40 w-80 h-80 rounded-full bg-[#4285F4]/10 blur-3xl animate-pulse-slow" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 rounded-full bg-purple-500/10 blur-3xl animate-pulse-slow delay-1000" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-emerald-500/5 blur-3xl animate-pulse-slow delay-2000" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 border-b border-[#E2E8F0]/60 dark:border-slate-800/60 bg-[#FFFFFF]/70 dark:bg-slate-950/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-2.5 group"
            aria-label="Back to home"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-gradient-to-br from-[#F8FAFC] to-[#F1F5F9] dark:from-slate-900 dark:to-slate-800 text-[#4285F4] shadow-xs transition-all duration-300 group-hover:scale-105 group-hover:shadow-md">
              <Brain className="h-5 w-5" />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
              Second Brain
            </span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="relative p-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 text-[#334155] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-slate-800 transition-all duration-200"
            >
              {theme === 'dark' ? (
                <Sun className="h-5 w-5 text-amber-400" />
              ) : (
                <Moon className="h-5 w-5 text-[#4285F4]" />
              )}
            </button>

            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-[#334155] dark:text-slate-200 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-[#F8FAFC] dark:hover:bg-slate-800 transition-all duration-200"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Home</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Centered Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div
          ref={formRef}
          className="w-full max-w-md transform transition-all duration-500"
          role="main"
        >
          {/* Card with subtle glow */}
          <div className="relative rounded-3xl border border-[#E2E8F0]/50 dark:border-slate-800/50 bg-white/80 dark:bg-slate-950/80 backdrop-blur-2xl p-8 shadow-2xl shadow-slate-200/50 dark:shadow-black/50 overflow-hidden">
            {/* Subtle top gradient border */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#4285F4] via-purple-500 to-emerald-500" />

            {/* Badge */}
            <div className="mb-6 text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] dark:border-slate-800 bg-gradient-to-r from-[#F8FAFC] to-[#F1F5F9] dark:from-slate-900 dark:to-slate-800 px-4 py-2 font-mono text-[10px] font-semibold tracking-wider text-[#334155] dark:text-slate-400">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inset-0 h-2 w-2 rounded-full bg-emerald-500 animate-ping opacity-75" />
                  <span className="relative h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                <span>USER-ISOLATED RAG VAULT</span>
                <Shield className="h-3.5 w-3.5 text-emerald-500" />
              </div>
            </div>

            {/* Title & Description */}
            <div className="text-center space-y-2 mb-8">
              <h1 className="font-display text-3xl font-extrabold text-[#0F172A] dark:text-slate-100 tracking-tight bg-gradient-to-r from-[#0F172A] via-[#4285F4] to-purple-600 dark:from-slate-100 dark:via-[#4285F4] dark:to-purple-400 bg-clip-text text-transparent">
                {mode === 'login' ? 'Welcome back' : 'Create your vault'}
              </h1>
              <p className="text-sm text-[#334155] dark:text-slate-400 leading-relaxed max-w-xs mx-auto">
                {mode === 'login'
                  ? 'Sign in to access your study notes, chats, and grounded citations.'
                  : 'Start organizing PDFs and handwritten notes with local & hybrid AI.'}
              </p>
            </div>

            {/* Mode Toggle Tabs */}
            <div className="relative mb-6">
              <div className="flex rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`
                    flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all duration-200
                    ${mode === 'login'
                      ? 'bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 shadow-sm'
                      : 'text-[#64748B] dark:text-slate-500 hover:text-[#334155] dark:hover:text-slate-200'
                    }
                  `}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`
                    flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold transition-all duration-200
                    ${mode === 'signup'
                      ? 'bg-white dark:bg-slate-800 text-[#0F172A] dark:text-slate-100 shadow-sm'
                      : 'text-[#64748B] dark:text-slate-500 hover:text-[#334155] dark:hover:text-slate-200'
                    }
                  `}
                >
                  Sign Up
                </button>
              </div>
            </div>

            {/* Info Banner */}
            {infoMessage && (
              <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2.5 animate-slide-down">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>{infoMessage}</span>
              </div>
            )}

            {/* Global Error */}
            {error && (
              <div
                className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-400 text-sm flex items-start gap-3 animate-slide-down"
                role="alert"
              >
                <div className="flex-shrink-0 mt-0.5">
                  <AlertCircle className="w-5 h-5 text-red-500" />
                </div>
                <div className="flex-1">
                  <p className="font-medium">
                    {mode === 'login' ? 'Authentication failed' : 'Verification issue'}
                  </p>
                  <p className="text-sm mt-0.5 opacity-90">{error}</p>
                </div>
              </div>
            )}

            {/* Signup 3-Step Indicator */}
            {mode === 'signup' && (
              <div className="mb-6 grid grid-cols-3 gap-2 text-[11px] font-semibold">
                {[
                  { step: 1, label: '1. Email' },
                  { step: 2, label: '2. Verify OTP' },
                  { step: 3, label: '3. Account' },
                ].map((item) => {
                  const active = signupStep === item.step;
                  const done = signupStep > item.step;
                  return (
                    <div
                      key={item.step}
                      className={`py-1.5 px-2 rounded-lg text-center border transition-colors ${
                        active
                          ? 'bg-[#4285F4]/10 border-[#4285F4]/40 text-[#2563EB] dark:text-blue-400'
                          : done
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                          : 'bg-[#F8FAFC] dark:bg-slate-950 border-[#E2E8F0] dark:border-slate-800 text-slate-400'
                      }`}
                    >
                      {item.label}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Form */}
            {mode === 'signup' && signupStep === 1 ? (
              <form onSubmit={handleRequestOtp} className="space-y-5" noValidate>
                <InputField
                  label="Email Address"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="you@college.edu"
                  icon={Mail}
                  autoFocus={true}
                  disabled={loading}
                  autoComplete="email"
                />

                <button
                  type="submit"
                  disabled={loading || !email.trim()}
                  className={`w-full py-3.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                    loading
                      ? 'bg-[#4285F4]/60 text-white cursor-wait'
                      : !email.trim()
                      ? 'bg-slate-300 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                      : 'bg-gradient-to-r from-[#4285F4] to-[#3367D6] text-white hover:from-[#3367D6] hover:to-[#2554C7] shadow-lg shadow-[#4285F4]/30 cursor-pointer'
                  }`}
                >
                  {loading ? (
                    <>
                      <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Sending OTP…</span>
                    </>
                  ) : (
                    <>
                      <span>Send OTP</span>
                      <ArrowRight className="w-4.5 h-4.5" />
                    </>
                  )}
                </button>
              </form>
            ) : mode === 'signup' && signupStep === 2 ? (
              <form onSubmit={handleVerifyOtp} className="space-y-5" noValidate>
                <div className="flex items-center justify-between text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-xl px-3.5 py-2.5">
                  <span className="text-[#334155] dark:text-slate-300 truncate">
                    Code sent to <strong className="text-[#0F172A] dark:text-white">{email}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSignupStep(1);
                      setOtp('');
                      setError('');
                      setInfoMessage('');
                    }}
                    className="text-[#4285F4] hover:underline font-semibold shrink-0 ml-2"
                  >
                    Change Email
                  </button>
                </div>

                <InputField
                  label="6-Digit Verification Code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (error) setError('');
                  }}
                  placeholder="123456"
                  icon={KeyRound}
                  autoFocus={true}
                  disabled={loading}
                  autoComplete="one-time-code"
                />

                <button
                  type="submit"
                  disabled={loading || otp.trim().length !== 6}
                  className={`w-full py-3.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                    loading
                      ? 'bg-[#4285F4]/60 text-white cursor-wait'
                      : otp.trim().length !== 6
                      ? 'bg-slate-300 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                      : 'bg-gradient-to-r from-[#4285F4] to-[#3367D6] text-white hover:from-[#3367D6] hover:to-[#2554C7] shadow-lg shadow-[#4285F4]/30 cursor-pointer'
                  }`}
                >
                  {loading ? (
                    <>
                      <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Verifying…</span>
                    </>
                  ) : (
                    <>
                      <span>Verify</span>
                      <ArrowRight className="w-4.5 h-4.5" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    disabled={loading || resendCooldown > 0}
                    onClick={handleRequestOtp}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4285F4] disabled:text-slate-400 hover:underline disabled:no-underline transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : 'Resend OTP'}
                    </span>
                  </button>
                </div>
              </form>
            ) : (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {mode === 'signup' && verifiedEmail && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs">
                    <span className="inline-flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-medium truncate">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span className="truncate">{verifiedEmail}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-semibold shrink-0">
                      Verified
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-3 text-[11px] text-[#64748B] dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => {
                        clearSignupDraft();
                        setSignupStep(1);
                        setVerificationToken('');
                        setVerifiedEmail('');
                        setError('');
                        setInfoMessage('');
                      }}
                      className="text-[#4285F4] hover:underline font-medium"
                    >
                      Change Email
                    </button>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => {
                        const targetEmail = verifiedEmail;
                        switchMode('login');
                        setUsername(targetEmail);
                      }}
                      className="text-[#4285F4] hover:underline font-medium"
                    >
                      Sign In instead
                    </button>
                  </div>
                </div>
              )}
              {/* Email (Sign In only — Step 3 Signup collects only Password) */}
              {mode === 'login' && (
                <InputField
                  label="Email Address"
                  type="email"
                  value={username}
                  onChange={handleUsernameChange}
                  onBlur={handleUsernameBlur}
                  placeholder="you@college.edu"
                  icon={Mail}
                  error={usernameTouched ? formErrors.username : undefined}
                  autoFocus={true}
                  disabled={loading}
                  autoComplete="email"
                  aria-describedby={usernameTouched && formErrors.username ? 'username-error' : undefined}
                />
              )}

              {/* Password Field */}
              <InputField
                label="Password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={handlePasswordChange}
                onBlur={handlePasswordBlur}
                placeholder="••••••••"
                icon={Lock}
                error={passwordTouched ? formErrors.password : undefined}
                success={mode === 'signup' && passwordValid && passwordTouched ? 'Strong password' : undefined}
                disabled={loading}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="text-[#64748B] dark:text-slate-500 hover:text-[#0F172A] dark:hover:text-slate-200 transition-colors p-1"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                }
                aria-describedby={
                  passwordTouched && formErrors.password
                    ? 'password-error'
                    : mode === 'signup' && passwordValid && passwordTouched
                    ? 'password-success'
                    : undefined
                }
              />

              {/* Password Strength (Signup only) */}
              {mode === 'signup' && (
                <PasswordStrength password={password} />
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading || !isFormValid}
                className={`
                  w-full py-3.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2
                  transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2
                  ${loading
                    ? 'bg-[#4285F4]/60 text-white cursor-wait'
                    : !isFormValid
                    ? 'bg-slate-300 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                    : 'bg-gradient-to-r from-[#4285F4] to-[#3367D6] text-white hover:from-[#3367D6] hover:to-[#2554C7] shadow-lg shadow-[#4285F4]/30 hover:shadow-xl hover:shadow-[#4285F4]/40 active:scale-[0.98] cursor-pointer'
                  }
                `}
                aria-busy={loading}
              >
                {loading ? (
                  <>
                    <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>{mode === 'login' ? 'Signing in…' : 'Creating account…'}</span>
                  </>
                ) : (
                  <>
                    <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                    <ArrowRight className="w-4.5 h-4.5" />
                  </>
                )}
              </button>
            </form>
            )}
          </div>
        </div>
      </main>

      <style jsx>{`
        @keyframes pulse-slow {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.05); }
        }
        .animate-pulse-slow {
          animation: pulse-slow 4s ease-in-out infinite;
        }
        .animate-slide-down {
          animation: slideDown 0.3s ease-out;
        }
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .delay-1000 { animation-delay: 1s; }
        .delay-2000 { animation-delay: 2s; }
      `}</style>
    </div>
  );
}