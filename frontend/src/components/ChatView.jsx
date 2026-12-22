import React, { useState, useEffect, useRef, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import api, { API_BASE_URL } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { getAllLocalDocuments, searchLocalChunks } from '../services/localDocStore';
import HistoryDrawer from './HistoryDrawer';
import QuizModal from './QuizModal';
import {
  Send,
  ThumbsUp,
  ThumbsDown,
  Zap,
  FileText,
  Search,
  Sparkles,
  BookOpen,
  Download,
  SlidersHorizontal,
  GraduationCap,
  ListFilter,
  CheckCircle,
  HelpCircle,
  RotateCcw,
  PanelLeft,
  MessageSquare,
  Square,
  Copy,
  Check,
  RefreshCw,
  Wifi,
  WifiOff,
  Globe,
  Eye,
  EyeOff,
  Pencil,
  Paperclip,
  X,
  Loader2,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  BrainCircuit,
  MoreHorizontal,
  Brain,
  ExternalLink,
  ChevronDown,
  Plus,
  SquarePen,
} from 'lucide-react';

const ONLINE_PROVIDER_PRESETS = [
  {
    id: 'gemini',
    label: 'Google AI Studio (Gemini)',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-3.5-flash-lite',
    keyUrl: 'https://aistudio.google.com',
    placeholder: 'Paste Gemini API key',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    url: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    keyUrl: 'https://platform.openai.com/api-keys',
    placeholder: 'sk-...',
  },
  {
    id: 'groq',
    label: 'Groq',
    url: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    keyUrl: 'https://console.groq.com/keys',
    placeholder: 'gsk_...',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    url: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
    keyUrl: 'https://openrouter.ai/keys',
    placeholder: 'sk-or-...',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    url: 'https://api.deepseek.com',
    model: 'deepseek-chat',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    placeholder: 'sk-...',
  },
  {
    id: 'together',
    label: 'Together AI',
    url: 'https://api.together.xyz/v1',
    model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    keyUrl: 'https://api.together.xyz/settings/api-keys',
    placeholder: 'Paste Together API key',
  },
  {
    id: 'custom',
    label: 'Custom / Compatible',
    url: '',
    model: '',
    keyUrl: '',
    placeholder: 'Paste API key',
  },
];

const STARTER_PROMPTS = [
  'Summarize key points',
  'Explain the architecture',
  'Generate 5 viva questions',
];

const MARKDOWN_COMPONENTS = {
  p: ({ children }) => <p className="leading-relaxed mb-2 last:mb-0">{children}</p>,
  strong: ({ children }) => (
    <strong className="font-semibold text-[#0F172A] dark:text-white">{children}</strong>
  ),
  ul: ({ children }) => <ul className="list-disc pl-5 space-y-1 my-1.5">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1 my-1.5">{children}</ol>,
  pre: ({ children }) => <>{children}</>,
  code: ({ inline, className, children, ...props }) => {
    const codeText = Array.isArray(children) ? children.join('') : String(children ?? '');
    const hasLanguage = Boolean(className && /language-/.test(className));
    const isInline = inline ?? (!hasLanguage && !codeText.includes('\n'));

    return isInline ? (
      <code
        className="inline px-1.5 py-0.5 mx-0.5 rounded bg-slate-200/80 dark:bg-slate-800/80 text-[#0F172A] dark:text-cyan-300 text-xs font-mono border border-slate-300/60 dark:border-slate-700/80"
        {...props}
      >
        {children}
      </code>
    ) : (
      <pre className="p-3 rounded-xl bg-slate-900 dark:bg-slate-950 text-slate-100 font-mono text-[11px] overflow-x-auto border border-slate-800 my-2">
        <code className={className} {...props}>
          {children}
        </code>
      </pre>
    );
  },
};

const formatModelLabel = (modelId) => {
  const raw = (modelId || '').trim();
  if (!raw) return 'Cloud AI';
  if (raw.toLowerCase() === 'gemini-3.5-flash-lite') return 'Gemini 3.5 Flash-Lite';
  if (raw.toLowerCase() === 'gemini-2.5-flash') return 'Gemini 2.5 Flash';
  return raw;
};

const stripInlineCitations = (text) =>
  (text || '')
    .replace(/\s*\[(?:File|Source|Earlier Chat):[^\]]*\]/gi, '')
    .replace(/[ \t]+\n/g, '\n')
    .trim();

const STUDY_MODES = [
  { id: 'STANDARD', label: 'Standard Q&A', desc: 'Balanced academic explanation' },
  { id: 'SUMMARY', label: 'Concise Summary', desc: 'Key bullet points & highlights' },
  { id: 'EXAM', label: 'Exam Q&A', desc: 'High-yield points & test traps' },
  { id: 'DEFINITIONS', label: 'Key Definitions', desc: 'Glossary terms & equations' },
];

