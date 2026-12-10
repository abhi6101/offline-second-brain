import React, { useState, useEffect } from 'react';
import {
  Brain,
  ArrowRight,
  Cpu,
  Sparkles,
  Cloud,
  Search,
  HardDrive,
  FileScan,
  Quote,
  History,
  Activity,
  ShieldCheck,
  Zap,
  CheckCircle2,
  Menu,
  X,
  Database,
  Laptop,
  FileText,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_BASE_URL } from '../services/api';
import AntigravityCanvas from './AntigravityCanvas';

const MODE_META = {
  offline: {
    id: 'offline',
    label: 'Offline (Local Ollama)',
    shortLabel: 'Offline',
    badge: '100% Air-Gapped · Local Ollama',
    latency: '1.4s local',
    model: 'qwen2.5:3b + nomic-embed-text',
    accentBg: 'bg-[#10B981]/10 border-[#10B981]/30 text-[#047857]',
    dotColor: 'bg-[#10B981]',
    modeNote: 'Answered strictly from local embeddings & Ollama on your machine.',
  },
  auto: {
    id: 'auto',
    label: 'Auto (Smart Hybrid)',
    shortLabel: 'Auto',
    badge: 'Offline-First · Smart Cloud Fallback',
    latency: '1.6s hybrid',
    model: 'Local Ollama → Cloud Fallback',
    accentBg: 'bg-[#4285F4]/10 border-[#4285F4]/30 text-[#1D4ED8]',
    dotColor: 'bg-[#4285F4]',
    modeNote: 'Checked local & server notes first; enriched only gaps via cloud.',
  },
  online: {
    id: 'online',
    label: 'Online (Cloud)',
    shortLabel: 'Online',
    badge: 'User API Key · Cloud Vision & LLM',
    latency: '0.7s cloud',
    model: 'OpenAI-Compatible Endpoint',
    accentBg: 'bg-[#8B5CF6]/10 border-[#8B5CF6]/30 text-[#6D28D9]',
    dotColor: 'bg-[#8B5CF6]',
    modeNote: 'Synthesized via your configured cloud API key with retrieved context.',
  },
};

