import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  getAllLocalDocuments,
  saveLocalDocument,
  deleteLocalDocument,
} from '../services/localDocStore';
import ConfirmModal from './ConfirmModal';
import Toast from './Toast';
import {
  Upload,
  FileText,
  Image as ImageIcon,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Layers,
  X,
  Loader2,
  Clock,
  Sparkles,
  Cloud,
  HardDrive,
} from 'lucide-react';

const INGESTION_STAGES = [
  { label: 'Uploading & checking file...', pct: 22 },
  { label: 'Extracting text / running local OCR...', pct: 52 },
  { label: 'Generating vector embeddings via Ollama...', pct: 80 },
  { label: 'Saving chunks & updating vault...', pct: 94 },
];

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatElapsed(seconds) {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs < 10 ? '0' : ''}${secs}s`;
}

function isSupportedFile(file) {
  if (!file || !file.name) return false;
  const lower = file.name.toLowerCase();
  return (
    lower.endsWith('.pdf') ||
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp')
  );
}

export default function DocumentLibrary() {
  const { user } = useAuth();
  const userScope = user?.id != null ? String(user.id) : (user?.username || 'anon');
  const [documents, setDocuments] = useState([]);
  const [queue, setQueue] = useState([]); // [{ id, file, status, message, extractionMethod }]
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [totalRunCount, setTotalRunCount] = useState(0);
  const [message, setMessage] = useState(null);
  const [recentDocId, setRecentDocId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState(null);
  const [ocrMode, setOcrMode] = useState(() => localStorage.getItem('ocrMode') || 'AUTO');
  const [storageSide, setStorageSide] = useState(() => localStorage.getItem('storageSide') || 'SERVER');

  const fileInputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const cancelledRef = useRef(false);

  const savedOnlineApiKey =
    typeof window !== 'undefined' ? (localStorage.getItem(`onlineApiKey_${userScope}`) || '').trim() : '';
  const savedOnlineModel =
    typeof window !== 'undefined'
      ? localStorage.getItem(`onlineModel_${userScope}`) || 'gemini-3.5-flash-lite'
      : 'gemini-3.5-flash-lite';
  const savedOnlineBaseUrl =
    typeof window !== 'undefined'
      ? localStorage.getItem(`onlineBaseUrl_${userScope}`) || 'https://generativelanguage.googleapis.com/v1beta/openai'
      : '';

  useEffect(() => {
    loadDocuments();
  }, []);

  // Live elapsed timer while uploading / ingesting
  useEffect(() => {
    if (!uploading) {
      setElapsedSeconds(0);
      return;
    }
    setElapsedSeconds(0);
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [uploading]);

  const loadDocuments = async () => {
    try {
      const [serverRes, localDocs] = await Promise.all([
        api.get('/documents').catch(() => ({ data: { documents: [] } })),
        getAllLocalDocuments(),
      ]);
      const serverDocs = (serverRes.data?.documents || []).map((d) => ({
        ...d,
        storageSide: d.storageSide || 'SERVER',
      }));
      const merged = [...serverDocs, ...localDocs].sort(
        (a, b) => new Date(b.uploadedAt || 0) - new Date(a.uploadedAt || 0)
      );
      setDocuments(merged);
    } catch (err) {
      console.error('Failed to load documents:', err);
    }
  };

  const addFilesToQueue = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    const valid = [];
    const rejectedNames = [];

    for (const f of incoming) {
      if (isSupportedFile(f)) {
        valid.push(f);
      } else {
        rejectedNames.push(f.name);
      }
    }

    if (valid.length > 0) {
      setQueue((prev) => {
        const existingKeys = new Set(prev.map((item) => `${item.file.name}::${item.file.size}`));
        const additions = valid
          .filter((f) => !existingKeys.has(`${f.name}::${f.size}`))
          .map((f) => ({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            file: f,
            status: 'queued',
            message: null,
            extractionMethod: null,
          }));
        return [...prev, ...additions];
      });
      setMessage(null);
    }

    if (rejectedNames.length > 0) {
      setToast({
        type: 'error',
        title: 'Unsupported file skipped',
        text: `Skipped: ${rejectedNames.join(', ')}. Only PDF, PNG, JPG, and WEBP are supported.`,
      });
    }
  };

  const handleFileChange = (e) => {
    addFilesToQueue(e.target.files);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveQueueItem = (id) => {
    if (uploading) return;
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearQueue = () => {
    if (uploading) return;
    setQueue([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!uploading) setIsDragging(true);
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!uploading) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (uploading) return;
    addFilesToQueue(e.dataTransfer?.files);
  };

  const updateQueueItem = (id, patch) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const uploadSingleItem = async (item, forceReindex = false) => {
    const formData = new FormData();
    formData.append('file', item.file);
    formData.append('ocrMode', ocrMode);
    if (ocrMode !== 'OFFLINE' && savedOnlineApiKey) {
      formData.append('onlineApiKey', savedOnlineApiKey);
      formData.append('onlineModel', savedOnlineModel);
      formData.append('onlineBaseUrl', savedOnlineBaseUrl);
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (storageSide === 'LOCAL') {
      const res = await api.post('/documents/extract-preview', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        signal: controller.signal,
      });
      const data = res.data;
      const localRecord = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        fileName: data.fileName || item.file.name,
        pageCount: data.pageCount || 1,
        chunkCount: data.chunkCount || 1,
        fileSize: data.fileSize || item.file.size,
        uploadedAt: new Date().toISOString(),
        extractionMethod: data.extractionMethod || 'Local IndexedDB',
        storageSide: 'LOCAL',
        pages: data.pages || [],
      };
      await saveLocalDocument(localRecord);
      return localRecord;
    }

    const url = forceReindex ? '/documents/upload?forceReindex=true' : '/documents/upload';
    const res = await api.post(url, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      signal: controller.signal,
    });
    return res.data.document;
  };

  const handleStartIngestion = async (e) => {
    e.preventDefault();
    const pendingItems = queue.filter((item) => item.status === 'queued');
    if (pendingItems.length === 0 || uploading) return;

    cancelledRef.current = false;
    setUploading(true);
    setMessage(null);
    setTotalRunCount(pendingItems.length);

    let successCount = 0;
    let errorCount = 0;
    let duplicateCount = 0;

    try {
      for (let i = 0; i < pendingItems.length; i++) {
        if (cancelledRef.current) break;

        const item = pendingItems[i];
        setActiveIndex(i + 1);
        updateQueueItem(item.id, { status: 'ingesting', message: 'Processing...' });

        try {
          const doc = await uploadSingleItem(item, false);
          successCount++;
          const methodNote = doc.extractionMethod ? ` · ${doc.extractionMethod}` : '';
          updateQueueItem(item.id, {
            status: 'done',
            message: `${doc.pageCount} pages, ${doc.chunkCount} chunks${methodNote}`,
            extractionMethod: doc.extractionMethod || null,
          });
          await loadDocuments();
          if (doc?.id) {
            setRecentDocId(doc.id);
            setTimeout(() => setRecentDocId(null), 3500);
          }
        } catch (err) {
          if (
            cancelledRef.current ||
            err.name === 'CanceledError' ||
            err.name === 'AbortError' ||
            err.code === 'ERR_CANCELED'
          ) {
            updateQueueItem(item.id, { status: 'cancelled', message: 'Cancelled by user' });
            break;
          } else if (err.response?.status === 409) {
            duplicateCount++;
            updateQueueItem(item.id, {
              status: 'duplicate',
              message: err.response?.data?.message || 'Already indexed (duplicate)',
            });
          } else {
            errorCount++;
            updateQueueItem(item.id, {
              status: 'error',
              message: err.response?.data?.message || 'Failed to ingest file.',
            });
          }
        }
      }

      if (cancelledRef.current) {
        setQueue((prev) =>
          prev.map((it) =>
            it.status === 'queued'
              ? { ...it, status: 'cancelled', message: 'Skipped (cancelled)' }
              : it
          )
        );
        setMessage({ type: 'info', text: 'Ingestion cancelled.' });
        setToast({
          type: 'success',
          title: 'Ingestion cancelled',
          text: 'Upload and processing aborted cleanly.',
        });
        await loadDocuments();
      } else {
        const parts = [`${successCount}/${pendingItems.length} ingested`];
        if (duplicateCount > 0) parts.push(`${duplicateCount} duplicate`);
        if (errorCount > 0) parts.push(`${errorCount} failed`);
        const summary = parts.join(' · ');

        setMessage({
          type: errorCount > 0 && successCount === 0 ? 'error' : 'success',
          text: `Queue finished: ${summary}.`,
        });
        setToast({
          type: errorCount > 0 && successCount === 0 ? 'error' : 'success',
          title: 'Ingestion complete',
          text: summary,
        });
      }
    } finally {
      abortControllerRef.current = null;
      setUploading(false);
      setActiveIndex(0);
      setTotalRunCount(0);
    }
  };

  const handleReindexItem = async (item) => {
    if (uploading) return;
    cancelledRef.current = false;
    setUploading(true);
    setTotalRunCount(1);
    setActiveIndex(1);
    updateQueueItem(item.id, { status: 'ingesting', message: 'Re-indexing...' });

    try {
      const doc = await uploadSingleItem(item, true);
      const methodNote = doc.extractionMethod ? ` · ${doc.extractionMethod}` : '';
      updateQueueItem(item.id, {
        status: 'done',
        message: `Re-indexed: ${doc.pageCount} pages, ${doc.chunkCount} chunks${methodNote}`,
        extractionMethod: doc.extractionMethod || null,
      });
      await loadDocuments();
      if (doc?.id) {
        setRecentDocId(doc.id);
        setTimeout(() => setRecentDocId(null), 3500);
      }
      setToast({
        type: 'success',
        title: 'Document re-indexed',
        text: `"${doc.fileName}" (${doc.chunkCount} chunks)`,
        detail: doc.extractionMethod ? `Extractor: ${doc.extractionMethod}` : null,
      });
    } catch (err) {
      if (err.name === 'CanceledError' || err.name === 'AbortError' || err.code === 'ERR_CANCELED') {
        updateQueueItem(item.id, { status: 'cancelled', message: 'Cancelled by user' });
      } else {
        updateQueueItem(item.id, {
          status: 'error',
          message: err.response?.data?.message || 'Re-index failed.',
        });
      }
    } finally {
      abortControllerRef.current = null;
      setUploading(false);
      setActiveIndex(0);
      setTotalRunCount(0);
    }
  };

  const handleCancelIngestion = () => {
    cancelledRef.current = true;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handleDeleteClick = (doc) => {
    setDeleteTarget({ id: doc.id, fileName: doc.fileName, storageSide: doc.storageSide });
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      if (deleteTarget.storageSide === 'LOCAL') {
        await deleteLocalDocument(deleteTarget.id);
      } else {
        await api.delete(`/documents/${deleteTarget.id}`);
      }
      const removedName = deleteTarget.fileName;
      setDeleteTarget(null);
      await loadDocuments();
      setToast({
        type: 'success',
        title: 'Document deleted',
        text: `"${removedName}" was removed.`,
      });
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to delete document.';
      const rootCause = err.response?.data?.rootCause;
      setDeleteTarget(null);
      setToast({
        type: 'error',
        title: 'Delete failed',
        text: msg,
        detail: rootCause ? `Root cause: ${rootCause}` : null,
      });
    } finally {
      setDeleting(false);
    }
  };

  const stageIndex =
    elapsedSeconds < 2 ? 0 : elapsedSeconds < 8 ? 1 : elapsedSeconds < 20 ? 2 : 3;
  const activeStage = INGESTION_STAGES[stageIndex];
  const queuedCount = queue.filter((item) => item.status === 'queued').length;
  const activeItem = queue.find((item) => item.status === 'ingesting');

  return (
    <div className="max-w-5xl mx-auto w-full px-4 py-6 space-y-6">
      {/* Upload Box */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400">
            <Upload className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white tracking-tight">Ingest Study Material</h2>
            <p className="text-xs text-slate-400">
              Select or drop multiple PDFs, handwritten scans, or notebook photos — ingested sequentially to protect 8 GB RAM.
            </p>
          </div>
        </div>

        {message && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              message.type === 'success'
                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                : message.type === 'info'
                ? 'bg-blue-500/10 border border-blue-500/30 text-blue-400'
                : 'bg-red-500/10 border border-red-500/30 text-red-400'
            }`}
          >
            {message.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        <form onSubmit={handleStartIngestion} className="space-y-4">
          {/* Animated Multi-File Dropzone (Compacts to slim "Add more files" bar when queue is active) */}
          {queue.length > 0 || uploading ? (
            <label
              onDragOver={handleDragOver}
              onDragEnter={handleDragEnter}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-dashed transition-all bg-slate-950/40 ${
                uploading
                  ? 'opacity-50 cursor-not-allowed border-slate-800'
                  : isDragging
                  ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-500/5 cursor-copy'
                  : 'border-slate-800 hover:border-blue-500/50 cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400">
                  <Upload className="w-4 h-4" />
                </div>
                <span className="text-xs font-medium text-slate-200">
                  {uploading
                    ? 'Ingestion in progress...'
                    : isDragging
                    ? 'Drop files to add to queue'
                    : 'Add more files (.pdf, .png, .jpg, .webp)'}
                </span>
              </div>
              {!uploading && (
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700 text-[11px] font-medium shrink-0">
                  Browse
                </span>
              )}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                disabled={uploading}
                accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          ) : (
            <label
              onDragOver={handleDragOver}
              onDragEnter={handleDragEnter}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`relative overflow-hidden border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center gap-2.5 transition-all duration-200 bg-slate-950/40 ${
                isDragging
                  ? 'scale-[1.01] border-blue-500 ring-4 ring-blue-500/15 bg-blue-500/5 cursor-copy'
                  : 'border-slate-800 hover:border-blue-500/50 hover:scale-[1.005] cursor-pointer'
              }`}
            >
              {isDragging && (
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-blue-500/10 to-transparent animate-shimmer" />
              )}

              <div
                className={`p-3.5 rounded-xl border transition-all duration-200 ${
                  isDragging
                    ? 'bg-blue-500/20 border-blue-400 text-blue-300 animate-pulse scale-110'
                    : 'bg-blue-500/10 border-blue-500/20 text-blue-400'
                }`}
              >
                <Upload className="w-6 h-6" />
              </div>

              <p className="text-xs font-medium text-slate-200 text-center">
                {isDragging
                  ? 'Drop your study files here to add them to the queue!'
                  : 'Click or drag & drop one or more PDFs / handwritten note images'}
              </p>
              <span className="text-[11px] text-slate-500 font-mono text-center">
                Multi-file supported · .pdf (typed or scanned/handwritten) and .png / .jpg / .webp
              </span>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                disabled={uploading}
                accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          )}

          {/* Upload Queue List */}
          {queue.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-200">
                  Ingestion Queue ({queue.length} {queue.length === 1 ? 'file' : 'files'})
                  {queuedCount > 0 && !uploading ? ` · ${queuedCount} ready` : ''}
                </span>
                {!uploading && (
                  <button
                    type="button"
                    onClick={handleClearQueue}
                    className="text-[11px] text-slate-400 hover:text-red-400 transition"
                  >
                    Clear queue
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-800/70 max-h-60 overflow-y-auto">
                {queue.map((item) => {
                  const isImg = !item.file.name.toLowerCase().endsWith('.pdf');
                  return (
                    <div
                      key={item.id}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-3 transition ${
                        item.status === 'ingesting' ? 'bg-blue-500/10' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="p-2 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 shrink-0">
                          {isImg ? (
                            <ImageIcon className="w-4 h-4" />
                          ) : (
                            <FileText className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-medium text-slate-100 truncate">
                              {item.file.name}
                            </p>
                            <span className="text-[10px] font-mono text-slate-500 shrink-0">
                              {formatBytes(item.file.size)}
                            </span>
                          </div>
                          {item.message && (
                            <p
                              className={`text-[11px] truncate mt-0.5 ${
                                item.status === 'error'
                                  ? 'text-red-400'
                                  : item.status === 'done'
                                  ? 'text-emerald-400'
                                  : item.status === 'duplicate'
                                  ? 'text-amber-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {item.message}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.status === 'queued' && (
                          <span className="px-2 py-0.5 text-[10px] rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                            Queued
                          </span>
                        )}
                        {item.status === 'ingesting' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            Ingesting
                          </span>
                        )}
                        {item.status === 'done' && (
                          <span className="px-2 py-0.5 text-[10px] rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            Done
                          </span>
                        )}
                        {item.status === 'duplicate' && (
                          <>
                            <span className="px-2 py-0.5 text-[10px] rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              Duplicate
                            </span>
                            {!uploading && (
                              <button
                                type="button"
                                onClick={() => handleReindexItem(item)}
                                className="px-2 py-0.5 text-[10px] rounded bg-amber-600 hover:bg-amber-500 text-white font-medium transition"
                              >
                                Re-index
                              </button>
                            )}
                          </>
                        )}
                        {item.status === 'error' && (
                          <span className="px-2 py-0.5 text-[10px] rounded-full bg-red-500/15 text-red-400 border border-red-500/30">
                            Error
                          </span>
                        )}
                        {item.status === 'cancelled' && (
                          <span className="px-2 py-0.5 text-[10px] rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                            Cancelled
                          </span>
                        )}

                        {!uploading && (
                          <button
                            type="button"
                            onClick={() => handleRemoveQueueItem(item.id)}
                            className="p-1 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition"
                            title="Remove from queue"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Active Multi-Stage Ingestion Card + Live Elapsed Timer */}
          {uploading && (
            <div className="relative overflow-hidden rounded-xl border border-blue-500/35 bg-slate-950/80 p-4 space-y-3 shadow-md">
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-blue-500/10 to-transparent animate-shimmer" />

              <div className="relative flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Loader2 className="w-4 h-4 text-blue-400 animate-spin shrink-0" />
                  <span className="text-xs font-semibold text-blue-300 truncate">
                    {totalRunCount > 1 ? `[${activeIndex}/${totalRunCount}] ` : ''}
                    {activeItem ? `${activeItem.file.name} — ` : ''}
                    {activeStage.label}
                  </span>
                </div>

                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-[11px] font-mono text-blue-300 shrink-0">
                  <Clock className="w-3 h-3 animate-pulse" />
                  Elapsed: {formatElapsed(elapsedSeconds)}
                </span>
              </div>

              {/* Animated Striped Progress Bar */}
              <div className="relative w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-blue-600 animate-stripes h-full rounded-full transition-all duration-700 ease-out"
                  style={{ width: `${activeStage.pct}%` }}
                />
              </div>

              {/* Stage Step Pills */}
              <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
                {['1. Upload', '2. Extract / OCR', '3. Embeddings', '4. Save Vault'].map((stepLabel, idx) => {
                  const isDone = idx < stageIndex;
                  const isCurrent = idx === stageIndex;
                  return (
                    <div
                      key={stepLabel}
                      className={`px-2 py-1 rounded-lg text-[10px] font-medium border text-center transition ${
                        isCurrent
                          ? 'bg-blue-500/20 border-blue-500/40 text-blue-300 animate-pulse'
                          : isDone
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          : 'bg-slate-900 border-slate-800 text-slate-500'
                      }`}
                    >
                      {stepLabel}
                    </div>
                  );
                })}
              </div>

              <p className="relative text-[11px] text-slate-400 flex items-start gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Processing one file at a time (8 GB RAM safe). Large or handwritten/scanned PDFs may take longer depending on page count.
                </span>
              </p>
            </div>
          )}

          {/* Storage Target Selector: Server Side (max 2, 7d) vs Local Browser (IndexedDB) */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-950/60 border border-slate-800">
            <div className="space-y-0.5">
              <span className="text-[11px] font-semibold text-slate-200 block">
                Storage Location
              </span>
              <span className="text-[10px] text-slate-400 block">
                {storageSide === 'SERVER'
                  ? 'Server Side: Syncs across devices (max 2 docs · auto-expires after 7 days).'
                  : 'User Side (IndexedDB): Saved permanently on this browser (no 7-day limit).'}
              </span>
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-900 border border-slate-800 rounded-lg">
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  setStorageSide('SERVER');
                  localStorage.setItem('storageSide', 'SERVER');
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                  storageSide === 'SERVER'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Cloud className="w-3 h-3" />
                <span>Server Side (7d)</span>
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  setStorageSide('LOCAL');
                  localStorage.setItem('storageSide', 'LOCAL');
                }}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                  storageSide === 'LOCAL'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <HardDrive className="w-3 h-3" />
                <span>Local (IndexedDB)</span>
              </button>
            </div>
          </div>

          {/* Handwritten / Low-Text Extraction Mode Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-950/60 border border-slate-800">
            <div className="space-y-0.5">
              <span className="text-[11px] font-semibold text-slate-200 block">
                Handwritten / Low-Text OCR Mode
              </span>
              <span className="text-[10px] text-slate-400 block">
                {ocrMode === 'ONLINE' && !savedOnlineApiKey
                  ? 'No Online API key saved — will automatically fall back to Offline Vision (Ollama).'
                  : ocrMode === 'ONLINE'
                  ? `Uses ${savedOnlineModel} for scanned/handwritten pages (with Offline fallback).`
                  : ocrMode === 'OFFLINE'
                  ? '100% local Ollama Vision (qwen2.5vl:3b) for scanned/handwritten pages.'
                  : savedOnlineApiKey
                  ? `Smart mode: PDFTextStripper first, then ${savedOnlineModel} or Ollama fallback.`
                  : 'Smart mode: PDFTextStripper first, then local Ollama Vision (qwen2.5vl:3b).'}
              </span>
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-900 border border-slate-800 rounded-lg">
              {[
                { id: 'AUTO', label: 'Auto (Smart)' },
                { id: 'OFFLINE', label: 'Offline Vision' },
                { id: 'ONLINE', label: 'Online AI' },
              ].map((opt) => {
                const active = ocrMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={uploading}
                    onClick={() => {
                      setOcrMode(opt.id);
                      localStorage.setItem('ocrMode', opt.id);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            {uploading && (
              <button
                type="button"
                onClick={handleCancelIngestion}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-red-500/15 text-slate-700 dark:text-slate-300 hover:text-red-400 border border-slate-200 dark:border-slate-700 hover:border-red-500/40 transition"
                title="Cancel active upload / OCR / embedding"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}

            <button
              type="submit"
              disabled={queuedCount === 0 || uploading}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition shadow-lg shadow-blue-600/20"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>
                    Ingesting{totalRunCount > 1 ? ` (${activeIndex}/${totalRunCount})` : ''}... ({formatElapsed(elapsedSeconds)})
                  </span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {queuedCount > 1 ? `Ingest Queue (${queuedCount} files)` : 'Ingest Document'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Documents Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-400" />
            <h3 className="text-sm font-bold text-white tracking-tight">Your Document Vault</h3>
            <span className="text-xs text-slate-500">({documents.length} files)</span>
          </div>
          <button
            onClick={loadDocuments}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="p-3">File Name</th>
                <th className="p-3">Storage</th>
                <th className="p-3">Pages</th>
                <th className="p-3">Chunks</th>
                <th className="p-3">Size</th>
                <th className="p-3">Uploaded / Expiry</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {documents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500 text-xs">
                    No documents uploaded yet. Upload your first PDF above.
                  </td>
                </tr>
              ) : (
                documents.map((doc) => {
                  const isNew = doc.id === recentDocId;
                  const isLocal = doc.storageSide === 'LOCAL';
                  const daysLeft =
                    !isLocal && doc.expiresAt
                      ? Math.max(
                          0,
                          Math.ceil(
                            (new Date(doc.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
                          )
                        )
                      : null;
                  return (
                    <tr
                      key={doc.id}
                      className={`hover:bg-slate-800/40 transition ${
                        isNew ? 'animate-vault-entry' : ''
                      }`}
                    >
                      <td className="p-3 font-medium text-slate-200 flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
                        <span className="truncate max-w-xs">{doc.fileName}</span>
                        {isNew && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                            New
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        {isLocal ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <HardDrive className="w-2.5 h-2.5" /> Local
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-500/15 text-blue-400 border border-blue-500/30">
                            <Cloud className="w-2.5 h-2.5" /> Server
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-slate-400 font-mono">{doc.pageCount}</td>
                      <td className="p-3 text-slate-400 font-mono">{doc.chunkCount}</td>
                      <td className="p-3 text-slate-500 font-mono">
                        {formatBytes(doc.fileSize)}
                      </td>
                      <td className="p-3 text-slate-500">
                        <div>{new Date(doc.uploadedAt).toLocaleDateString()}</div>
                        <div className="text-[10px] text-slate-400">
                          {isLocal
                            ? 'Saved in browser'
                            : daysLeft !== null
                            ? `Expires in ${daysLeft}d`
                            : '7-day retention'}
                        </div>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => handleDeleteClick(doc)}
                          className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition"
                          title="Delete document"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Delete Document?"
        itemName={deleteTarget?.fileName}
        description="Its extracted pages, disk file, and vector embeddings will be permanently removed from your vault. This action cannot be undone."
        confirmLabel="Delete Document"
        cancelLabel="Cancel"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
