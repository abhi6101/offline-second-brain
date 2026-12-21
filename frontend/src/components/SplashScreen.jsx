import React, { useState, useEffect } from 'react';
import { Brain } from 'lucide-react';

const STATUS_MESSAGES = [
  'Verifying your session...',
  'Connecting to cloud backend...',
  'Preparing your RAG workspace...',
];

export default function SplashScreen() {
  const [messageIndex, setMessageIndex] = useState(0);
  const [showColdStartHint, setShowColdStartHint] = useState(false);

  useEffect(() => {
    const cycleTimer = window.setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % STATUS_MESSAGES.length);
    }, 3500);

    const coldStartTimer = window.setTimeout(() => {
      setShowColdStartHint(true);
    }, 6000);

    return () => {
      window.clearInterval(cycleTimer);
      window.clearTimeout(coldStartTimer);
    };
  }, []);

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-6 bg-[radial-gradient(circle_at_center,#ffffff_0%,#f1f5f9_100%)] dark:bg-[radial-gradient(circle_at_center,#111c33_0%,#090d16_75%)] text-[#0F172A] dark:text-slate-100 transition-colors duration-300">
      <div className="flex flex-col items-center text-center max-w-xs w-full">
        {/* Branded Logo with Pulsing Ring & Glow */}
        <div className="relative flex items-center justify-center mb-5">
          <div className="absolute h-20 w-20 rounded-full bg-blue-500/20 dark:bg-blue-500/25 blur-xl animate-pulse" />
          <div className="absolute h-16 w-16 rounded-2xl border border-blue-500/30 dark:border-blue-400/30 animate-ping [animation-duration:2.6s] opacity-40" />
          <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E2E8F0] dark:border-blue-500/30 bg-[#FFFFFF] dark:bg-slate-900 text-[#2563EB] dark:text-blue-400 shadow-lg shadow-blue-500/15">
            <Brain className="h-7 w-7" />
          </div>
        </div>

        {/* Title */}
        <h1 className="font-display text-xl font-bold tracking-tight text-[#0F172A] dark:text-white">
          Second Brain
        </h1>

        {/* Slim Indeterminate Progress Bar */}
        <div className="mt-4 w-48 h-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-teal-400 animate-sb-indeterminate" />
        </div>

        {/* Cycling Status Message */}
        <p className="mt-3.5 text-xs font-medium text-[#475569] dark:text-slate-300 min-h-[18px] transition-opacity duration-300">
          {STATUS_MESSAGES[messageIndex]}
        </p>

        {/* Cold-Start Helper after 6s */}
        <p
          className={`mt-2 text-[11px] text-[#64748B] dark:text-slate-500 transition-opacity duration-500 ${
            showColdStartHint ? 'opacity-100' : 'opacity-0'
          }`}
        >
          Waking up the server — first load may take a moment.
        </p>
      </div>
    </div>
  );
}