const SAMPLE_PROMPTS = [
  {
    id: 'resume',
    label: 'Resume & RAG Architecture',
    question: 'Summarize Abhi’s core backend & AI project experience from his resume.',
    answers: {
      offline:
        'Abhi built an Offline-First Hybrid RAG Second Brain using Spring Boot 3, React, MySQL/TiDB, and local Ollama models (qwen2.5:3b & nomic-embed-text). The system supports multi-user JWT isolation, sequential handwritten PDF OCR, and unified retrieval across Browser IndexedDB and Server Vault.',
      auto:
        'Checked local & server notes first: Abhi engineered an Offline-First Hybrid RAG Second Brain with Spring Boot 3, React, and Ollama. Auto mode also verified his deployment stack—Dockerized Render backend paired with TiDB Cloud MySQL and browser IndexedDB persistence.',
      online:
        '• Full-Stack RAG Architecture: Spring Boot 3 REST + SSE streaming backend with React + Vite frontend.\n• Retrieval Engine: Hybrid cosine similarity (nomic-embed-text) + lexical keyword matching.\n• Storage & Auth: JWT-isolated MySQL/TiDB server vault + unlimited client-side IndexedDB.',
    },
    citations: [
      {
        id: 'cit-1',
        file: 'AbhiJainResume.pdf',
        page: 'p.1',
        storage: 'Server',
        score: '0.89',
        excerpt:
          'Projects — Offline Second Brain (Spring Boot, React, Ollama, MySQL): Built a hybrid RAG study workspace with grounded page-level citations, sequential OCR ingestion, and JWT multi-user isolation.',
      },
      {
        id: 'cit-2',
        file: 'Architecture_Notes.pdf',
        page: 'p.3',
        storage: 'Local',
        score: '0.82',
        excerpt:
          'Vector Retrieval Pipeline: Combines normalized nomic-embed-text embeddings with keyword overlap boosting across both IndexedDB local chunks and server-persisted PDF pages.',
      },
    ],
  },
  {
    id: 'tafl',
    label: 'TAFL Handwritten Notes',
    question: 'How does TAFL Unit 1 define DFA acceptance for an input string?',
    answers: {
      offline:
        'According to your handwritten TAFL Unit 1 notes, a Deterministic Finite Automaton (DFA) M = (Q, Σ, δ, q₀, F) accepts an input string w if starting from the initial state q₀ and following the extended transition function δ*(q₀, w), the machine halts in an accepting state belonging to F.',
      auto:
        'Grounded in your local handwritten TAFL Unit 1 PDF: a DFA accepts string w iff δ*(q₀, w) ∈ F. Since every state has exactly one transition per alphabet symbol in Σ, acceptance is deterministic in O(|w|) steps without backtracking.',
      online:
        'From TAFL_Handwritten_Unit1.pdf (p.4): A DFA M = (Q, Σ, δ, q₀, F) accepts w ∈ Σ* when the computation path starting at q₀ ends at some state q ∈ F. Unlike NFAs, no epsilon transitions or branching paths exist.',
    },
    citations: [
      {
        id: 'cit-3',
        file: 'TAFL_Handwritten_Unit1.pdf',
        page: 'p.4',
        storage: 'Local',
        score: '0.91',
        excerpt:
          'Definition (DFA Acceptance): Let M = (Q, Sigma, delta, q0, F). A string w is accepted by M if delta*(q0, w) is in F (set of final/accepting states).',
      },
      {
        id: 'cit-4',
        file: 'Automata_QuickSheet.pdf',
        page: 'p.1',
        storage: 'Server',
        score: '0.78',
        excerpt:
          'Key Difference: DFA has exactly one outgoing transition per symbol from each state; time complexity to check membership is linear O(n).',
      },
    ],
  },
  {
    id: 'storage',
    label: 'Dual Storage Behavior',
    question: 'How do Browser IndexedDB and Server Vault work together when asking questions?',
    answers: {
      offline:
        'Both storages are queried together in one unified retrieval pass. Unlimited PDFs stored in your browser IndexedDB stay strictly on your device, while up to 2 active Server Vault documents are persisted in the database (with automatic 7-day server cleanup).',
      auto:
        'Your chat automatically merges matching chunks from both Browser IndexedDB (Local badge) and Server Vault (Server badge). Reopening the app restores your server threads from MySQL/TiDB and reloads your local IndexedDB files automatically.',
      online:
        'Unified Dual-Storage RAG merges top-K chunks from IndexedDB (client-side, unlimited, zero expiry) and Server Vault (cloud-synced, 2-doc cap, 7-day TTL), returning clearly badged Server vs Local citations for every answer.',
    },
    citations: [
      {
        id: 'cit-5',
        file: 'Dual_Storage_Spec.pdf',
        page: 'p.2',
        storage: 'Server',
        score: '0.93',
        excerpt:
          'Server Vault supports up to 2 active documents per user with 7-day automatic cleanup. Browser IndexedDB stores unlimited local documents without server storage limits.',
      },
      {
        id: 'cit-6',
        file: 'Local_Session_Guide.pdf',
        page: 'p.1',
        storage: 'Local',
        score: '0.85',
        excerpt:
          'On reopen, chat history and server documents hydrate from /api endpoints while local PDFs and embeddings restore directly from browser IndexedDB.',
      },
    ],
  },
];

