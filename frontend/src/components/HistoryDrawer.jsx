import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { usePwaInstall } from '../hooks/usePwaInstall';
import ProfileModal from './ProfileModal';
import {
  MessageSquare,
  SquarePen,
  Search,
  Trash2,
  Pencil,
  Pin,
  PinOff,
  Check,
  X,
  PanelLeftClose,
  Sparkles,
  AlertCircle,
  Globe,
  WifiOff,
  Brain,
  User,
  Sun,
  Moon,
  LogOut,
  FileText,
  BarChart3,
  ShieldCheck,
  Download,
} from 'lucide-react';

function groupThreadsByDate(threads) {
  const groups = {
    Pinned: [],
    Today: [],
    Yesterday: [],
    'Previous 7 Days': [],
    'Previous 30 Days': [],
    Older: [],
  };

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  const startOf7Days = new Date(startOfToday);
  startOf7Days.setDate(startOf7Days.getDate() - 7);
  const startOf30Days = new Date(startOfToday);
  startOf30Days.setDate(startOf30Days.getDate() - 30);

  for (const t of threads) {
    if (t.pinned) {
      groups.Pinned.push(t);
      continue;
    }

    const d = new Date(t.updatedAt || t.createdAt);
    if (isNaN(d.getTime())) {
      groups.Older.push(t);
    } else if (d >= startOfToday) {
      groups.Today.push(t);
    } else if (d >= startOfYesterday) {
      groups.Yesterday.push(t);
    } else if (d >= startOf7Days) {
      groups['Previous 7 Days'].push(t);
    } else if (d >= startOf30Days) {
      groups['Previous 30 Days'].push(t);
    } else {
      groups.Older.push(t);
    }
  }

  return Object.entries(groups).filter(([, items]) => items.length > 0);
}