export default function ChatView({ onInspectCitation, activeTab = 'qa', setActiveTab }) {
  const { user } = useAuth();
  const userScope = user?.id != null ? String(user.id) : (user?.username || 'anon');
  const scopedKey = (base) => `${base}_${userScope}`;

  // Offline (Strict PDF RAG) vs Auto (Offline-first -> Online fallback) vs Online (ChatGPT + Web) Mode
  const [aiMode, setAiMode] = useState(() => localStorage.getItem('aiMode') || 'AUTO');
  const isOnline = aiMode === 'ONLINE';
  const isAuto = aiMode === 'AUTO';
  const normalizedAiMode = isOnline ? 'online' : isAuto ? 'auto' : 'offline';

  const [useWebSearch, setUseWebSearch] = useState(() => localStorage.getItem(scopedKey('useWebSearch')) !== 'false');
  const [onlineBaseUrl, setOnlineBaseUrl] = useState(
    () => localStorage.getItem(scopedKey('onlineBaseUrl')) || 'https://generativelanguage.googleapis.com/v1beta/openai'
  );
  const [onlineModel, setOnlineModel] = useState(() => {
    const saved = localStorage.getItem(scopedKey('onlineModel'));
    if (!saved || saved === 'gemini-2.5-flash') {
      if (saved === 'gemini-2.5-flash') localStorage.setItem(scopedKey('onlineModel'), 'gemini-3.5-flash-lite');
      return 'gemini-3.5-flash-lite';
    }
    return saved;
  });
  const [onlineApiKey, setOnlineApiKey] = useState(() => localStorage.getItem(scopedKey('onlineApiKey')) || '');

  const buildDefaultSlots = useCallback(
    (fallbackBaseUrl, fallbackModel, fallbackKey) => [
      {
        id: 'slot-1',
        provider: 'Gemini',
        baseUrl: fallbackBaseUrl || 'https://generativelanguage.googleapis.com/v1beta/openai',
        model: fallbackModel || 'gemini-3.5-flash-lite',
        apiKey: fallbackKey || '',
        enabled: true,
      },
      {
        id: 'slot-2',
        provider: 'Groq',
        baseUrl: 'https://api.groq.com/openai/v1',
        model: 'llama-3.3-70b-versatile',
        apiKey: '',
        enabled: true,
      },
      {
        id: 'slot-3',
        provider: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        apiKey: '',
        enabled: true,
      },
    ],
    []
  );

  const loadStoredSlots = useCallback(() => {
    try {
      const raw = localStorage.getItem(scopedKey('onlineProviderSlots'));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.slice(0, 3).map((s, idx) => ({
            id: s.id || `slot-${idx + 1}`,
            provider: s.provider || 'Custom AI',
            baseUrl: s.baseUrl || '',
            model: s.model || '',
            apiKey: s.apiKey || '',
            enabled: s.enabled !== false,
          }));
        }
      }
    } catch {}
    return buildDefaultSlots(
      localStorage.getItem(scopedKey('onlineBaseUrl')),
      localStorage.getItem(scopedKey('onlineModel')),
      localStorage.getItem(scopedKey('onlineApiKey'))
    );
  }, [buildDefaultSlots, userScope]);

  const [providerSlots, setProviderSlots] = useState(() => loadStoredSlots());
  const [editingSlotIdx, setEditingSlotIdx] = useState(0);
  const [activeProviderChoice, setActiveProviderChoice] = useState(
    () => localStorage.getItem(scopedKey('onlineActiveChoice')) || 'auto'
  );
  const [providerMenuOpen, setProviderMenuOpen] = useState(false);
  const providerMenuRef = useRef(null);

  const configuredSlots = providerSlots.filter((s) => s.enabled !== false && (s.apiKey || '').trim());
  const selectedSlot =
    activeProviderChoice === 'auto'
      ? configuredSlots[0] || providerSlots[0]
      : providerSlots.find((s) => s.id === activeProviderChoice) || configuredSlots[0] || providerSlots[0];

  const effectiveOnlineModel = selectedSlot?.model || onlineModel;
  const effectiveOnlineBaseUrl = selectedSlot?.baseUrl || onlineBaseUrl;
  const effectiveOnlineApiKey = selectedSlot?.apiKey || onlineApiKey;

  const buildWelcomeText = useCallback(
    (modeValue) => {
      const modelLabel = formatModelLabel(effectiveOnlineModel);
      const hasApiKey = Boolean((effectiveOnlineApiKey || '').trim()) || configuredSlots.length > 0;
      if (modeValue === 'ONLINE') {
        return `### Welcome to Online Cloud Mode 🌐\n\nChatting directly with **${modelLabel}** (${
          hasApiKey
            ? activeProviderChoice === 'auto' && configuredSlots.length > 1
              ? `Auto Fallback across ${configuredSlots.length} providers`
              : 'using your saved API key'
            : 'free cloud fallback — add your own API key in **Online Setup** for higher limits'
        })${
          useWebSearch ? ' with **live web search** enabled' : ''
        }.\n\n*Tip: Select a saved note or attach a PDF, doc, or image below to research across your files and the live web. Attached content is sent to the active cloud provider.*`;
      }
      if (modeValue === 'AUTO') {
        return `### Welcome to Hybrid Auto Mode ✨\n\nQuestions check your **local PDF study notes** first via Ollama (\`qwen2.5:3b\`) with source citations, and automatically fall back to **${modelLabel}**${
          hasApiKey ? ' (using your saved API key)' : ' (cloud fallback)'
        }${useWebSearch ? ' + live web search' : ''} when your notes don't cover the topic.`;
      }
      return "### Welcome to your Offline Second Brain! 🎓\n\nAsk questions about your uploaded PDF study notes. Every answer is **strictly grounded** in your documents via local Ollama inference (`qwen2.5:3b`) with clickable source citations.\n\n*Tip: Choose a **Study Mode** below or select past notes from your **Study Notebook**!*";
    },
    [effectiveOnlineModel, effectiveOnlineApiKey, configuredSlots.length, activeProviderChoice, useWebSearch]
  );

  const [messages, setMessages] = useState(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text: buildWelcomeText(localStorage.getItem('aiMode') || 'AUTO'),
      citations: [],
      latency: null,
      studyMode: 'STANDARD',
    },
  ]);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        const nextText = buildWelcomeText(aiMode);
        if (prev[0].text === nextText) return prev;
        return [{ ...prev[0], text: nextText }];
      }
      return prev;
    });
  }, [aiMode, buildWelcomeText]);
  const [input, setInput] = useState(() => {
    try {
      return sessionStorage.getItem('sb_chat_draft') || '';
    } catch {
      return '';
    }
  });
  const undoStack = useRef([]);
  const redoStack = useRef([]);
  const lastSnapshotAt = useRef(0);
  const textareaRef = useRef(null);
  const [scope, setScope] = useState('');
  const [onlineDocScope, setOnlineDocScope] = useState('__NONE__');
  const [onlineAttachments, setOnlineAttachments] = useState([]);
  const [studyMode, setStudyMode] = useState('STANDARD');
  const [topK, setTopK] = useState(5);
  const [similarityThreshold, setSimilarityThreshold] = useState(0.40);
  const [showTuning, setShowTuning] = useState(false);
  const [localAiStatus, setLocalAiStatus] = useState('checking'); // 'checking' | 'online' | 'offline'
  const [recheckingLocalAi, setRecheckingLocalAi] = useState(false);
  const [ollamaUrl, setOllamaUrl] = useState(() =>
    (localStorage.getItem('sb_ollama_url') || import.meta.env.VITE_OLLAMA_URL || 'http://localhost:11434')
      .trim()
      .replace(/\/+$/, '')
  );
  const [ollamaTestStatus, setOllamaTestStatus] = useState(null);
  const [testingOllama, setTestingOllama] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-ai-mode', normalizedAiMode);
  }, [normalizedAiMode]);
  const [showOnlineSettings, setShowOnlineSettings] = useState(false);
  const [showOnlineApiKey, setShowOnlineApiKey] = useState(false);
  const [isEditingOnline, setIsEditingOnline] = useState(() => !localStorage.getItem(scopedKey('onlineApiKey')));
  const [forceCustomPreset, setForceCustomPreset] = useState(false);
  const [onlineSaved, setOnlineSaved] = useState(false);

  const currentEditSlot = providerSlots[editingSlotIdx] || providerSlots[0];
  const matchedOnlinePreset = ONLINE_PROVIDER_PRESETS.find(
    (p) =>
      p.id !== 'custom' &&
      ((currentEditSlot?.baseUrl || '').trim() === p.url ||
        (p.id === 'gemini' && (currentEditSlot?.baseUrl || '').trim() === 'https://generativelanguage.googleapis.com/v1beta'))
  );
  const activeOnlinePreset = forceCustomPreset
    ? ONLINE_PROVIDER_PRESETS[ONLINE_PROVIDER_PRESETS.length - 1]
    : matchedOnlinePreset || ONLINE_PROVIDER_PRESETS[ONLINE_PROVIDER_PRESETS.length - 1];

  useEffect(() => {
    const nextSlots = loadStoredSlots();
    setProviderSlots(nextSlots);
    const nextChoice = localStorage.getItem(scopedKey('onlineActiveChoice')) || 'auto';
    setActiveProviderChoice(nextChoice);
    const nextKey = localStorage.getItem(scopedKey('onlineApiKey')) || nextSlots[0]?.apiKey || '';
    setOnlineApiKey(nextKey);
    setOnlineBaseUrl(
      localStorage.getItem(scopedKey('onlineBaseUrl')) || nextSlots[0]?.baseUrl || 'https://generativelanguage.googleapis.com/v1beta/openai'
    );
    setOnlineModel(localStorage.getItem(scopedKey('onlineModel')) || nextSlots[0]?.model || 'gemini-3.5-flash-lite');
    setUseWebSearch(localStorage.getItem(scopedKey('useWebSearch')) !== 'false');
    setIsEditingOnline(!nextKey && !nextSlots.some((s) => (s.apiKey || '').trim()));
  }, [userScope, loadStoredSlots]);

  const [documents, setDocuments] = useState([]);
  const [threads, setThreads] = useState([]);
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [streamingActive, setStreamingActive] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadNotice, setUploadNotice] = useState(null);
  const [quizOpen, setQuizOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState(null);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileDocMenuOpen, setMobileDocMenuOpen] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [isCompactMobile, setIsCompactMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const onResize = () => setIsCompactMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const messagesContainerRef = useRef(null);
  const isAtBottomRef = useRef(true);
  const messagesEndRef = useRef(null);
  const searchTimerRef = useRef(null);
  const abortControllerRef = useRef(null);
  const pdfInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const toolsMenuRef = useRef(null);
  const toolsButtonRef = useRef(null);
  const [toolsMenuPos, setToolsMenuPos] = useState({ top: 0, left: 12 });

  useEffect(() => {
    if (!toolsMenuOpen && !providerMenuOpen && !mobileSheetOpen) return;
    const handleOutside = (e) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target)) {
        setToolsMenuOpen(false);
      }
      if (providerMenuRef.current && !providerMenuRef.current.contains(e.target)) {
        setProviderMenuOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
        setProviderMenuOpen(false);
        setMobileSheetOpen(false);
        setMobileDocMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [toolsMenuOpen, providerMenuOpen, mobileSheetOpen]);

  useEffect(() => {
    fetchDocuments();
    (async () => {
      const list = await fetchThreads();
      const savedThreadId = localStorage.getItem('sb_active_thread_id');
      if (savedThreadId && Array.isArray(list) && list.some((t) => t.id === savedThreadId)) {
        handleSelectThread({ id: savedThreadId });
      }
    })();
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore cleanup error
        }
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleVoice = () => {
    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (!SpeechRecognition) {
      setUploadNotice({
        type: 'error',
        text: 'Voice input is not supported in this browser. Try Chrome or Edge.',
      });
      return;
    }

    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;

    const baseInput = input ? input.trim() + ' ' : '';

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setInput(baseInput + transcript);
    };

    recognition.onerror = () => {
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleSpeak = (msg) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    if (speakingMsgId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanText = (msg.text || '')
      .replace(/```[\s\S]*?```/g, ' code block ')
      .replace(/[#*_`>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1.02;
    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);

    setSpeakingMsgId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleMessagesScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    isAtBottomRef.current = nearBottom;
    setShowScrollBottom(!nearBottom);
  };

  const scrollToBottomSmooth = () => {
    isAtBottomRef.current = true;
    setShowScrollBottom(false);
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el || !isAtBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (activeThreadId) {
      localStorage.setItem('sb_active_thread_id', activeThreadId);
    } else {
      localStorage.removeItem('sb_active_thread_id');
    }
  }, [activeThreadId]);

  const fetchDocuments = async () => {
    try {
      const [serverRes, localDocs] = await Promise.all([
        api.get('/documents').catch(() => ({ data: { documents: [] } })),
        getAllLocalDocuments(),
      ]);
      const serverDocs = (serverRes.data?.documents || []).map((d) => ({
        ...d,
        storageSide: d.storageSide || 'SERVER',
      }));
      setDocuments([...serverDocs, ...localDocs]);
    } catch (err) {
      console.error('Failed to load documents:', err);
    }
  };

  const fetchThreads = async () => {
    setHistoryLoading(true);
    try {
      const res = await api.get('/threads');
      const list = res.data.threads || [];
      setThreads(list);
      return list;
    } catch (err) {
      console.error('Failed to load chat threads:', err);
      return [];
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSearchThreads = (term) => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    const trimmed = term.trim();
    if (trimmed.length < 2) {
      setSearchResults(null);
      setSearching(false);
      return;
    }

    setSearching(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await api.get('/threads/search', { params: { q: trimmed } });
        setSearchResults(res.data.threads || []);
      } catch (err) {
        console.error('Failed to search threads:', err);
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 250);
  };

  const executeStreamQuery = async (query, modeToUse = studyMode) => {
    setLoading(true);
    setStreamingActive(false);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let streamedMsgId = null;

    const currentAttachments = [...onlineAttachments];
    try {
      const effectiveDocFilter = aiMode === 'ONLINE' ? onlineDocScope : (scope || null);
      let localContextChunks = [];
      if (effectiveDocFilter !== '__NONE__' && (!effectiveDocFilter || effectiveDocFilter.startsWith('local-'))) {
        localContextChunks = await searchLocalChunks(query, effectiveDocFilter, Number(topK));
      }

      const attachedTexts = currentAttachments
        .filter((a) => a.kind === 'text')
        .map((a) => ({ fileName: a.fileName, text: a.text }));
      const attachedImages = currentAttachments
        .filter((a) => a.kind === 'image')
        .map((a) => ({ fileName: a.fileName, mimeType: a.mimeType, dataUrl: a.dataUrl }));

      if (aiMode === 'ONLINE' && currentAttachments.length > 0) {
        setOnlineAttachments([]);
      }

      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/query/stream`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          query,
          threadId: activeThreadId || null,
          docFilter: effectiveDocFilter,
          studyMode: modeToUse,
          topK: Number(topK),
          similarityThreshold: Number(similarityThreshold),
          mode: aiMode,
          useWebSearch,
          onlineAutoFallback: activeProviderChoice === 'auto',
          onlineProviders:
            activeProviderChoice === 'auto'
              ? configuredSlots
              : selectedSlot && (selectedSlot.apiKey || '').trim()
              ? [selectedSlot]
              : [],
          onlineApiKey: effectiveOnlineApiKey || null,
          onlineBaseUrl: effectiveOnlineBaseUrl || null,
          onlineModel: effectiveOnlineModel || null,
          attachedTexts,
          attachedImages,
          localContextChunks,
        }),
      });

      if (!response.ok) {
        let errText = `HTTP ${response.status}`;
        try {
          const errJson = await response.json();
          errText = errJson.message || errText;
        } catch {}
        throw new Error(errText);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let currentEvent = 'message';
      let dataLines = [];

      const dispatchEvent = (evtName, rawData) => {
        if (!rawData) return;
        let payload;
        try {
          payload = JSON.parse(rawData);
        } catch {
          return;
        }

        if (evtName === 'meta') {
          streamedMsgId = payload.queryId;
          setStreamingActive(true);
          if (payload.threadId) {
            setActiveThreadId(payload.threadId);
          }
          fetchThreads();
          setMessages((prev) => [
            ...prev,
            {
              id: payload.queryId,
              role: 'assistant',
              text: '',
              citations: payload.citations || [],
              latency: null,
              refused: false,
              topSimilarityScore: payload.topSimilarityScore || 0,
              studyMode: payload.studyMode || modeToUse,
              mode: payload.mode || aiMode,
              resolvedMode: payload.resolvedMode || (payload.mode === 'ONLINE' ? 'ONLINE' : 'OFFLINE'),
              autoFallbackUsed: Boolean(payload.autoFallbackUsed),
              offlineNote: payload.offlineNote || null,
              onlineApiKeyConfigured: payload.onlineApiKeyConfigured !== false,
              feedback: 0,
              isStreaming: true,
            },
          ]);
        } else if (evtName === 'token' && streamedMsgId) {
          const chunkText = payload.text || '';
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamedMsgId ? { ...m, text: m.text + chunkText } : m
            )
          );
        } else if (evtName === 'done' && streamedMsgId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamedMsgId
                ? {
                    ...m,
                    isStreaming: false,
                    refused: payload.refused,
                    topSimilarityScore: payload.topSimilarityScore,
                    resolvedMode: payload.resolvedMode || m.resolvedMode,
                    autoFallbackUsed:
                      payload.autoFallbackUsed !== undefined
                        ? Boolean(payload.autoFallbackUsed)
                        : m.autoFallbackUsed,
                    offlineNote: payload.offlineNote || m.offlineNote,
                    onlineApiKeyConfigured:
                      payload.onlineApiKeyConfigured !== undefined
                        ? payload.onlineApiKeyConfigured
                        : m.onlineApiKeyConfigured,
                    usedProvider: payload.usedProvider || m.usedProvider,
                    usedModel: payload.usedModel || m.usedModel,
                    fallbackFrom: payload.fallbackFrom || m.fallbackFrom,
                    latency: {
                      retrievalMs: payload.retrievalMs,
                      generationMs: payload.generationMs,
                      totalLatencyMs: payload.totalLatencyMs,
                    },
                  }
                : m
            )
          );
          if (payload.threadId) {
            setActiveThreadId(payload.threadId);
          }
          fetchThreads();
        } else if (evtName === 'error') {
          if (streamedMsgId) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === streamedMsgId
                  ? {
                      ...m,
                      isStreaming: false,
                      text: m.text || `⚠️ **Error:** ${payload.message}`,
                    }
                  : m
              )
            );
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (line === '') {
            if (dataLines.length > 0) {
              dispatchEvent(currentEvent, dataLines.join('\n'));
              currentEvent = 'message';
              dataLines = [];
            }
          } else if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trimStart());
          }
        }
      }
      if (dataLines.length > 0) {
        dispatchEvent(currentEvent, dataLines.join('\n'));
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        if (streamedMsgId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamedMsgId
                ? {
                    ...m,
                    isStreaming: false,
                    stopped: true,
                  }
                : m
            )
          );
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: `stopped-${Date.now()}`,
              role: 'assistant',
              text: '',
              stopped: true,
              isStreaming: false,
              citations: [],
              latency: null,
            },
          ]);
        }
      } else {
        const errorMsg = {
          id: Date.now().toString(),
          role: 'assistant',
          text: `⚠️ **Error:** ${err.message || 'Failed to generate answer. Ensure local Ollama is running.'}`,
          citations: [],
          latency: null,
          isStreaming: false,
        };
        setMessages((prev) => [...prev, errorMsg]);
      }
    } finally {
      abortControllerRef.current = null;
      setMessages((prev) =>
        prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m))
      );
      setLoading(false);
      setStreamingActive(false);
    }
  };

  const checkLocalAiStatus = useCallback(async (isManual = false) => {
    if (isManual) {
      setRecheckingLocalAi(true);
    }
    try {
      const res = await api.get('/health', { timeout: 4500 });
      setLocalAiStatus(res.data?.ollama === 'HEALTHY' ? 'online' : 'offline');
    } catch {
      setLocalAiStatus('offline');
    } finally {
      if (isManual) {
        setRecheckingLocalAi(false);
      }
    }
  }, []);

  useEffect(() => {
    checkLocalAiStatus(false);
    const intervalId = window.setInterval(() => {
      checkLocalAiStatus(false);
    }, 30000);
    return () => window.clearInterval(intervalId);
  }, [checkLocalAiStatus]);

  const updateDraft = (val) => {
    setInput(val);
    try {
      if (val) {
        sessionStorage.setItem('sb_chat_draft', val);
      } else {
        sessionStorage.removeItem('sb_chat_draft');
      }
    } catch {
      // ignore storage error
    }
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input]);

  const handleInputChange = (e) => {
    const nextValue = e.target.value;
    const now = Date.now();
    const prevValue = input;
    const isWordBoundary =
      nextValue.endsWith(' ') ||
      nextValue.endsWith('\n') ||
      Math.abs(nextValue.length - prevValue.length) > 1 ||
      nextValue === '';

    if (
      undoStack.current.length === 0 ||
      now - lastSnapshotAt.current >= 500 ||
      isWordBoundary
    ) {
      if (undoStack.current[undoStack.current.length - 1] !== prevValue) {
        undoStack.current.push(prevValue);
        if (undoStack.current.length > 100) {
          undoStack.current.shift();
        }
      }
      lastSnapshotAt.current = now;
    }

    redoStack.current = [];
    updateDraft(nextValue);
  };

  const handleInputKeyDown = (e) => {
    const isMod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (isMod && !e.shiftKey && key === 'z') {
      e.preventDefault();
      if (undoStack.current.length > 0) {
        const previous = undoStack.current.pop();
        if (redoStack.current[redoStack.current.length - 1] !== input) {
          redoStack.current.push(input);
        }
        updateDraft(previous);
      }
      return;
    }

    if (isMod && (key === 'y' || (e.shiftKey && key === 'z'))) {
      e.preventDefault();
      if (redoStack.current.length > 0) {
        const next = redoStack.current.pop();
        if (undoStack.current[undoStack.current.length - 1] !== input) {
          undoStack.current.push(input);
        }
        updateDraft(next);
      }
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend(e);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const rawQuery = input.trim();
    const hasOnlineAttachments = aiMode === 'ONLINE' && onlineAttachments.length > 0;
    if ((!rawQuery && !hasOnlineAttachments) || loading) return;
    const query = rawQuery || 'Please analyze the attached file(s).';

    if (undoStack.current[undoStack.current.length - 1] !== input) {
      undoStack.current.push(input);
    }
    redoStack.current = [];
    isAtBottomRef.current = true;
    setShowScrollBottom(false);

    const attachmentLabel = hasOnlineAttachments
      ? `\n\n[Attached: ${onlineAttachments.map((a) => a.fileName).join(', ')}]`
      : '';

    const userMsg = {
      id: 'user-' + Date.now().toString(),
      role: 'user',
      text: query + attachmentLabel,
      studyMode,
    };

    setMessages((prev) => [...prev, userMsg]);
    updateDraft('');
    await executeStreamQuery(query, studyMode);
  };

  const handleStopGenerating = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handleCopyAnswer = async (msg) => {
    let textToCopy = msg.text || '';
    if (msg.citations && msg.citations.length > 0) {
      textToCopy += '\n\nSources:\n' + msg.citations
        .map((c, idx) => `${idx + 1}. ${c.fileName} (Page ${c.pageNumber}, ${Math.round(c.score * 100)}% match)`)
        .join('\n');
    }
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 2000);
    } catch (err) {
      console.error('Clipboard copy failed:', err);
    }
  };

  const handleRegenerate = async (assistantIndex) => {
    if (loading) return;
    // Find the preceding user message
    let promptText = null;
    for (let i = assistantIndex - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        promptText = messages[i].text;
        break;
      }
    }
    if (!promptText) return;

    const userMsg = {
      id: 'user-' + Date.now().toString(),
      role: 'user',
      text: promptText,
      studyMode,
    };
    setMessages((prev) => [...prev, userMsg]);
    await executeStreamQuery(promptText, studyMode);
  };

  const handleChatPdfUpload = async (file) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    const isSupported =
      lower.endsWith('.pdf') ||
      lower.endsWith('.png') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.webp');
    if (!isSupported) {
      setUploadNotice({ type: 'error', text: 'Only PDF or note images (PNG, JPG, WEBP) are supported.' });
      setTimeout(() => setUploadNotice(null), 4000);
      return;
    }

    setUploadingPdf(true);
    setUploadNotice(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const doc = res.data.document;
      await fetchDocuments();
      if (doc?.id) {
        setScope(doc.id);
      }
      setUploadNotice({
        type: 'success',
        text: `Attached "${doc?.fileName || file.name}" (${doc?.pageCount || '?'} pages) — chat scoped to this PDF.`,
      });
      setTimeout(() => setUploadNotice(null), 5000);
    } catch (err) {
      if (err.response?.status === 409 && err.response?.data?.existingDocId) {
        const existingId = err.response.data.existingDocId;
        const existingName = err.response.data.fileName || file.name;
        await fetchDocuments();
        setScope(existingId);
        setUploadNotice({
          type: 'success',
          text: `Selected already-indexed PDF "${existingName}" for this chat.`,
        });
        setTimeout(() => setUploadNotice(null), 5000);
      } else {
        setUploadNotice({
          type: 'error',
          text: err.response?.data?.message || 'Failed to upload PDF.',
        });
        setTimeout(() => setUploadNotice(null), 5000);
      }
    } finally {
      setUploadingPdf(false);
      if (pdfInputRef.current) {
        pdfInputRef.current.value = '';
      }
    }
  };

  const handleOnlineAttachments = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setUploadingPdf(true);
    try {
      for (const file of files) {
        const lower = (file.name || '').toLowerCase();
        const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(lower);

        if (isImage) {
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
            reader.readAsDataURL(file);
          });
          setOnlineAttachments((prev) => [
            ...prev,
            {
              id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              kind: 'image',
              fileName: file.name,
              mimeType: file.type || 'image/png',
              dataUrl,
            },
          ]);
        } else {
          const formData = new FormData();
          formData.append('file', file);
          const res = await api.post('/query/extract-attachment', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          setOnlineAttachments((prev) => [
            ...prev,
            {
              id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              kind: 'text',
              fileName: res.data.fileName || file.name,
              text: res.data.text || '',
            },
          ]);
        }
      }
    } catch (err) {
      setUploadNotice({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to read attached file.',
      });
      setTimeout(() => setUploadNotice(null), 5000);
    } finally {
      setUploadingPdf(false);
      if (pdfInputRef.current) {
        pdfInputRef.current.value = '';
      }
    }
  };

  const handleFeedback = async (queryId, score) => {
    try {
      await api.post('/feedback', { queryId, feedback: score });
      setMessages((prev) =>
        prev.map((m) => (m.id === queryId ? { ...m, feedback: score } : m))
      );
    } catch (err) {
      console.error('Failed to submit feedback:', err);
    }
  };

  const handleSelectThread = async (thread) => {
    setActiveThreadId(thread.id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
    try {
      const res = await api.get(`/threads/${thread.id}`);
      const threadMode = res.data.thread?.mode || thread.mode || 'OFFLINE';
      setAiMode(threadMode);
      localStorage.setItem('aiMode', threadMode);

      const turns = res.data.messages || [];
      if (turns.length === 0) {
        setMessages([]);
        return;
      }

      const loadedMessages = [];
      for (const item of turns) {
        loadedMessages.push({
          id: 'user-' + item.id,
          role: 'user',
          text: item.queryText,
          studyMode: item.studyMode || 'STANDARD',
        });
        loadedMessages.push({
          id: item.id,
          role: 'assistant',
          text: item.responseText,
          citations: item.citations || [],
          latency: {
            retrievalMs: item.retrievalMs,
            generationMs: item.generationMs,
            totalLatencyMs:
              item.totalLatencyMs ||
              Math.round((item.retrievalMs + item.generationMs) * 10) / 10,
          },
          refused: item.refused,
          topSimilarityScore: item.topSimilarityScore,
          studyMode: item.studyMode || 'STANDARD',
          mode: threadMode,
          feedback: item.feedback || 0,
        });
      }

      const lastTurn = turns[turns.length - 1];
      if (lastTurn?.studyMode) {
        setStudyMode(lastTurn.studyMode);
      }
      setMessages(loadedMessages);
    } catch (err) {
      console.error('Failed to load thread messages:', err);
    }
  };

  const handleNewChat = () => {
    setActiveThreadId(null);
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        text: buildWelcomeText(aiMode),
        citations: [],
        latency: null,
        studyMode,
      },
    ]);
  };

  const handleRenameThread = async (id, title) => {
    try {
      await api.patch(`/threads/${id}`, { title });
      setThreads((prev) =>
        prev.map((t) => (t.id === id ? { ...t, title } : t))
      );
    } catch (err) {
      console.error('Failed to rename conversation:', err);
    }
  };

  const handleTogglePinThread = async (thread) => {
    try {
      const nextPinned = !thread.pinned;
      await api.patch(`/threads/${thread.id}`, { pinned: nextPinned });
      fetchThreads();
    } catch (err) {
      console.error('Failed to pin/unpin conversation:', err);
    }
  };

  const handleDeleteThread = async (id) => {
    try {
      await api.delete(`/threads/${id}`);
      setThreads((prev) => prev.filter((t) => t.id !== id));
      if (activeThreadId === id) {
        handleNewChat();
      }
    } catch (err) {
      console.error('Failed to delete conversation:', err);
    }
  };

  const handleClearThreads = async () => {
    try {
      await api.delete('/threads');
      setThreads([]);
      handleNewChat();
    } catch (err) {
      console.error('Failed to clear conversations:', err);
    }
  };

  const handleExportMarkdown = () => {
    let md = `# Offline Second Brain — Study Session Export\n\n`;
    md += `*Exported on: ${new Date().toLocaleString()}*\n\n---\n\n`;

    messages.forEach((m, idx) => {
      if (m.role === 'user') {
        md += `### 🧑 Student Question (${m.studyMode || 'Standard'}):\n> ${m.text}\n\n`;
      } else if (m.role === 'assistant' && m.id !== 'welcome') {
        md += `### 🤖 Grounded Second Brain Answer:\n${m.text}\n\n`;

        if (m.citations && m.citations.length > 0) {
          md += `#### 📚 Source Citations:\n`;
          md += `| Source # | Document File | Page | Similarity Match |\n`;
          md += `|---|---|---|---|\n`;
          m.citations.forEach((c, cIdx) => {
            md += `| ${cIdx + 1} | \`${c.fileName}\` | Page ${c.pageNumber} | ${Math.round(c.score * 100)}% |\n`;
          });
          md += `\n`;
        }

        if (m.latency) {
          md += `*Latency: Retrieval ${m.latency.retrievalMs}ms | Generation ${m.latency.generationMs}ms | Total ${m.latency.totalLatencyMs}ms*\n\n`;
        }
        md += `---\n\n`;
      }
    });

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `SecondBrain_StudyNotes_${Date.now()}.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      data-ai-mode={normalizedAiMode}
      className="relative flex w-full min-w-0 flex-1 h-[100dvh] md:h-[calc(100dvh-108px)] lg:h-[calc(100dvh-64px)] overflow-x-clip overflow-y-hidden bg-[#F8FAFC] dark:bg-[#090D16] transition-colors duration-200"
    >
      {/* Collapsible ChatGPT-Style History Sidebar */}
      <HistoryDrawer
        isOpen={historyOpen}
        onClose={() => setHistoryOpen(false)}
        threads={threads}
        searchResults={searchResults}
        searching={searching}
        loading={historyLoading}
        selectedId={activeThreadId}
        onSelect={handleSelectThread}
        onSearch={handleSearchThreads}
        onRename={handleRenameThread}
        onTogglePin={handleTogglePinThread}
        onDelete={handleDeleteThread}
        onClear={handleClearThreads}
        onNewChat={handleNewChat}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
      />

      {/* Main Chat & Study Area */}
      <div className="flex-1 min-w-0 flex flex-col h-full max-w-5xl mx-auto w-full px-2.5 sm:px-4 py-2 sm:py-3 gap-2 sm:gap-3 overflow-hidden">
        {/* Mobile Compact Top Bar (< 768px) */}
        <div
          className={`flex md:hidden items-center justify-between gap-2 bg-slate-900 border rounded-xl px-2.5 py-1.5 shrink-0 transition-colors duration-300 ${
            isOnline
              ? 'border-violet-500/40'
              : isAuto
              ? 'border-sky-500/35'
              : 'border-emerald-500/35'
          }`}
        >
          <button
            type="button"
            onClick={() => setHistoryOpen(!historyOpen)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-slate-200 transition shrink-0"
            title="Open chats"
          >
            <PanelLeft className="w-4 h-4 text-blue-400" />
          </button>

          <button
            type="button"
            onClick={() => setMobileSheetOpen((o) => !o)}
            className="h-8 flex-1 min-w-0 max-w-[230px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-100 transition"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                localAiStatus === 'online'
                  ? 'bg-emerald-500'
                  : localAiStatus === 'offline'
                  ? 'bg-amber-500'
                  : 'bg-slate-400 animate-pulse'
              }`}
            />
            <span className="truncate">
              {isOnline
                ? `Online · ${
                    activeProviderChoice === 'auto' && configuredSlots.length > 1
                      ? `Auto (${selectedSlot?.provider || 'Cloud'})`
                      : formatModelLabel(effectiveOnlineModel)
                  }`
                : isAuto
                ? `Auto · ${formatModelLabel(effectiveOnlineModel)}`
                : 'Offline · qwen2.5:3b'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={handleNewChat}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-slate-200 transition shrink-0"
            title="New chat"
          >
            <SquarePen className="w-4 h-4 text-blue-400" />
          </button>
        </div>

        {/* Mobile Mode / Provider / Scope Sheet */}
        {mobileSheetOpen && (
          <>
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-[1px] z-40 md:hidden"
              onClick={() => setMobileSheetOpen(false)}
            />
            <div className="fixed inset-x-3 top-[54px] z-50 md:hidden rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-3 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => checkLocalAiStatus(true)}
                  disabled={recheckingLocalAi}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                    localAiStatus === 'online'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : localAiStatus === 'offline'
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      localAiStatus === 'online'
                        ? 'bg-emerald-500'
                        : localAiStatus === 'offline'
                        ? 'bg-amber-500'
                        : 'bg-slate-400 animate-pulse'
                    }`}
                  />
                  <span>
                    {localAiStatus === 'online'
                      ? 'Local AI: Online'
                      : localAiStatus === 'offline'
                      ? 'Local AI: Offline'
                      : 'Checking Local AI...'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  className="p-1 text-slate-400 hover:text-white rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1">
                {[
                  { id: 'OFFLINE', label: 'Offline', icon: WifiOff },
                  { id: 'AUTO', label: 'Auto', icon: Sparkles },
                  { id: 'ONLINE', label: 'Online', icon: Globe },
                ].map((m) => {
                  const Icon = m.icon;
                  const active = aiMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setAiMode(m.id);
                        localStorage.setItem('aiMode', m.id);
                        if (m.id === 'OFFLINE') setShowOnlineSettings(false);
                      }}
                      className={`py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition ${
                        active
                          ? m.id === 'OFFLINE'
                            ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                            : m.id === 'AUTO'
                            ? 'bg-blue-600 text-white'
                            : 'bg-indigo-600/30 text-indigo-200 border border-indigo-500/40'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {aiMode !== 'OFFLINE' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Cloud Provider
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheetOpen(false);
                        setShowOnlineSettings((s) => !s);
                      }}
                      className="text-[11px] text-indigo-300 hover:text-indigo-200 underline"
                    >
                      Online Setup
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveProviderChoice('auto');
                        localStorage.setItem(scopedKey('onlineActiveChoice'), 'auto');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] border transition ${
                        activeProviderChoice === 'auto'
                          ? 'bg-indigo-600/25 border-indigo-400/50 text-indigo-200 font-medium'
                          : 'bg-slate-950 border-slate-800 text-slate-300'
                      }`}
                    >
                      Auto Fallback
                    </button>
                    {providerSlots
                      .filter((s) => (s.apiKey || '').trim())
                      .map((slot) => (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => {
                            setActiveProviderChoice(slot.id);
                            localStorage.setItem(scopedKey('onlineActiveChoice'), slot.id);
                            setOnlineBaseUrl(slot.baseUrl);
                            setOnlineModel(slot.model);
                            setOnlineApiKey(slot.apiKey);
                            localStorage.setItem(scopedKey('onlineBaseUrl'), slot.baseUrl);
                            localStorage.setItem(scopedKey('onlineModel'), slot.model);
                            localStorage.setItem(scopedKey('onlineApiKey'), slot.apiKey);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] border transition ${
                            activeProviderChoice === slot.id
                              ? 'bg-indigo-600/25 border-indigo-400/50 text-indigo-200 font-medium'
                              : 'bg-slate-950 border-slate-800 text-slate-300'
                          }`}
                        >
                          {slot.provider}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Document Scope
                </span>
                {(() => {
                  const activeDocValue = aiMode === 'ONLINE' ? onlineDocScope : scope;
                  const setDocValue = (val) => {
                    if (aiMode === 'ONLINE') {
                      setOnlineDocScope(val);
                    } else {
                      setScope(val);
                    }
                    setMobileDocMenuOpen(false);
                  };
                  const selectedDoc = documents.find((d) => d.id === activeDocValue);
                  const activeDocLabel =
                    activeDocValue === '__NONE__'
                      ? 'None — Web / General only'
                      : !activeDocValue
                      ? 'All Notes (Server + Local)'
                      : selectedDoc
                      ? `[${selectedDoc.storageSide === 'LOCAL' ? 'Local' : 'Server'}] ${selectedDoc.fileName}`
                      : 'Selected Document';

                  return (
                    <div>
                      <button
                        type="button"
                        onClick={() => setMobileDocMenuOpen((o) => !o)}
                        className="w-full h-9 flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-lg px-2.5 text-xs text-slate-200 transition"
                      >
                        <span className="truncate">{activeDocLabel}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                            mobileDocMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {mobileDocMenuOpen && (
                        <div className="w-full max-h-48 overflow-y-auto mt-1 rounded-lg border border-slate-700 bg-slate-900 py-1">
                          {aiMode === 'ONLINE' && (
                            <button
                              type="button"
                              onClick={() => setDocValue('__NONE__')}
                              className={`w-full px-2.5 py-2 text-left text-xs flex items-center justify-between gap-2 transition ${
                                activeDocValue === '__NONE__'
                                  ? 'bg-indigo-500/15 text-indigo-300 font-medium'
                                  : 'text-slate-200 hover:bg-slate-800'
                              }`}
                            >
                              <span className="truncate">None — Web / General only</span>
                              {activeDocValue === '__NONE__' && (
                                <Check className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setDocValue('')}
                            className={`w-full px-2.5 py-2 text-left text-xs flex items-center justify-between gap-2 transition ${
                              activeDocValue === ''
                                ? 'bg-blue-500/15 text-blue-300 font-medium'
                                : 'text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            <span className="truncate">All Notes (Server + Local)</span>
                            {activeDocValue === '' && (
                              <Check className="w-3.5 h-3.5 shrink-0 text-blue-400" />
                            )}
                          </button>

                          {documents.map((d) => {
                            const isSelected = activeDocValue === d.id;
                            return (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => setDocValue(d.id)}
                                className={`w-full px-2.5 py-2 text-left text-xs flex items-center justify-between gap-2 transition ${
                                  isSelected
                                    ? 'bg-blue-500/15 text-blue-300 font-medium'
                                    : 'text-slate-200 hover:bg-slate-800'
                                }`}
                              >
                                <span className="truncate">
                                  [{d.storageSide === 'LOCAL' ? 'Local' : 'Server'}] {d.fileName}
                                </span>
                                {isSelected && (
                                  <Check className="w-3.5 h-3.5 shrink-0 text-blue-400" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setMobileSheetOpen(false);
                    setQuizOpen(true);
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-[11px] flex items-center justify-center gap-1"
                >
                  <BrainCircuit className="w-3.5 h-3.5 text-purple-400" />
                  <span>Quiz</span>
                </button>
                {aiMode !== 'ONLINE' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      setShowTuning((t) => !t);
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-[11px] flex items-center justify-center gap-1"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
                    <span>Tuning</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={messages.length <= 1}
                  onClick={() => {
                    setMobileSheetOpen(false);
                    handleExportMarkdown();
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-[11px] flex items-center justify-center gap-1 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Export</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* Top Control Bar (Desktop md+): Sidebar Toggle, Scope, Tuning, Export */}
        <div
          className={`hidden md:flex bg-slate-900 border rounded-xl px-2.5 sm:px-3.5 py-2 flex-wrap items-center justify-between text-xs gap-2 shrink-0 transition-colors duration-300 ${
            isOnline
              ? 'border-violet-500/40 shadow-sm shadow-violet-500/10'
              : isAuto
              ? 'border-sky-500/35 shadow-sm shadow-amber-500/10'
              : 'border-emerald-500/35 shadow-sm shadow-emerald-500/10'
          }`}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0 w-full sm:w-auto">
            <button
              onClick={() => setHistoryOpen(!historyOpen)}
              className={`h-8 flex items-center gap-1.5 px-2.5 rounded-lg border text-xs font-medium transition shrink-0 ${
                historyOpen
                  ? 'bg-blue-600/20 text-blue-400 border-blue-500/40'
                  : 'bg-slate-950/60 hover:bg-slate-800 text-slate-300 border-slate-800'
              }`}
              title={historyOpen ? 'Hide chat history sidebar' : 'Show chat history sidebar'}
            >
              <PanelLeft className="w-3.5 h-3.5 text-blue-400" />
              <span>Chats</span>
              <span className="px-1.5 py-0.2 bg-slate-800 text-slate-400 rounded-full font-mono text-[10px]">
                {threads.length}
              </span>
            </button>

            <div className="h-4 w-[1px] bg-slate-800 mx-1 hidden sm:block" />

            {aiMode !== 'ONLINE' ? (
              <>
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-xs text-slate-200 outline-none focus:border-blue-500 max-w-xs flex-1 truncate"
                >
                  <option value="">All Notes (Server + Local)</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      [{d.storageSide === 'LOCAL' ? 'Local' : 'Server'}] {d.fileName}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <div className="relative" ref={providerMenuRef}>
                  <button
                    type="button"
                    onClick={() => setProviderMenuOpen((o) => !o)}
                    className="h-8 inline-flex items-center gap-1.5 text-[11px] font-medium text-indigo-300 px-2.5 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/25 rounded-lg whitespace-nowrap shrink-0 transition"
                    title={
                      activeProviderChoice === 'auto' && configuredSlots.length > 0
                        ? `Auto Fallback (${configuredSlots.map((s) => s.provider).join(' → ')}) — Click to switch`
                        : `Online mode (${effectiveOnlineModel || 'Cloud AI'}) — Click to switch provider`
                    }
                  >
                    <Globe className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span>
                      {activeProviderChoice === 'auto' && configuredSlots.length > 1
                        ? `Auto (${selectedSlot?.provider || 'Cloud'})`
                        : formatModelLabel(effectiveOnlineModel)}
                    </span>
                    <ChevronDown className="w-3 h-3 text-indigo-400 shrink-0" />
                  </button>

                  {providerMenuOpen && (
                    <div className="absolute left-0 mt-1.5 w-64 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-1 z-50">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProviderChoice('auto');
                          localStorage.setItem(scopedKey('onlineActiveChoice'), 'auto');
                          setProviderMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 transition ${
                          activeProviderChoice === 'auto'
                            ? 'text-indigo-600 dark:text-indigo-300 font-semibold bg-indigo-500/10'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span>Auto Fallback (Priority 1 → 3)</span>
                        {activeProviderChoice === 'auto' && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>

                      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

                      {providerSlots.map((slot, idx) => {
                        const hasSlotKey = Boolean((slot.apiKey || '').trim());
                        const isSelected = activeProviderChoice === slot.id;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            disabled={!hasSlotKey}
                            onClick={() => {
                              setActiveProviderChoice(slot.id);
                              localStorage.setItem(scopedKey('onlineActiveChoice'), slot.id);
                              setOnlineBaseUrl(slot.baseUrl);
                              setOnlineModel(slot.model);
                              setOnlineApiKey(slot.apiKey);
                              localStorage.setItem(scopedKey('onlineBaseUrl'), slot.baseUrl);
                              localStorage.setItem(scopedKey('onlineModel'), slot.model);
                              localStorage.setItem(scopedKey('onlineApiKey'), slot.apiKey);
                              setProviderMenuOpen(false);
                            }}
                            className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition ${
                              !hasSlotKey
                                ? 'opacity-40 cursor-not-allowed text-slate-400'
                                : isSelected
                                ? 'text-indigo-600 dark:text-indigo-300 font-semibold bg-indigo-500/10 hover:bg-indigo-500/15'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate">
                                {idx + 1}. {slot.provider}
                              </div>
                              <div className="text-[10px] font-mono text-slate-400 truncate">
                                {hasSlotKey ? slot.model : 'No key configured'}
                              </div>
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <select
                  value={onlineDocScope}
                  onChange={(e) => setOnlineDocScope(e.target.value)}
                  className="h-8 bg-slate-950 border border-slate-800 rounded-lg px-2 text-[11px] text-slate-200 outline-none focus:border-violet-500 max-w-[200px] min-w-0 truncate"
                  title="Optional saved note context for Online mode"
                >
                  <option value="__NONE__">None — Web / General only</option>
                  <option value="">All Notes (Server + Local)</option>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      [{d.storageSide === 'LOCAL' ? 'Local' : 'Server'}] {d.fileName}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
            {/* Live Local AI Status Indicator */}
            <button
              type="button"
              onClick={() => checkLocalAiStatus(true)}
              disabled={recheckingLocalAi}
              title={
                localAiStatus === 'online'
                  ? 'Local AI (Ollama) is Online — Click to recheck'
                  : localAiStatus === 'offline'
                  ? 'Local AI (Ollama) is Offline or unreachable — Click to recheck'
                  : 'Checking Local AI (Ollama) status...'
              }
              className={`h-7 sm:h-8 inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg border text-[11px] sm:text-xs font-medium whitespace-nowrap transition shrink-0 ${
                localAiStatus === 'online'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15'
                  : localAiStatus === 'offline'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15'
                  : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  localAiStatus === 'online'
                    ? 'bg-emerald-500'
                    : localAiStatus === 'offline'
                    ? 'bg-amber-500'
                    : 'bg-slate-400 animate-pulse'
                }`}
              />
              <span>
                {localAiStatus === 'online'
                  ? 'Local AI: Online'
                  : localAiStatus === 'offline'
                  ? 'Local AI: Offline'
                  : 'Checking...'}
              </span>
            </button>

            {/* Offline vs Auto vs Online Segmented Switch */}
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => {
                  setAiMode('OFFLINE');
                  localStorage.setItem('aiMode', 'OFFLINE');
                  setShowOnlineSettings(false);
                }}
                className={`flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-md text-[11px] font-medium transition ${
                  aiMode === 'OFFLINE'
                    ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="100% Offline Local RAG (Strict PDF notes & chats only, zero internet)"
              >
                <WifiOff className="w-3 h-3" />
                <span>Offline</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiMode('AUTO');
                  localStorage.setItem('aiMode', 'AUTO');
                }}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition ${
                  aiMode === 'AUTO'
                    ? 'bg-blue-600 text-white border border-blue-500'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Auto Mode: Try Offline notes first; if not found, automatically fall back to Online AI"
              >
                <Sparkles className="w-3 h-3" />
                <span>Auto</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiMode('ONLINE');
                  localStorage.setItem('aiMode', 'ONLINE');
                }}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition ${
                  aiMode === 'ONLINE'
                    ? 'bg-indigo-600/25 text-indigo-300 border border-indigo-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Online ChatGPT Mode (General AI + Live Web Search + optional Cloud API Key)"
              >
                <Globe className="w-3 h-3" />
                <span>Online</span>
              </button>
            </div>

            {(aiMode === 'ONLINE' || aiMode === 'AUTO') && (
              <button
                type="button"
                onClick={() => setShowOnlineSettings(!showOnlineSettings)}
                className={`h-8 flex items-center gap-1 px-2.5 text-[11px] rounded-lg border whitespace-nowrap transition shrink-0 ${
                  showOnlineSettings
                    ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                    : 'bg-slate-950/60 hover:bg-slate-800 text-slate-300 border-slate-800'
                }`}
                title="Configure Web Search & Optional Cloud API Key"
              >
                <Wifi className="w-3 h-3 text-indigo-400" />
                <span className="hidden md:inline">Online Setup</span>
              </button>
            )}

            {/* Compact Tools Menu (Quiz Me, RAG Tuning, Export .md) */}
            <div className="relative" ref={toolsMenuRef}>
              <button
                ref={toolsButtonRef}
                type="button"
                onClick={() => {
                  if (!toolsMenuOpen && toolsButtonRef.current) {
                    const rect = toolsButtonRef.current.getBoundingClientRect();
                    const menuWidth = Math.min(192, window.innerWidth - 24);
                    const clampedLeft = Math.max(
                      12,
                      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
                    );
                    setToolsMenuPos({ top: rect.bottom + 6, left: clampedLeft });
                  }
                  setToolsMenuOpen((o) => !o);
                }}
                className={`h-8 w-8 inline-flex items-center justify-center rounded-lg border transition ${
                  toolsMenuOpen
                    ? 'bg-slate-800 text-white border-slate-700'
                    : 'bg-slate-950/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border-slate-800'
                }`}
                title="Study tools & export"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {toolsMenuOpen && (
                <div
                  style={{ top: `${toolsMenuPos.top}px`, left: `${toolsMenuPos.left}px` }}
                  className="fixed z-50 w-48 max-w-[calc(100vw-24px)] rounded-xl bg-slate-900 border border-slate-700 shadow-xl py-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setToolsMenuOpen(false);
                      setQuizOpen(true);
                    }}
                    className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 text-slate-200 hover:bg-slate-800 transition"
                  >
                    <BrainCircuit className="w-3.5 h-3.5 text-purple-400" />
                    <span>Quiz Me &amp; Flashcards</span>
                  </button>

                  {aiMode !== 'ONLINE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setShowTuning((t) => !t);
                      }}
                      className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 text-slate-200 hover:bg-slate-800 transition"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
                      <span>{showTuning ? 'Hide RAG Tuning' : 'RAG Tuning'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={messages.length <= 1}
                    onClick={() => {
                      setToolsMenuOpen(false);
                      handleExportMarkdown();
                    }}
                    className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 text-slate-200 hover:bg-slate-800 disabled:opacity-40 transition"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Export .md</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Online Mode Settings Drawer (Collapsible) */}
        {(aiMode === 'ONLINE' || aiMode === 'AUTO') && showOnlineSettings && (
          <div className="bg-slate-900/90 border border-indigo-500/30 rounded-xl p-2.5 text-xs space-y-2 shrink-0 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
                <Globe className="w-4 h-4 text-indigo-400 shrink-0" />
                <span className="font-semibold text-indigo-200">Online ChatGPT Mode Settings</span>
                {configuredSlots.length > 0 ? (
                  <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded-full text-[10px]">
                    {configuredSlots.length} provider{configuredSlots.length === 1 ? '' : 's'} ready
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400">
                    (Paste your own key below, or leave blank for free Web + Qwen2.5)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useWebSearch}
                    onChange={(e) => {
                      setUseWebSearch(e.target.checked);
                      localStorage.setItem(scopedKey('useWebSearch'), String(e.target.checked));
                    }}
                    className="accent-indigo-500"
                  />
                  <span>Include Live Web Search (Wikipedia &amp; DuckDuckGo)</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowOnlineSettings(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
                  title="Close Online settings"
                  aria-label="Close Online settings"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!isEditingOnline ? (
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/70 border border-slate-800 rounded-lg px-3 py-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300 min-w-0">
                  {providerSlots.map((slot, idx) => (
                    <span
                      key={slot.id}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] ${
                        slot.enabled !== false && (slot.apiKey || '').trim()
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-slate-900 border-slate-800 text-slate-500'
                      }`}
                    >
                      <span className="font-semibold">#{idx + 1}</span>
                      <span>{slot.provider}</span>
                      <span className="font-mono opacity-80">({slot.model || 'unset'})</span>
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {onlineSaved && (
                    <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      Saved!
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsEditingOnline(true)}
                    className="px-3 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 transition"
                  >
                    <Pencil className="w-3 h-3 text-indigo-400" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Ordered Priority Slot Tabs (1-3) */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {providerSlots.map((slot, idx) => {
                      const hasSlotKey = Boolean((slot.apiKey || '').trim());
                      const isActiveTab = editingSlotIdx === idx;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => {
                            setForceCustomPreset(false);
                            setEditingSlotIdx(idx);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border flex items-center gap-1.5 transition ${
                            isActiveTab
                              ? 'bg-indigo-600/25 text-indigo-200 border-indigo-400/50'
                              : 'bg-slate-950/70 hover:bg-slate-800 text-slate-400 border-slate-800'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              hasSlotKey && slot.enabled !== false ? 'bg-emerald-400' : 'bg-slate-600'
                            }`}
                          />
                          <span>Priority {idx + 1}: {slot.provider}</span>
                        </button>
                      );
                    })}
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentEditSlot?.enabled !== false}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setProviderSlots((prev) =>
                          prev.map((s, idx) => (idx === editingSlotIdx ? { ...s, enabled: checked } : s))
                        );
                      }}
                      className="accent-emerald-500"
                    />
                    <span>Enabled in fallback chain</span>
                  </label>
                </div>

                {/* Quick Provider Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider font-medium mr-0.5">
                    Presets:
                  </span>
                  {ONLINE_PROVIDER_PRESETS.map((preset) => {
                    const isActive = activeOnlinePreset.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          const shortProvider = preset.label.includes('Gemini')
                            ? 'Gemini'
                            : preset.label.includes('Custom')
                            ? 'Custom AI'
                            : preset.label;
                          if (preset.id === 'custom') {
                            setForceCustomPreset(true);
                            setProviderSlots((prev) =>
                              prev.map((s, idx) => (idx === editingSlotIdx ? { ...s, provider: shortProvider } : s))
                            );
                          } else {
                            setForceCustomPreset(false);
                            setProviderSlots((prev) =>
                              prev.map((s, idx) =>
                                idx === editingSlotIdx
                                  ? { ...s, provider: shortProvider, baseUrl: preset.url, model: preset.model }
                                  : s
                              )
                            );
                          }
                        }}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-medium border transition ${
                          isActive
                            ? 'bg-indigo-600/30 text-indigo-200 border-indigo-400/50'
                            : 'bg-slate-950/70 hover:bg-slate-800 text-slate-300 border-slate-800'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={currentEditSlot?.baseUrl || ''}
                    onChange={(e) => {
                      setForceCustomPreset(false);
                      const val = e.target.value;
                      setProviderSlots((prev) =>
                        prev.map((s, idx) => (idx === editingSlotIdx ? { ...s, baseUrl: val } : s))
                      );
                    }}
                    placeholder="API Base URL (e.g. https://api.openai.com/v1)"
                    className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-indigo-500"
                  />
                  <input
                    type="text"
                    value={currentEditSlot?.model || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setProviderSlots((prev) =>
                        prev.map((s, idx) => (idx === editingSlotIdx ? { ...s, model: val } : s))
                      );
                    }}
                    placeholder="Model (e.g. gpt-4o-mini)"
                    className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-indigo-500"
                  />
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0 flex items-center">
                      <input
                        type={showOnlineApiKey ? 'text' : 'password'}
                        value={currentEditSlot?.apiKey || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setProviderSlots((prev) =>
                            prev.map((s, idx) => (idx === editingSlotIdx ? { ...s, apiKey: val } : s))
                          );
                        }}
                        placeholder={activeOnlinePreset.placeholder}
                        className={`w-full bg-slate-950 border border-slate-800 rounded-lg pl-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-indigo-500 ${
                          currentEditSlot?.apiKey ? 'pr-16' : 'pr-8'
                        }`}
                      />
                      <div className="absolute right-1.5 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setShowOnlineApiKey(!showOnlineApiKey)}
                          className="p-1 text-slate-400 hover:text-slate-200 rounded"
                          title={showOnlineApiKey ? 'Hide API key' : 'Show API key'}
                        >
                          {showOnlineApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        {currentEditSlot?.apiKey && (
                          <button
                            type="button"
                            onClick={() =>
                              setProviderSlots((prev) =>
                                prev.map((s, idx) => (idx === editingSlotIdx ? { ...s, apiKey: '' } : s))
                              )
                            }
                            className="px-1.5 py-0.5 text-[10px] text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded"
                            title="Clear API key"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                    {activeOnlinePreset.keyUrl && (
                      <a
                        href={activeOnlinePreset.keyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 hover:text-indigo-200 border border-indigo-500/30 text-[11px] font-medium whitespace-nowrap transition"
                        title={`Get API key from ${activeOnlinePreset.label}`}
                      >
                        <span>Get Key</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  {configuredSlots.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setForceCustomPreset(false);
                        setProviderSlots(loadStoredSlots());
                        setIsEditingOnline(false);
                      }}
                      className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const cleanedSlots = providerSlots.map((s) => ({
                        ...s,
                        baseUrl: (s.baseUrl || '').trim(),
                        model: (s.model || '').trim(),
                        apiKey: (s.apiKey || '').trim(),
                      }));
                      setProviderSlots(cleanedSlots);
                      localStorage.setItem(scopedKey('onlineProviderSlots'), JSON.stringify(cleanedSlots));

                      const primary = cleanedSlots.find((s) => s.enabled !== false && s.apiKey) || cleanedSlots[0];
                      localStorage.setItem(scopedKey('onlineBaseUrl'), primary.baseUrl);
                      localStorage.setItem(scopedKey('onlineModel'), primary.model);
                      if (primary.apiKey) {
                        localStorage.setItem(scopedKey('onlineApiKey'), primary.apiKey);
                      } else {
                        localStorage.removeItem(scopedKey('onlineApiKey'));
                      }
                      localStorage.setItem(scopedKey('useWebSearch'), String(useWebSearch));
                      setOnlineBaseUrl(primary.baseUrl);
                      setOnlineModel(primary.model);
                      setOnlineApiKey(primary.apiKey);
                      setForceCustomPreset(false);
                      setIsEditingOnline(false);
                      setOnlineSaved(true);
                      setTimeout(() => setOnlineSaved(false), 2000);
                    }}
                    className="px-3.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-md shadow-indigo-600/20"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save API Settings</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Runtime Tuning Sliders Drawer (Collapsible, Offline only) */}
        {aiMode === 'OFFLINE' && showTuning && (
          <div className="bg-slate-900/90 border border-amber-500/30 rounded-xl p-3 text-xs grid grid-cols-1 sm:grid-cols-2 gap-4 shrink-0 shadow-lg animate-in fade-in duration-150">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300 font-medium">Top-K Chunks Retrieved:</span>
                <span className="font-mono text-amber-400 font-bold">{topK} chunks</span>
              </div>
              <input
                type="range"
                min="1"
                max="10"
                step="1"
                value={topK}
                onChange={(e) => setTopK(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
              />
              <p className="text-[10px] text-slate-500">Number of candidate excerpts passed to Qwen2.5</p>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300 font-medium">Similarity Cutoff:</span>
                <span className="font-mono text-amber-400 font-bold">{Math.round(similarityThreshold * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.10"
                max="0.80"
                step="0.05"
                value={similarityThreshold}
                onChange={(e) => setSimilarityThreshold(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
              />
              <p className="text-[10px] text-slate-500">Excerpts below this similarity score trigger strict refusal</p>
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-slate-800/80 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300 font-medium">Ollama Server URL:</span>
                {ollamaTestStatus && (
                  <span
                    className={`font-mono text-[10px] ${
                      ollamaTestStatus.ok ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {ollamaTestStatus.message}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="url"
                  value={ollamaUrl}
                  onChange={(e) => {
                    const next = e.target.value;
                    setOllamaUrl(next);
                    localStorage.setItem('sb_ollama_url', next.trim().replace(/\/+$/, ''));
                    setOllamaTestStatus(null);
                  }}
                  placeholder="http://localhost:11434"
                  className="flex-1 min-w-[200px] bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500/60"
                />
                <button
                  type="button"
                  disabled={testingOllama || !ollamaUrl.trim()}
                  onClick={async () => {
                    const cleanUrl = ollamaUrl.trim().replace(/\/+$/, '');
                    localStorage.setItem('sb_ollama_url', cleanUrl);
                    setTestingOllama(true);
                    setOllamaTestStatus(null);
                    const controller = new AbortController();
                    const timer = setTimeout(() => controller.abort(), 4500);
                    try {
                      const res = await fetch(`${cleanUrl}/api/tags`, { signal: controller.signal });
                      if (!res.ok) {
                        throw new Error(`HTTP ${res.status} ${res.statusText}`);
                      }
                      const data = await res.json().catch(() => ({}));
                      const count = Array.isArray(data.models) ? data.models.length : 0;
                      setOllamaTestStatus({
                        ok: true,
                        message: `Connected (${count} model${count === 1 ? '' : 's'} available)`,
                      });
                    } catch (err) {
                      setOllamaTestStatus({
                        ok: false,
                        message: err?.name === 'AbortError'
                          ? 'Request timed out (4.5s)'
                          : (err?.message || 'Connection failed'),
                      });
                    } finally {
                      clearTimeout(timer);
                      setTestingOllama(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 text-[11px] font-semibold disabled:opacity-50 transition"
                >
                  {testingOllama ? 'Testing...' : 'Test Connection'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Messages Scroll Area */}
        <div
          ref={messagesContainerRef}
          onScroll={handleMessagesScroll}
          className={`relative flex-1 overflow-y-auto bg-[#FFFFFF] dark:bg-slate-900/60 border rounded-2xl p-4 space-y-4 transition-colors duration-300 ${
            isOnline
              ? 'border-violet-200 dark:border-violet-500/30'
              : isAuto
              ? 'border-sky-200 dark:border-sky-500/25'
              : 'border-emerald-200 dark:border-emerald-500/25'
          }`}
        >
          {messages.map((msg, msgIdx) =>
            msg.id === 'welcome' && messages.length === 1 ? (
              <React.Fragment key={msg.id}>
                {/* Minimal Centered Mobile Welcome (< 768px) */}
                <div className="md:hidden min-h-[220px] flex flex-col items-center justify-center text-center px-3 py-6 space-y-3">
                  <div
                    className={`w-11 h-11 rounded-2xl border flex items-center justify-center ${
                      isOnline
                        ? 'bg-violet-500/15 border-violet-500/30 text-violet-400'
                        : isAuto
                        ? 'bg-sky-500/15 border-sky-500/30 text-sky-400'
                        : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                    }`}
                  >
                    <Brain className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 max-w-xs">
                    <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                      {isOnline
                        ? `Online · ${formatModelLabel(effectiveOnlineModel)}`
                        : isAuto
                        ? 'Hybrid Auto Mode'
                        : 'Offline Second Brain'}
                    </h3>
                    <p className="text-xs text-[#475569] dark:text-slate-400 leading-relaxed">
                      {isOnline
                        ? 'Ask anything, search the live web, or tap + to attach a PDF, doc, or image.'
                        : isAuto
                        ? 'Searches your local PDF notes first, then falls back to cloud AI when needed.'
                        : 'Answers strictly grounded in your uploaded PDF notes via local Ollama (qwen2.5:3b).'}
                    </p>
                  </div>
                </div>

                {/* Desktop Welcome Card (md+) */}
                <div className="hidden md:flex group justify-start items-start gap-2.5">
                  <div
                    className={`w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                      isOnline
                        ? 'bg-violet-500/10 dark:bg-violet-500/15 border-violet-500/30 text-violet-600 dark:text-violet-400'
                        : isAuto
                        ? 'bg-sky-500/10 dark:bg-amber-500/15 border-sky-500/30 dark:border-amber-500/30 text-sky-600 dark:text-amber-400'
                        : 'bg-emerald-500/10 dark:bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    <Brain className="w-3.5 h-3.5" />
                  </div>
                  <div className="max-w-[78ch] rounded-2xl p-4 text-xs leading-relaxed space-y-3 bg-[#F8FAFC] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 text-[#0F172A] dark:text-slate-200 rounded-tl-none shadow-sm dark:shadow-md">
                    <div className="prose dark:prose-invert prose-xs max-w-none space-y-2 text-[#0F172A] dark:text-slate-200 leading-relaxed">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
                        {stripInlineCitations(msg.text)}
                      </ReactMarkdown>
                    </div>
                  </div>
                </div>
              </React.Fragment>
            ) : (
            <div
              key={msg.id}
              className={`group flex ${
                msg.role === 'user' ? 'justify-end' : 'justify-start items-start gap-2.5'
              }`}
            >
              {msg.role === 'assistant' && (
                <div
                  className={`w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                    isOnline
                      ? 'bg-violet-500/10 dark:bg-violet-500/15 border-violet-500/30 text-violet-600 dark:text-violet-400'
                      : isAuto
                      ? 'bg-sky-500/10 dark:bg-amber-500/15 border-sky-500/30 dark:border-amber-500/30 text-sky-600 dark:text-amber-400'
                      : 'bg-emerald-500/10 dark:bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                  }`}
                  title={isOnline ? 'Online Cloud AI' : isAuto ? 'Hybrid Auto AI' : 'Offline Second Brain AI'}
                >
                  <Brain className="w-3.5 h-3.5" />
                </div>
              )}

              <div
                className={`max-w-[92%] sm:max-w-[78ch] rounded-2xl p-3 sm:p-4 text-xs leading-relaxed space-y-3 ${
                  msg.role === 'user'
                    ? isOnline
                      ? 'bg-violet-600 text-white rounded-tr-none'
                      : isAuto
                      ? 'bg-sky-600 text-white rounded-tr-none'
                      : 'bg-emerald-600 text-white rounded-tr-none'
                    : 'bg-[#F8FAFC] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 text-[#0F172A] dark:text-slate-200 rounded-tl-none shadow-sm dark:shadow-md'
                }`}
              >
                {/* Two-part Auto Fallback Banner (Offline Check -> Online Answer) */}
                {msg.role === 'assistant' && msg.autoFallbackUsed && (
                  <div className="space-y-2">
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 flex items-start gap-2">
                      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-amber-300">Offline Check: </span>
                        <span>
                          {msg.offlineNote || 'No matching answer found in your offline notes.'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/25 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-300">
                        <Globe className="w-3.5 h-3.5 text-indigo-400" />
                        Online Answer
                      </span>
                      {!msg.onlineApiKeyConfigured && (
                        <button
                          type="button"
                          onClick={() => setShowOnlineSettings(true)}
                          className="text-[10px] text-indigo-300 hover:text-white underline"
                        >
                          No API key saved — using free Web + Qwen2.5 (open Online Setup)
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                ) : (
                  <div className="prose dark:prose-invert prose-xs max-w-none space-y-2 text-[#0F172A] dark:text-slate-200 leading-relaxed">
                    {msg.text ? (
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={MARKDOWN_COMPONENTS}
                      >
                        {stripInlineCitations(msg.text)}
                      </ReactMarkdown>
                    ) : msg.isStreaming ? (
                      <div className="flex items-center gap-2 text-[#334155] dark:text-slate-400">
                        <span>{isOnline ? 'Contacting cloud model...' : 'Searching documents...'}</span>
                        <span className="inline-flex gap-0.5">
                          <span className={`w-1 h-1 rounded-full animate-bounce [animation-delay:-0.2s] ${isOnline ? 'bg-violet-500' : isAuto ? 'bg-sky-500' : 'bg-emerald-500'}`} />
                          <span className={`w-1 h-1 rounded-full animate-bounce [animation-delay:-0.1s] ${isOnline ? 'bg-violet-500' : isAuto ? 'bg-sky-500' : 'bg-emerald-500'}`} />
                          <span className={`w-1 h-1 rounded-full animate-bounce ${isOnline ? 'bg-violet-500' : isAuto ? 'bg-sky-500' : 'bg-emerald-500'}`} />
                        </span>
                      </div>
                    ) : null}
                    {msg.isStreaming && msg.text && (
                      <span className="inline-block w-2 h-3.5 bg-blue-400 animate-pulse rounded-sm align-middle ml-1" />
                    )}
                    {msg.stopped && (
                      <div className="pt-1 text-[11px] font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                        <Square className="w-2.5 h-2.5 fill-current" />
                        <span>Response stopped</span>
                      </div>
                    )}
                    {msg.fallbackFrom && msg.usedProvider && (
                      <div className="pt-1">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          Answered by {msg.usedProvider} ({msg.fallbackFrom})
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Subtle Action Bar */}
                {msg.role === 'assistant' && msg.id !== 'welcome' && !msg.isStreaming && (
                  <div className="pt-1 flex items-center justify-end gap-1 opacity-75 group-hover:opacity-100 focus-within:opacity-100 transition-opacity text-slate-500 dark:text-slate-400">
                    <button
                      type="button"
                      onClick={() => handleSpeak(msg)}
                      className={`p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 transition ${
                        speakingMsgId === msg.id
                          ? 'text-purple-600 dark:text-purple-400 bg-purple-500/10'
                          : 'hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                      title={speakingMsgId === msg.id ? 'Stop reading aloud' : 'Read answer aloud'}
                    >
                      {speakingMsgId === msg.id ? (
                        <VolumeX className="w-3.5 h-3.5" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyAnswer(msg)}
                      className="inline-flex items-center gap-1 px-1.5 py-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-200 transition"
                      title="Copy answer"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                            Copied!
                          </span>
                        </>
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      onClick={() => handleRegenerate(msgIdx)}
                      disabled={loading}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-blue-400 disabled:opacity-40 transition"
                      title="Regenerate"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <div className="w-[1px] h-3 bg-slate-800 mx-0.5" />
                    <button
                      onClick={() => handleFeedback(msg.id, 1)}
                      className={`p-1 rounded hover:bg-slate-800 transition ${
                        msg.feedback === 1 ? 'text-emerald-400 font-bold' : 'text-slate-400'
                      }`}
                      title="Helpful answer"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleFeedback(msg.id, -1)}
                      className={`p-1 rounded hover:bg-slate-800 transition ${
                        msg.feedback === -1 ? 'text-red-400 font-bold' : 'text-slate-400'
                      }`}
                      title="Not helpful"
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
            )
          )}
          {loading && !streamingActive && (
            <div className="flex items-start gap-2.5">
              <div
                className={`w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                  isOnline
                    ? 'bg-violet-500/10 dark:bg-violet-500/15 border-violet-500/30 text-violet-600 dark:text-violet-400'
                    : isAuto
                    ? 'bg-sky-500/10 dark:bg-amber-500/15 border-sky-500/30 dark:border-amber-500/30 text-sky-600 dark:text-amber-400'
                    : 'bg-emerald-500/10 dark:bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                <Brain className="w-3.5 h-3.5 animate-pulse" />
              </div>
              <div className="flex items-center gap-2 p-3.5 bg-[#F8FAFC] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl rounded-tl-none w-fit text-xs text-[#334155] dark:text-slate-300 shadow-sm">
                <span>{isOnline ? 'Contacting cloud model...' : 'Searching documents...'}</span>
                <span className="inline-flex gap-0.5">
                  <span className={`w-1 h-1 rounded-full animate-bounce [animation-delay:-0.2s] ${isOnline ? 'bg-violet-500' : isAuto ? 'bg-sky-500' : 'bg-emerald-500'}`} />
                  <span className={`w-1 h-1 rounded-full animate-bounce [animation-delay:-0.1s] ${isOnline ? 'bg-violet-500' : isAuto ? 'bg-sky-500' : 'bg-emerald-500'}`} />
                  <span className={`w-1 h-1 rounded-full animate-bounce ${isOnline ? 'bg-violet-500' : isAuto ? 'bg-sky-500' : 'bg-emerald-500'}`} />
                </span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Floating Scroll to Bottom Button */}
        {showScrollBottom && (
          <div className="flex justify-center -mt-1 shrink-0">
            <button
              type="button"
              onClick={scrollToBottomSmooth}
              className="px-3 py-1 rounded-full border border-[#E2E8F0] dark:border-slate-700 bg-[#FFFFFF]/95 dark:bg-slate-900/95 text-[11px] font-medium text-[#0F172A] dark:text-slate-200 shadow-md hover:border-blue-500/50 hover:text-blue-600 dark:hover:text-blue-400 transition"
            >
              ↓ Scroll to bottom
            </button>
          </div>
        )}

        {/* Starter Prompts + Study Mode Preset Pills (Only on fresh/new chat before conversation starts) */}
        {!messages.some((m) => m.role === 'user') && !streamingActive && !loading && (
          <div className="space-y-1.5 shrink-0">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wider pl-1 shrink-0">
                Try:
              </span>
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    updateDraft(prompt);
                    textareaRef.current?.focus();
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 border border-[#E2E8F0] dark:border-slate-800 bg-[#FFFFFF] dark:bg-slate-900/90 text-[#334155] dark:text-slate-300 hover:border-blue-500/50 hover:text-blue-600 dark:hover:text-blue-400 transition"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <span className="text-[10px] text-slate-500 font-medium uppercase tracking-wider pl-1 shrink-0">
              Study Mode:
            </span>
            {STUDY_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setStudyMode(mode.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 transition ${
                  studyMode === mode.id
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30 font-semibold'
                    : 'bg-slate-900/80 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
                title={mode.desc}
              >
                {mode.label}
              </button>
            ))}
            </div>
          </div>
        )}

        {/* Attached PDF / Upload Status Banner */}
        {aiMode !== 'ONLINE' && (scope || uploadingPdf || uploadNotice) && (
          <div className="flex flex-wrap items-center gap-2 px-1 shrink-0">
            {uploadingPdf && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-500/15 border border-blue-500/30 text-blue-300 rounded-lg text-[11px]">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Indexing PDF pages with local Ollama...</span>
              </span>
            )}
            {scope && !uploadingPdf && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded-lg text-[11px]">
                <FileText className="w-3 h-3" />
                <span>
                  Asking from:{' '}
                  <strong>
                    {documents.find((d) => d.id === scope)?.fileName || 'Selected PDF'}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setScope('')}
                  className="p-0.5 hover:bg-emerald-500/20 rounded text-emerald-200"
                  title="Clear PDF filter (search all notes)"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {uploadNotice && (
              <span
                className={`text-[11px] px-2.5 py-1 rounded-lg border ${
                  uploadNotice.type === 'error'
                    ? 'bg-red-500/15 border-red-500/30 text-red-300'
                    : 'bg-blue-500/10 border-blue-500/25 text-blue-300'
                }`}
              >
                {uploadNotice.text}
              </span>
            )}
          </div>
        )}

        {/* Attached File Chips (Online Mode) */}
        {aiMode === 'ONLINE' && onlineAttachments.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-1 shrink-0">
            {onlineAttachments.map((att) => (
              <span
                key={att.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-500/10 border border-violet-500/30 text-[11px] text-violet-700 dark:text-violet-200 max-w-[220px]"
              >
                <FileText className="w-3 h-3 text-violet-500 shrink-0" />
                <span className="truncate">{att.fileName}</span>
                <button
                  type="button"
                  onClick={() =>
                    setOnlineAttachments((prev) => prev.filter((item) => item.id !== att.id))
                  }
                  className="text-slate-400 hover:text-red-400 shrink-0"
                  title="Remove attachment"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Input Bar */}
        <form onSubmit={handleSend} className="w-full min-w-0 flex gap-2 shrink-0 items-center pb-1">
          <input
            ref={pdfInputRef}
            type="file"
            multiple={aiMode === 'ONLINE'}
            accept={
              aiMode === 'ONLINE'
                ? '.pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/*'
                : '.pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/*'
            }
            className="hidden"
            onChange={(e) => {
              if (aiMode === 'ONLINE') {
                handleOnlineAttachments(e.target.files);
              } else {
                const file = e.target.files?.[0];
                if (file) handleChatPdfUpload(file);
              }
            }}
          />
          <button
            type="button"
            disabled={loading || uploadingPdf}
            onClick={() => pdfInputRef.current?.click()}
            className="p-2.5 sm:p-3 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-blue-500/50 text-slate-300 hover:text-blue-400 disabled:opacity-50 rounded-xl transition shrink-0"
            title={
              aiMode === 'ONLINE'
                ? 'Attach PDF, DOC/DOCX, TXT, or Image'
                : 'Upload PDF or handwritten note image (PNG/JPG)'
            }
          >
            {uploadingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
            ) : (
              <>
                <Plus className="w-4 h-4 md:hidden" />
                <Paperclip className="w-4 h-4 hidden md:block" />
              </>
            )}
          </button>
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleInputKeyDown}
            placeholder={
              isCompactMobile
                ? 'Ask your notes or web...'
                : aiMode === 'ONLINE'
                ? 'Ask anything or attach a PDF, doc, or image...'
                : aiMode === 'AUTO'
                ? `Auto mode: searches offline notes first, then Online AI if needed (${STUDY_MODES.find((m) => m.id === studyMode)?.label})...`
                : scope
                ? `Ask about "${documents.find((d) => d.id === scope)?.fileName || 'attached PDF'}"...`
                : `Attach a PDF or ask from your notes (${STUDY_MODES.find((m) => m.id === studyMode)?.label})...`
            }
            disabled={loading}
            className={`flex-1 min-w-0 min-h-[42px] max-h-28 resize-none overflow-y-auto bg-[#FFFFFF] dark:bg-slate-900 border rounded-xl px-3 sm:px-4 py-2.5 text-xs text-[#0F172A] dark:text-white placeholder-[#64748B] dark:placeholder-slate-500 focus:outline-none transition ${
              isOnline
                ? 'border-[#E2E8F0] dark:border-violet-500/35 focus:border-violet-500'
                : 'border-[#E2E8F0] dark:border-emerald-500/30 focus:border-emerald-500'
            }`}
          />
          <button
            type="button"
            disabled={loading}
            onClick={handleToggleVoice}
            className={`p-2.5 sm:p-3 rounded-xl border transition shrink-0 ${
              listening
                ? 'bg-red-600/20 border-red-500/60 text-red-400 animate-pulse'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-800 hover:border-purple-500/50 text-slate-300 hover:text-purple-400'
            } disabled:opacity-50`}
            title={listening ? 'Stop voice dictation' : 'Ask with voice (Microphone)'}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          {loading ? (
            <button
              type="button"
              onClick={handleStopGenerating}
              className="px-3 sm:px-5 py-2.5 sm:py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition shadow-lg shadow-red-600/20 shrink-0"
              title="Stop generating"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim() && !(aiMode === 'ONLINE' && onlineAttachments.length > 0)}
              className={`px-3 sm:px-5 py-2.5 sm:py-3 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition shadow-lg shrink-0 ${
                isOnline
                  ? 'bg-violet-600 hover:bg-violet-500 shadow-violet-600/20'
                  : 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20'
              }`}
              title="Send"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden min-[400px]:inline">Ask</span>
            </button>
          )}
        </form>
      </div>

      <QuizModal
        isOpen={quizOpen}
        onClose={() => setQuizOpen(false)}
        documents={documents}
        activeThreadId={activeThreadId}
        scope={scope}
        aiMode={aiMode}
        onlineBaseUrl={onlineBaseUrl}
        onlineModel={onlineModel}
        onlineApiKey={onlineApiKey}
      />
    </div>
  );
}
