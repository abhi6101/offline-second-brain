import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { X, FileText, Bookmark, Loader2 } from 'lucide-react';

export default function PageInspectorModal({ citation, onClose }) {
  const [pageData, setPageData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchPage() {
      if (!citation) return;
      setLoading(true);
      setError('');
      try {
        const res = await api.get(`/documents/${citation.docId}/page/${citation.pageNumber}`);
        setPageData(res.data.page);
      } catch (err) {
        setError('Could not retrieve source page content.');
      } finally {
        setLoading(false);
      }
    }
    fetchPage();
  }, [citation]);

  if (!citation) return null;

  const highlightSnippet = (fullText, snippet) => {
    if (!snippet) return fullText;
    const cleanSnippet = snippet.replace(/\.\.\.$/, '').trim();
    const searchAnchor = cleanSnippet.slice(0, Math.min(80, cleanSnippet.length));
    const idx = fullText.indexOf(searchAnchor);

    if (idx !== -1) {
      const matchLength = Math.min(cleanSnippet.length, fullText.length - idx);
      const before = fullText.slice(0, idx);
      const match = fullText.slice(idx, idx + matchLength);
      const after = fullText.slice(idx + matchLength);

      return (
        <>
          {before}
          <mark className="bg-amber-400/25 text-amber-200 border-b-2 border-amber-400 px-1 py-0.5 rounded font-semibold">
            {match}
          </mark>
          {after}
        </>
      );
    }
    return fullText;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-500/10 border border-blue-500/30 rounded-lg text-blue-400">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">{citation.fileName}</h3>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="font-mono text-blue-400">Page {citation.pageNumber}</span>
                <span>•</span>
                <span>Similarity: {Math.round(citation.score * 100)}%</span>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-3">
          <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-300 text-xs flex items-center gap-2">
            <Bookmark className="w-4 h-4 flex-shrink-0" />
            <span>Below is the full raw text extracted from this page by Apache PDFBox. Cited passages are highlighted in yellow.</span>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
              <span>Loading source page...</span>
            </div>
          ) : error ? (
            <div className="py-8 text-center text-red-400 text-xs">{error}</div>
          ) : (
            <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl font-mono text-xs text-slate-300 leading-relaxed whitespace-pre-wrap select-text">
              {pageData ? highlightSnippet(pageData.pageText, citation.snippet) : 'No text content available.'}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-800 flex justify-end bg-slate-900/60">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-medium transition"
          >
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
}