export default function HistoryDrawer({
  isOpen,
  onClose,
  threads = [],
  searchResults = null,
  searching = false,
  loading = false,
  selectedId = null,
  onSelect,
  onSearch,
  onRename,
  onTogglePin,
  onDelete,
  onClear,
  onNewChat,
  activeTab = 'qa',
  setActiveTab,
}) {
  const { user, isAdmin, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { canInstall, promptInstall } = usePwaInstall();
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [modeFilter, setModeFilter] = useState('ALL');
  const [confirmClear, setConfirmClear] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = Number(localStorage.getItem('sb_sidebar_width'));
    return saved >= 220 && saved <= 480 ? saved : 288;
  });
  const [isResizing, setIsResizing] = useState(false);
  const widthRef = useRef(sidebarWidth);

  useEffect(() => {
    widthRef.current = sidebarWidth;
  }, [sidebarWidth]);

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e) => {
      const nextWidth = Math.min(480, Math.max(220, e.clientX));
      setSidebarWidth(nextWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      localStorage.setItem('sb_sidebar_width', String(widthRef.current));
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };

    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  const handleSearchChange = (val) => {
    setSearchTerm(val);
    if (onSearch) {
      onSearch(val);
    }
  };

  const isFullTextSearching = searchTerm.trim().length >= 2 && searchResults !== null;

  const filteredThreads = useMemo(() => {
    let base = threads;
    if (isFullTextSearching) {
      base = searchResults;
    } else if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      base = threads.filter((t) => (t.title || '').toLowerCase().includes(term));
    }

    if (modeFilter === 'ALL') return base;
    if (modeFilter === 'ONLINE') {
      return base.filter((t) => (t.mode || 'OFFLINE').toUpperCase() === 'ONLINE');
    }
    return base.filter((t) => (t.mode || 'OFFLINE').toUpperCase() !== 'ONLINE');
  }, [threads, searchResults, isFullTextSearching, searchTerm, modeFilter]);

  const grouped = useMemo(
    () => (isFullTextSearching ? [['Search Results', filteredThreads]] : groupThreadsByDate(filteredThreads)),
    [filteredThreads, isFullTextSearching]
  );

  const startRename = (e, thread) => {
    e.stopPropagation();
    setEditingId(thread.id);
    setEditTitle(thread.title || '');
  };

  const submitRename = (e, id) => {
    if (e) e.stopPropagation();
    const trimmed = editTitle.trim();
    if (trimmed && onRename) {
      onRename(id, trimmed);
    }
    setEditingId(null);
    setEditTitle('');
  };

  const cancelRename = (e) => {
    if (e) e.stopPropagation();
    setEditingId(null);
    setEditTitle('');
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      {/* ChatGPT-style Resizable Left Sidebar */}
      <aside
        style={{ width: `${sidebarWidth}px` }}
        className={`fixed inset-y-0 left-0 z-50 lg:static lg:z-20 max-w-[85vw] flex flex-col bg-slate-950/95 lg:bg-slate-900/80 border-r border-slate-800/90 backdrop-blur-md ${
          isResizing ? '' : 'transition-transform duration-200 ease-in-out'
        } h-full shrink-0 ${
          isOpen
            ? 'translate-x-0'
            : '-translate-x-full pointer-events-none lg:pointer-events-auto lg:hidden'
        }`}
      >
        {/* Mobile Sidebar Header (< md): Brand + Close */}
        <div className="flex md:hidden items-center justify-between gap-2 px-3 pt-3 pb-2 border-b border-slate-800/80 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 bg-blue-600/10 border border-blue-500/30 rounded-xl text-blue-400 shrink-0">
              <Brain className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-sm tracking-tight text-white truncate">
              Second Brain
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800 border border-transparent hover:border-slate-700/80 transition shrink-0"
            title="Close sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Top Bar: New Chat + Collapse (Desktop collapse button) */}
        <div className="p-3 border-b border-slate-800/80 flex items-center gap-2 shrink-0">
          <button
            onClick={() => {
              onNewChat();
              if (window.innerWidth < 1024) onClose();
            }}
            className="flex-1 flex items-center gap-2 px-3 py-2 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 hover:border-slate-600 text-slate-100 rounded-xl text-xs font-medium transition group"
          >
            <SquarePen className="w-4 h-4 text-blue-400" />
            <span>New chat</span>
          </button>

          <button
            onClick={onClose}
            className="hidden md:inline-flex p-2 rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800 border border-transparent hover:border-slate-700/80 transition"
            title="Close sidebar"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile View Navigation (< md) */}
        {setActiveTab && (
          <nav className="md:hidden px-3 pt-2.5 pb-1 space-y-1 border-b border-slate-800/80 shrink-0">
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
                    onClose();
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
        )}

        {/* Search Chats */}
        <div className="px-3 pt-3 pb-2 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search chats, answers & citations..."
              className="w-full bg-slate-950/80 border border-slate-800 rounded-lg pl-8 pr-7 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition"
            />
            {searchTerm && (
              <button
                onClick={() => handleSearchChange('')}
                className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-300"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Mode Filter Tabs */}
          <div className="flex items-center gap-1 mt-2 p-0.5 bg-slate-950/80 border border-slate-800/80 rounded-lg">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'ONLINE', label: 'Online' },
              { id: 'OFFLINE', label: 'Offline' },
            ].map((tab) => {
              const active = modeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setModeFilter(tab.id)}
                  className={`flex-1 py-1 rounded-md text-[11px] font-medium transition ${
                    active
                      ? tab.id === 'ONLINE'
                        ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                        : tab.id === 'OFFLINE'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-800 text-slate-100 border border-slate-700'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grouped Thread List */}
        <div className="flex-1 overflow-y-auto px-2 py-1 space-y-4">
          {(loading && threads.length === 0) || searching ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-500 text-xs gap-2">
              <Sparkles className="w-5 h-5 text-blue-400 animate-spin" />
              <span>{searching ? 'Searching answers & citations...' : 'Loading chats...'}</span>
            </div>
          ) : grouped.length === 0 || (isFullTextSearching && filteredThreads.length === 0) ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500 text-xs px-4">
              {searchTerm ? (
                <>
                  <Search className="w-6 h-6 text-slate-600 mb-2" />
                  <p>No chats match "{searchTerm}"</p>
                </>
              ) : (
                <>
                  <MessageSquare className="w-7 h-7 text-slate-600 mb-2" />
                  <p className="font-medium text-slate-400">No conversations yet</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Start a new chat to ask questions from your PDFs.
                  </p>
                </>
              )}
            </div>
          ) : (
            grouped.map(([groupLabel, items]) => (
              <div key={groupLabel} className="space-y-0.5">
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  {groupLabel === 'Pinned' && <Pin className="w-2.5 h-2.5 text-amber-400" />}
                  <span>{groupLabel}</span>
                </div>

                {items.map((thread) => {
                  const isSelected = selectedId === thread.id;
                  const isEditing = editingId === thread.id;

                  return (
                    <div
                      key={thread.id}
                      onClick={() => {
                        if (!isEditing) {
                          onSelect(thread);
                          if (window.innerWidth < 1024) onClose();
                        }
                      }}
                      className={`group relative flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition ${
                        isSelected
                          ? 'bg-blue-50 text-slate-900 border border-blue-200 dark:bg-slate-800/90 dark:text-white dark:border-transparent'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/50 dark:hover:text-white'
                      }`}
                    >
                      <MessageSquare
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-400'
                        }`}
                      />

                      {isEditing ? (
                        <div
                          className="flex-1 flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') submitRename(e, thread.id);
                              if (e.key === 'Escape') cancelRename(e);
                            }}
                            className="w-full bg-slate-950 border border-blue-500 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none"
                          />
                          <button
                            onClick={(e) => submitRename(e, thread.id)}
                            className="p-1 text-emerald-400 hover:bg-emerald-500/10 rounded"
                            title="Save"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            onClick={cancelRename}
                            className="p-1 text-slate-400 hover:bg-slate-700 rounded"
                            title="Cancel"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-normal leading-snug">
                                {thread.title && thread.title !== 'New Chat'
                                  ? thread.title
                                  : 'Untitled conversation'}
                              </span>
                              {thread.mode === 'ONLINE' ? (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.2 bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 rounded text-[9px] shrink-0"
                                  title="Online ChatGPT mode"
                                >
                                  <Globe className="w-2.5 h-2.5" />
                                  <span>Online</span>
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.2 bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 rounded text-[9px] shrink-0"
                                  title="Offline PDF RAG mode"
                                >
                                  <WifiOff className="w-2.5 h-2.5" />
                                  <span>Offline</span>
                                </span>
                              )}
                              {thread.matchSource && thread.matchSource !== 'title' && (
                                <span className="px-1 py-0.2 bg-blue-500/15 text-blue-300 border border-blue-500/30 rounded text-[9px] uppercase shrink-0">
                                  {thread.matchSource}
                                </span>
                              )}
                            </div>
                            {thread.matchSnippet && thread.matchSource !== 'title' && (
                              <p className="text-[10px] text-slate-400 line-clamp-2 mt-0.5 leading-tight">
                                {thread.matchSnippet}
                              </p>
                            )}
                          </div>

                          {thread.messageCount > 1 && (
                            <span className="text-[10px] font-mono text-slate-500 group-hover:hidden shrink-0">
                              {thread.messageCount}
                            </span>
                          )}

                          {/* Hover / Selected Actions */}
                          <div
                            className={`flex items-center gap-0.5 shrink-0 ${isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                              } transition-opacity`}
                          >
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onTogglePin(thread);
                              }}
                              className={`p-1 rounded transition ${thread.pinned
                                ? 'text-amber-400 hover:bg-amber-500/10'
                                : 'text-slate-400 hover:text-amber-300 hover:bg-slate-700/70'
                                }`}
                              title={thread.pinned ? 'Unpin chat' : 'Pin chat'}
                            >
                              {thread.pinned ? (
                                <PinOff className="w-3 h-3" />
                              ) : (
                                <Pin className="w-3 h-3" />
                              )}
                            </button>

                            <button
                              onClick={(e) => startRename(e, thread)}
                              className="p-1 text-slate-400 hover:text-blue-300 hover:bg-slate-700/70 rounded transition"
                              title="Rename chat"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onDelete(thread.id);
                              }}
                              className="p-1 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded transition"
                              title="Delete chat"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Bottom Bar: Clear All Chats */}
        {threads.length > 0 && (
          <div className="p-3 border-t border-slate-800/80 bg-slate-950/40 shrink-0">
            {confirmClear ? (
              <div className="flex items-center justify-between gap-2 p-2 bg-red-500/10 border border-red-500/30 rounded-xl text-xs">
                <div className="flex items-center gap-1.5 text-red-400 text-[11px]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Clear all chats?</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      onClear();
                      setConfirmClear(false);
                    }}
                    className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white rounded-md text-[10px] font-semibold transition"
                  >
                    Yes
                  </button>
                  <button
                    onClick={() => setConfirmClear(false)}
                    className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-md text-[10px] transition"
                  >
                    No
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setConfirmClear(true)}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 text-[11px] text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear all chats</span>
              </button>
            )}
          </div>
        )}
        {/* Mobile Sidebar Footer (< md): Install App, Profile, Theme Toggle, Logout */}
        {user && (
          <div className="md:hidden border-t border-slate-800/80 bg-slate-950/70 shrink-0">
            {canInstall && (
              <div className="px-2.5 pt-2">
                <button
                  type="button"
                  onClick={promptInstall}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 text-xs font-medium transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install App</span>
                </button>
              </div>
            )}
            <div className="flex items-center justify-between gap-2 p-2.5">
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition"
                title="View & edit profile"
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
          </div>
        )}

        {/* Drag-to-resize Handle (Desktop) */}
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            setIsResizing(true);
          }}
          onDoubleClick={() => {
            setSidebarWidth(288);
            localStorage.setItem('sb_sidebar_width', '288');
          }}
          className={`hidden lg:block absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize transition-colors z-20 ${
            isResizing ? 'bg-blue-500/70' : 'hover:bg-blue-500/40'
          }`}
          title="Drag to resize sidebar (double-click to reset)"
        />
      </aside>

      <ProfileModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}
