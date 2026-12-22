import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import ProfileModal from './ProfileModal';
import {
  Brain,
  ShieldCheck,
  LogOut,
  User,
  Sun,
  Moon,
  MessageSquare,
  FileText,
  BarChart3,
  PanelLeft,
  PanelLeftClose,
} from 'lucide-react';

export default function Navbar({ activeTab, setActiveTab, onGoHome }) {
  const { user, isAdmin, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const mobilePageTitle =
    activeTab === 'docs'
      ? 'Documents'
      : activeTab === 'eval'
      ? 'Eval & Metrics'
      : activeTab === 'admin'
      ? 'Admin Panel'
      : 'Study Q&A';

  return (
    <>
      {/* Mobile Single-Row Top Bar (only on non-Q&A tabs; Q&A has its own single-row bar) */}
      {activeTab !== 'qa' && (
        <header className="flex md:hidden items-center justify-between gap-2 bg-slate-900 border-b border-slate-800 px-3 py-2 sticky top-0 z-40">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-slate-200 transition shrink-0"
            title="Open navigation"
          >
            <PanelLeft className="w-4 h-4 text-blue-400" />
          </button>
          <span className="text-sm font-semibold text-white truncate">{mobilePageTitle}</span>
          <div className="w-8 shrink-0" />
        </header>
      )}

      {/* Mobile Slide-over Nav Drawer for non-Q&A views */}
      {activeTab !== 'qa' && mobileNavOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] flex flex-col bg-slate-950/95 border-r border-slate-800/90 backdrop-blur-md md:hidden">
            <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2 border-b border-slate-800/80 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onGoHome();
                }}
                className="flex items-center gap-2 min-w-0"
              >
                <div className="p-1.5 bg-blue-600/10 border border-blue-500/30 rounded-xl text-blue-400 shrink-0">
                  <Brain className="w-4 h-4" />
                </div>
                <span className="font-display font-bold text-sm tracking-tight text-white truncate">
                  Second Brain
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition shrink-0"
                title="Close sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>

            <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
              {[
                { id: 'qa', label: 'Study Q&A', icon: MessageSquare },
                { id: 'docs', label: 'Documents', icon: FileText },
                { id: 'eval', label: 'Eval & Metrics', icon: BarChart3 },
                ...(isAdmin ? [{ id: 'admin', label: 'Admin Panel', icon: ShieldCheck }] : []),
              ].map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {user && (
              <div className="flex items-center justify-between gap-2 p-2.5 border-t border-slate-800/80 bg-slate-950/70 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setProfileOpen(true);
                  }}
                  className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition"
                >
                  <User className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span className="font-medium truncate">{user.displayName || user.username}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 transition shrink-0"
                  title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                >
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4 text-indigo-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="p-2 rounded-xl bg-slate-900 hover:bg-red-500/15 border border-slate-800 hover:border-red-500/30 text-slate-300 hover:text-red-400 transition shrink-0"
                  title="Logout"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </aside>
        </>
      )}

      {/* Desktop Navbar (md+) */}
      <header className="hidden md:flex bg-slate-900 border-b border-slate-800 px-3 sm:px-4 lg:px-6 py-2.5 flex-wrap items-center justify-between gap-2 sm:gap-3 sticky top-0 z-40">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onGoHome}
          title="Back to Homepage"
          className="flex items-center gap-2 text-left group min-w-0"
        >
          <div className="p-1.5 sm:p-2 bg-blue-600/10 border border-blue-500/30 rounded-xl text-blue-400 transition-transform duration-200 group-hover:scale-105 shrink-0">
            <Brain className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <span className="font-display font-bold text-sm sm:text-base tracking-tight text-white truncate">Second Brain</span>
        </button>

        <div className="hidden 2xl:flex items-center gap-2 pl-3 border-l border-slate-800 text-xs text-slate-400 font-mono">
          <span className="px-2 py-0.5 bg-slate-800/80 rounded border border-slate-700/60">
            Embed: nomic-embed-text
          </span>
          <span className="px-2 py-0.5 bg-slate-800/80 rounded border border-slate-700/60">
            LLM: qwen2.5:3b
          </span>
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <nav className="hidden md:flex order-3 lg:order-2 w-full lg:w-auto items-center justify-center gap-1 p-1 bg-slate-950/70 border border-slate-800 rounded-xl overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          onClick={() => setActiveTab('qa')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition ${
            activeTab === 'qa'
              ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Study Q&amp;A</span>
        </button>

        <button
          onClick={() => setActiveTab('docs')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition ${
            activeTab === 'docs'
              ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Documents</span>
        </button>

        <button
          onClick={() => setActiveTab('eval')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition ${
            activeTab === 'eval'
              ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
              : 'text-slate-400 hover:text-white hover:bg-slate-800'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Eval &amp; Metrics</span>
        </button>

        {isAdmin && (
          <button
            onClick={() => setActiveTab('admin')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition ${
              activeTab === 'admin'
                ? 'bg-purple-600 text-white shadow-sm shadow-purple-600/20'
                : 'text-purple-300 hover:text-white hover:bg-purple-500/20'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin Panel</span>
          </button>
        )}
      </nav>

      <div className={`order-2 lg:order-3 ${activeTab === 'qa' ? 'hidden md:flex' : 'flex'} items-center gap-2.5`}>
        <button
          type="button"
          onClick={toggleTheme}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Light</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Dark</span>
            </>
          )}
        </button>

        {user ? (
          <div className="flex items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="flex items-center gap-1.5 sm:gap-2 bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 hover:border-blue-500/40 px-2 sm:px-3 py-1.5 rounded-lg text-xs transition cursor-pointer min-w-0"
              title="View & edit profile details"
            >
              <User className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="font-medium text-slate-200 max-w-[90px] sm:max-w-none truncate">{user.displayName || user.username}</span>
              {isAdmin && (
                <span className="px-1.5 py-0.2 text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/40 rounded font-semibold flex items-center gap-0.5 shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                  <span className="hidden sm:inline">ADMIN</span>
                </span>
              )}
            </button>
            <button
              onClick={logout}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition shrink-0"
              title="Logout"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        ) : null}
      </div>

      </header>

      <ProfileModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}