export default function LandingPage({ onNavigate }) {
  const { isAuthenticated, token } = useAuth();
  const [selectedMode, setSelectedMode] = useState('offline');
  const [selectedPromptId, setSelectedPromptId] = useState('resume');
  const [activeCitationId, setActiveCitationId] = useState('cit-1');
  const [isAnimatingPreview, setIsAnimatingPreview] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [healthStatus, setHealthStatus] = useState('checking'); // 'checking' | 'online' | 'standby'

  const hasValidToken = isAuthenticated || Boolean(token || localStorage.getItem('token'));
  const activeModeMeta = MODE_META[selectedMode];
  const activePrompt = SAMPLE_PROMPTS.find((p) => p.id === selectedPromptId) || SAMPLE_PROMPTS[0];
  const activeCitation =
    activePrompt.citations.find((c) => c.id === activeCitationId) || activePrompt.citations[0];

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);

    fetch(`${API_BASE_URL}/api/health`, { signal: controller.signal })
      .then((res) => {
        if (res.ok) {
          setHealthStatus('online');
        } else {
          setHealthStatus('standby');
        }
      })
      .catch(() => {
        setHealthStatus('standby');
      })
      .finally(() => {
        clearTimeout(timer);
      });

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const triggerPreviewTransition = (nextMode, nextPromptId) => {
    setIsAnimatingPreview(true);
    if (nextMode) setSelectedMode(nextMode);
    if (nextPromptId) {
      setSelectedPromptId(nextPromptId);
      const nextPrompt = SAMPLE_PROMPTS.find((p) => p.id === nextPromptId);
      if (nextPrompt?.citations?.[0]) {
        setActiveCitationId(nextPrompt.citations[0].id);
      }
    }
    window.setTimeout(() => setIsAnimatingPreview(false), 180);
  };

  const handleNavClick = (e, targetId) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const healthBadge =
    healthStatus === 'online'
      ? { dot: 'bg-[#10B981]', text: 'API Online', style: 'text-[#047857] bg-[#10B981]/10 border-[#10B981]/25' }
      : healthStatus === 'checking'
      ? { dot: 'bg-[#F59E0B] animate-pulse', text: 'Checking API', style: 'text-[#B45309] bg-[#F59E0B]/10 border-[#F59E0B]/25' }
      : { dot: 'bg-[#94A3B8]', text: 'API Standby', style: 'text-[#334155] bg-[#F8FAFC] border-[#E2E8F0]' };

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0F172A] antialiased selection:bg-[#4285F4] selection:text-[#FFFFFF]">
      {/* Section 1: Sticky Glass Navbar */}
      <header className="sticky top-0 z-50 border-b border-[#E2E8F0]/80 bg-[#FFFFFF]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex items-center gap-2.5 group"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#4285F4] shadow-xs transition-transform duration-200 group-hover:scale-105">
                <Brain className="h-5 w-5" />
              </div>
              <span className="font-display text-base font-bold tracking-tight text-[#0F172A]">
                Second Brain
              </span>
            </a>

            <span
              title="Live backend /api/health status"
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${healthBadge.style}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${healthBadge.dot}`} />
              <span>{healthBadge.text}</span>
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#334155]">
            <a
              href="#features"
              onClick={(e) => handleNavClick(e, 'features')}
              className="hover:text-[#0F172A] transition-colors"
            >
              Features
            </a>
            <a
              href="#modes"
              onClick={(e) => handleNavClick(e, 'modes')}
              className="hover:text-[#0F172A] transition-colors"
            >
              Modes
            </a>
            <a
              href="#storage"
              onClick={(e) => handleNavClick(e, 'storage')}
              className="hover:text-[#0F172A] transition-colors"
            >
              Dual Storage
            </a>
            <a
              href="#how-it-works"
              onClick={(e) => handleNavClick(e, 'how-it-works')}
              className="hover:text-[#0F172A] transition-colors"
            >
              How It Works
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate(hasValidToken ? '/app' : '/login')}
              className="inline-flex items-center gap-2 rounded-full bg-[#0F172A] px-4 py-2 text-xs sm:text-sm font-semibold text-[#FFFFFF] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#1E293B] hover:shadow-md"
            >
              <span>{hasValidToken ? 'Open Workspace' : 'Get Started'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="inline-flex md:hidden items-center justify-center rounded-lg border border-[#E2E8F0] p-2 text-[#334155] hover:bg-[#F8FAFC]"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E2E8F0] bg-[#FFFFFF] px-4 py-3 space-y-2 text-sm font-medium text-[#334155]">
            <a
              href="#features"
              onClick={(e) => handleNavClick(e, 'features')}
              className="block py-1.5 hover:text-[#0F172A]"
            >
              Features
            </a>
            <a
              href="#modes"
              onClick={(e) => handleNavClick(e, 'modes')}
              className="block py-1.5 hover:text-[#0F172A]"
            >
              Modes
            </a>
            <a
              href="#storage"
              onClick={(e) => handleNavClick(e, 'storage')}
              className="block py-1.5 hover:text-[#0F172A]"
            >
              Dual Storage
            </a>
            <a
              href="#how-it-works"
              onClick={(e) => handleNavClick(e, 'how-it-works')}
              className="block py-1.5 hover:text-[#0F172A]"
            >
              How It Works
            </a>
          </div>
        )}
      </header>

      {/* Section 2: Antigravity Floating-Particle Hero */}
      <section
        id="top"
        className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden border-b border-[#E2E8F0] bg-[#FFFFFF]"
      >
        <AntigravityCanvas />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.9)_0%,rgba(255,255,255,0.48)_55%,rgba(248,250,252,0.84)_100%)]"
        />

        <div className="relative z-10 mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-24">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-1.5 font-mono text-[11px] font-semibold tracking-wider text-[#334155] shadow-xs">
            <span className="h-2 w-2 rounded-full bg-[#10B981] animate-pulse" />
            <span>OFFLINE-FIRST HYBRID RAG WORKSPACE</span>
          </div>

          <h1 className="font-display text-4xl font-extrabold tracking-tight text-[#0F172A] sm:text-6xl lg:text-[64px] lg:leading-[1.08]">
            Your study notes, grounded.
            <br />
            <span className="bg-gradient-to-r from-[#4285F4] via-[#8B5CF6] to-[#10B981] bg-clip-text text-transparent">
              Zero cloud lock-in.
            </span>
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#334155] sm:text-lg">
            Upload typed PDFs, scanned handouts, and handwritten pages. Query across your browser
            IndexedDB and server vault with local Ollama models, smart online fallback, and
            clickable page-level citations.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="inline-flex items-center gap-2 rounded-full bg-[#4285F4] px-7 py-3.5 text-sm font-semibold text-[#FFFFFF] shadow-md shadow-[#4285F4]/25 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#3367D6] hover:shadow-lg"
            >
              <span>Launch Second Brain</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <a
              href="#modes"
              onClick={(e) => handleNavClick(e, 'modes')}
              className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#FFFFFF] px-7 py-3.5 text-sm font-semibold text-[#0F172A] shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#CBD5E1] hover:bg-[#F8FAFC]"
            >
              <span>Try Interactive Preview</span>
            </a>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 font-mono text-xs text-[#334155]">
            <span className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1">
              Ollama qwen2.5:3b
            </span>
            <span className="text-[#CBD5E1]">·</span>
            <span className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1">
              nomic-embed-text
            </span>
            <span className="text-[#CBD5E1]">·</span>
            <span className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1">
              Hybrid RAG
            </span>
            <span className="text-[#CBD5E1]">·</span>
            <span className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1">
              IndexedDB + Cloud
            </span>
          </div>
        </div>
      </section>

      {/* Section 3: Interactive Sample RAG Preview & Mode Switcher */}
      <section id="modes" className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-16 sm:py-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[#4285F4]">
              Interactive RAG Preview · No Login Required
            </span>
            <h2 className="font-display mt-3 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
              Test how grounded answers &amp; modes behave.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#334155]">
              Pick a sample prompt and switch between Offline, Auto, and Online modes to inspect
              live latency, privacy, and clickable Server vs Local citations.
            </p>
          </div>

          {/* 3-Tab Mode Selector */}
          <div className="mt-9 flex justify-center">
            <div className="inline-flex flex-wrap justify-center gap-2 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-1.5 shadow-xs">
              <button
                type="button"
                onClick={() => triggerPreviewTransition('offline', null)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                  selectedMode === 'offline'
                    ? 'bg-[#10B981]/12 text-[#047857] ring-1 ring-[#10B981]/30'
                    : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <Cpu className="h-4 w-4 text-[#10B981]" />
                <span>Offline (Local Ollama)</span>
              </button>

              <button
                type="button"
                onClick={() => triggerPreviewTransition('auto', null)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                  selectedMode === 'auto'
                    ? 'bg-[#4285F4]/12 text-[#1D4ED8] ring-1 ring-[#4285F4]/30'
                    : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <Sparkles className="h-4 w-4 text-[#4285F4]" />
                <span>Auto (Smart Hybrid)</span>
              </button>

              <button
                type="button"
                onClick={() => triggerPreviewTransition('online', null)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                  selectedMode === 'online'
                    ? 'bg-[#8B5CF6]/12 text-[#6D28D9] ring-1 ring-[#8B5CF6]/30'
                    : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <Cloud className="h-4 w-4 text-[#8B5CF6]" />
                <span>Online (Cloud)</span>
              </button>
            </div>
          </div>

          {/* 3 Clickable Sample Study Prompts */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {SAMPLE_PROMPTS.map((prompt, index) => {
              const isActive = prompt.id === selectedPromptId;
              return (
                <button
                  key={prompt.id}
                  type="button"
                  onClick={() => triggerPreviewTransition(null, prompt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all ${
                    isActive
                      ? 'border-[#0F172A] bg-[#0F172A] text-[#FFFFFF] shadow-xs'
                      : 'border-[#E2E8F0] bg-[#FFFFFF] text-[#334155] hover:border-[#CBD5E1] hover:text-[#0F172A]'
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-75">0{index + 1}</span>
                  <span>{prompt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Interactive Grounded Q&A Preview Card */}
          <div className="spring-card mt-6 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-5 sm:p-8 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div className="flex items-center gap-2.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold ${activeModeMeta.accentBg}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${activeModeMeta.dotColor}`} />
                  {activeModeMeta.badge}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-[#334155]">
                <span className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1">
                  <Zap className="h-3 w-3 text-[#F59E0B]" />
                  {activeModeMeta.latency}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1">
                  <ShieldCheck className="h-3 w-3 text-[#10B981]" />
                  {activeModeMeta.model}
                </span>
              </div>
            </div>

            <div className="mt-6 space-y-5">
              {/* User Question */}
              <div className="flex justify-end">
                <div className="max-w-xl rounded-2xl rounded-tr-sm border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm font-medium text-[#0F172A]">
                  {activePrompt.question}
                </div>
              </div>

              {/* Assistant Grounded Answer */}
              <div
                className={`flex items-start gap-3 transition-all duration-200 ${
                  isAnimatingPreview ? 'opacity-40 translate-y-1' : 'opacity-100 translate-y-0'
                }`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#4285F4]">
                  <Brain className="h-4 w-4" />
                </div>
                <div className="flex-1 space-y-4">
                  <div>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-[#0F172A]">
                      {activePrompt.answers[selectedMode]}
                    </p>
                    <p className="mt-2 font-mono text-[11px] text-[#334155]">
                      {activeModeMeta.modeNote}
                    </p>
                  </div>

                  {/* Clickable Citation Badges with Storage Type + Score */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#334155]">
                      Sources (click to inspect):
                    </span>
                    {activePrompt.citations.map((cit) => {
                      const isSelected = activeCitation?.id === cit.id;
                      const isServer = cit.storage === 'Server';
                      return (
                        <button
                          key={cit.id}
                          type="button"
                          onClick={() => setActiveCitationId(cit.id)}
                          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] font-medium transition-all ${
                            isSelected
                              ? 'border-[#4285F4] bg-[#4285F4]/10 text-[#0F172A] shadow-xs'
                              : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:border-[#4285F4]/50'
                          }`}
                        >
                          <Quote className="h-3 w-3 text-[#4285F4]" />
                          <span>
                            {cit.file} · {cit.page}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              isServer
                                ? 'bg-[#8B5CF6]/12 text-[#6D28D9]'
                                : 'bg-[#10B981]/12 text-[#047857]'
                            }`}
                          >
                            {isServer ? (
                              <Database className="h-2.5 w-2.5" />
                            ) : (
                              <Laptop className="h-2.5 w-2.5" />
                            )}
                            {cit.storage}
                          </span>
                          <span className="text-[#4285F4] font-semibold">{cit.score}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Inline Inspected Citation Drawer */}
                  {activeCitation && (
                    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                        <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#0F172A]">
                          <FileText className="h-3.5 w-3.5 text-[#4285F4]" />
                          {activeCitation.file} · {activeCitation.page}
                        </span>
                        <span className="font-mono text-[11px] text-[#334155]">
                          {activeCitation.storage} Vault · Similarity {activeCitation.score}
                        </span>
                      </div>
                      <p className="mt-2 leading-relaxed text-[#334155]">
                        “{activeCitation.excerpt}”
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: 6-Card Bento Grid Defining All App Features */}
      <section id="features" className="border-b border-[#E2E8F0] bg-[#FFFFFF] py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[#8B5CF6]">
              Everything Inside The Vault
            </span>
            <h2 className="font-display mt-3 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
              Engineered for real college notes, not toy demos.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#334155]">
              Every component is built to stay responsive on an 8 GB laptop while giving you full
              transparency into retrieval, storage, and citations.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-6">
            {/* Card 1: Hybrid Vector + Keyword Search */}
            <div className="spring-card md:col-span-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 sm:p-7 hover:border-[#4285F4]/40 hover:shadow-md">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-[#4285F4]">
                  <Search className="h-5 w-5" />
                </div>
                <span className="font-mono text-[11px] font-medium text-[#1D4ED8] bg-[#4285F4]/10 px-2.5 py-1 rounded-full">
                  SEMANTIC + LEXICAL
                </span>
              </div>
              <h3 className="font-display mt-5 text-lg font-bold tracking-tight text-[#0F172A]">
                Hybrid Vector + Keyword Search
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                Combines dense <code className="text-[#0F172A]">nomic-embed-text</code> embeddings
                with exact keyword scoring across both your PDFs and past Q&amp;A threads so acronyms
                like TAFL, DFA, and SQL never get missed.
              </p>
            </div>

            {/* Card 2: Dual-Storage Vault (#storage) */}
            <div
              id="storage"
              className="spring-card md:col-span-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 sm:p-7 hover:border-[#10B981]/40 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-[#10B981]">
                  <HardDrive className="h-5 w-5" />
                </div>
                <span className="font-mono text-[11px] font-medium text-[#047857] bg-[#10B981]/10 px-2.5 py-1 rounded-full">
                  INDEXEDDB + CLOUD
                </span>
              </div>
              <h3 className="font-display mt-5 text-lg font-bold tracking-tight text-[#0F172A]">
                Dual-Storage Vault
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                Keep unlimited documents locally in browser{' '}
                <code className="text-[#0F172A]">IndexedDB</code> and up to 2 active docs in the
                Cloud Server Vault (with 7-day auto-cleanup). Query both sources together seamlessly.
              </p>
            </div>

            {/* Card 3: Sequential OCR & Multi-File Ingestion */}
            <div className="spring-card md:col-span-2 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 hover:border-[#F59E0B]/40 hover:shadow-md">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#F59E0B]">
                <FileScan className="h-5 w-5" />
              </div>
              <h3 className="font-display mt-5 text-base font-bold tracking-tight text-[#0F172A]">
                Sequential OCR &amp; Multi-File Ingestion
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                Queue multiple typed PDFs, scanned notes, or handwritten pages. Processed
                sequentially with Auto, Offline Vision (<code className="text-[#0F172A]">qwen2.5vl:3b</code>),
                or Online AI OCR—safe on 8 GB RAM with live cancel controls.
              </p>
            </div>

            {/* Card 4: Clickable Grounded Citations */}
            <div className="spring-card md:col-span-2 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 hover:border-[#4285F4]/40 hover:shadow-md">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#4285F4]">
                <Quote className="h-5 w-5" />
              </div>
              <h3 className="font-display mt-5 text-base font-bold tracking-tight text-[#0F172A]">
                Clickable Grounded Citations
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                Every grounded answer surfaces page-level source pills with similarity scores. Click
                any citation to inspect the exact extracted page text in seconds.
              </p>
            </div>

            {/* Card 5: Searchable Chat History & Filters */}
            <div className="spring-card md:col-span-2 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 hover:border-[#8B5CF6]/40 hover:shadow-md">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#8B5CF6]">
                <History className="h-5 w-5" />
              </div>
              <h3 className="font-display mt-5 text-base font-bold tracking-tight text-[#0F172A]">
                Searchable Chat History &amp; Filters
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                Instant sidebar search across questions, answers, and citations, paired with clean{' '}
                <code className="text-[#0F172A]">All / Online / Offline</code> thread filters and
                automatic session restore on reopen.
              </p>
            </div>

            {/* Card 6: Built-In Eval & Metrics */}
            <div className="spring-card md:col-span-6 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 sm:p-7 hover:border-[#10B981]/40 hover:shadow-md">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="max-w-2xl">
                  <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold text-[#047857] bg-[#10B981]/10 px-2.5 py-1 rounded-full">
                    <Activity className="h-3.5 w-3.5" />
                    <span>OBSERVABILITY &amp; HEALTH</span>
                  </div>
                  <h3 className="font-display mt-3 text-lg font-bold tracking-tight text-[#0F172A]">
                    Built-In Eval &amp; Metrics Dashboard
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#334155]">
                    Inspect retrieval latency, generation time, top similarity scores, chunk counts,
                    and live Ollama/database health from a dedicated telemetry tab.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2.5 font-mono text-xs shrink-0">
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-center">
                    <div className="text-[10px] text-[#334155]">TOP MATCH</div>
                    <div className="mt-0.5 font-bold text-[#10B981]">0.89</div>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-center">
                    <div className="text-[10px] text-[#334155]">CHUNKS</div>
                    <div className="mt-0.5 font-bold text-[#4285F4]">Top-5</div>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-center">
                    <div className="text-[10px] text-[#334155]">HEALTH</div>
                    <div className="mt-0.5 font-bold text-[#0F172A]">100%</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: 3-Step "How It Works" & Final CTA */}
      <section id="how-it-works" className="bg-[#F8FAFC] py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[#10B981]">
              How It Works
            </span>
            <h2 className="font-display mt-3 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
              From raw PDFs to verified answers in three steps.
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="spring-card rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#1D4ED8] bg-[#4285F4]/10 px-2.5 py-1 rounded-md">
                  STEP 01
                </span>
                <CheckCircle2 className="h-4 w-4 text-[#CBD5E1]" />
              </div>
              <h3 className="font-display mt-4 text-lg font-bold tracking-tight text-[#0F172A]">
                Upload &amp; Choose Storage
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                Drop PDFs or handwritten notes into unlimited Browser IndexedDB or your Server
                Vault. Sequential ingestion keeps memory usage steady.
              </p>
            </div>

            <div className="spring-card rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#6D28D9] bg-[#8B5CF6]/10 px-2.5 py-1 rounded-md">
                  STEP 02
                </span>
                <CheckCircle2 className="h-4 w-4 text-[#CBD5E1]" />
              </div>
              <h3 className="font-display mt-4 text-lg font-bold tracking-tight text-[#0F172A]">
                Ask Across Your Notes
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                Query in Offline, Auto, or Online mode across all selected PDFs and past chat
                threads without manual document juggling.
              </p>
            </div>

            <div className="spring-card rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[#047857] bg-[#10B981]/10 px-2.5 py-1 rounded-md">
                  STEP 03
                </span>
                <CheckCircle2 className="h-4 w-4 text-[#CBD5E1]" />
              </div>
              <h3 className="font-display mt-4 text-lg font-bold tracking-tight text-[#0F172A]">
                Verify Every Answer with Citations
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                Open any page-level citation pill to read the exact source chunk and similarity
                score behind every generated response.
              </p>
            </div>
          </div>

          {/* Bottom CTA Card */}
          <div className="mt-14 rounded-3xl border border-[#E2E8F0] bg-[#FFFFFF] p-8 sm:p-12 text-center shadow-sm">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Start studying with your own Second Brain
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm sm:text-base text-[#334155]">
              Sign in or create a local-isolated vault in seconds. Bring your own notes, run offline
              with Ollama, or connect your API key anytime.
            </p>
            <div className="mt-7 flex justify-center">
              <button
                type="button"
                onClick={() => onNavigate(hasValidToken ? '/app' : '/login')}
                className="inline-flex items-center gap-2 rounded-full bg-[#0F172A] px-7 py-3.5 text-sm font-semibold text-[#FFFFFF] shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#1E293B]"
              >
                <span>{hasValidToken ? 'Open Workspace' : 'Get Started Free'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="border-t border-[#E2E8F0] bg-[#FFFFFF] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-xs text-[#334155] sm:flex-row sm:px-6">
          <div className="flex flex-wrap items-center justify-center gap-2 font-medium text-[#0F172A]">
            <Brain className="h-4 w-4 text-[#4285F4]" />
            <span>Offline Second Brain</span>
            <span className="text-[#CBD5E1]">·</span>
            <span className="font-mono text-[11px] text-[#334155]">Local-First Hybrid RAG</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] ${healthBadge.style}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${healthBadge.dot}`} />
              <span>{healthBadge.text}</span>
            </span>
          </div>

          <div className="flex items-center gap-6">
            <a
              href="#features"
              onClick={(e) => handleNavClick(e, 'features')}
              className="hover:text-[#0F172A] transition-colors"
            >
              Features
            </a>
            <a
              href="#modes"
              onClick={(e) => handleNavClick(e, 'modes')}
              className="hover:text-[#0F172A] transition-colors"
            >
              Modes
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="hover:text-[#0F172A] transition-colors"
            >
              Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
