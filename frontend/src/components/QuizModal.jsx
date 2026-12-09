import React, { useState, useEffect } from 'react';
import api from '../services/api';
import {
  X,
  BrainCircuit,
  Sparkles,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Download,
  ChevronLeft,
  ChevronRight,
  Layers,
  ListChecks,
  Loader2,
  AlertCircle,
} from 'lucide-react';

function escapeCsvCell(value) {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  return `"${str.replace(/"/g, '""')}"`;
}

export default function QuizModal({
  isOpen,
  onClose,
  documents = [],
  activeThreadId,
  scope,
  aiMode,
  onlineBaseUrl,
  onlineModel,
  onlineApiKey,
}) {
  const [selectedDocId, setSelectedDocId] = useState('ALL');
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState(5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [viewMode, setViewMode] = useState('MCQ'); // 'MCQ' | 'FLASHCARDS'
  const [answers, setAnswers] = useState({}); // { index: optionIndex }
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (scope && scope !== 'ALL') {
        setSelectedDocId(scope);
      } else if (documents.length === 1) {
        setSelectedDocId(documents[0].id);
      }
      setError('');
    }
  }, [isOpen, scope, documents]);

  if (!isOpen) return null;

  const handleGenerate = async (e) => {
    if (e) e.preventDefault();
    setLoading(true);
    setError('');
    setAnswers({});
    setCardIndex(0);
    setFlipped(false);

    try {
      const payload = {
        docId: selectedDocId === 'ALL' ? null : selectedDocId,
        threadId: activeThreadId || null,
        topic: topic.trim() || null,
        count,
        mode: aiMode || 'OFFLINE',
        onlineBaseUrl: onlineBaseUrl || null,
        onlineModel: onlineModel || null,
        onlineApiKey: onlineApiKey || null,
      };
      const res = await api.post('/quiz/generate', payload);
      const generated = Array.isArray(res.data?.items) ? res.data.items : [];
      if (generated.length === 0) {
        setError('No quiz items could be generated. Try uploading a PDF or entering a specific topic.');
      }
      setItems(generated);
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Failed to generate quiz. Check your PDF or AI connection.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOption = (qIndex, optIndex) => {
    if (answers[qIndex] !== undefined) return; // lock once answered
    setAnswers((prev) => ({ ...prev, [qIndex]: optIndex }));
  };

  const handleResetQuiz = () => {
    setAnswers({});
    setCardIndex(0);
    setFlipped(false);
  };

  const handleExportAnkiCsv = () => {
    if (items.length === 0) return;
    const rows = items.map((item) => {
      const front = item.question || '';
      const backParts = [item.flashcardBack || ''];
      if (item.explanation && item.explanation !== item.flashcardBack) {
        backParts.push(item.explanation);
      }
      return `${escapeCsvCell(front)},${escapeCsvCell(backParts.filter(Boolean).join(' — '))}`;
    });
    const csvContent = 'Front,Back\n' + rows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `study-flashcards-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const answeredCount = Object.keys(answers).length;
  const correctCount = items.reduce((acc, item, idx) => {
    return acc + (answers[idx] === item.correctIndex ? 1 : 0);
  }, 0);

  const currentCard = items[cardIndex] || null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center">
              <BrainCircuit className="w-4 h-4 text-purple-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Quiz Me &amp; Flashcards
              </h2>
              <p className="text-[11px] text-slate-400">
                {aiMode === 'ONLINE'
                  ? `Online AI (${onlineModel || 'configured model'})`
                  : 'Offline Local AI (grounded in your PDFs)'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Config Form */}
        <form
          onSubmit={handleGenerate}
          className="px-5 py-3.5 border-b border-slate-800/80 bg-slate-900/80 flex flex-wrap items-end gap-3 shrink-0"
        >
          <div className="flex-1 min-w-[170px]">
            <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
              Source PDF
            </label>
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
            >
              <option value="ALL">All Available Notes / Thread</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.fileName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 min-w-[180px]">
            <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
              Focus Topic (optional)
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Chapter 3, neural nets..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500"
            />
          </div>

          <div className="w-24">
            <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
              Questions
            </label>
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500"
            >
              {[3, 5, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n} items
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-medium transition shadow-sm"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{items.length > 0 ? 'Regenerate' : 'Generate'}</span>
              </>
            )}
          </button>
        </form>

        {/* Error */}
        {error && (
          <div className="mx-5 mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Mode Switch & Stats Bar */}
        {items.length > 0 && (
          <div className="px-5 py-2.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 bg-slate-950/40 shrink-0">
            <div className="flex items-center gap-1 p-0.5 bg-slate-900 border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('MCQ')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition ${
                  viewMode === 'MCQ'
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5" />
                <span>MCQ Quiz</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('FLASHCARDS')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition ${
                  viewMode === 'FLASHCARDS'
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Flashcards</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {viewMode === 'MCQ' && (
                <span className="text-xs px-2.5 py-1 rounded-lg bg-slate-800/80 text-slate-200 border border-slate-700/70">
                  Score: <strong className="text-emerald-400">{correctCount}</strong> / {items.length}
                  {answeredCount < items.length ? ` (${answeredCount} answered)` : ' (Complete!)'}
                </span>
              )}

              <button
                type="button"
                onClick={handleResetQuiz}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition"
                title="Reset quiz & flashcards"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>

              <button
                type="button"
                onClick={handleExportAnkiCsv}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs transition"
                title="Download flashcards as Anki-compatible CSV"
              >
                <Download className="w-3 h-3" />
                <span>Export Anki .csv</span>
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-3">
              <Loader2 className="w-8 h-8 text-purple-400 animate-spin" />
              <p className="text-xs">Generating study questions and flashcards...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center text-slate-400 space-y-2">
              <BrainCircuit className="w-10 h-10 text-purple-400/50" />
              <p className="text-sm font-medium text-slate-200">
                Ready to test your knowledge
              </p>
              <p className="text-xs max-w-md text-slate-400">
                Choose a source PDF (or enter a focus topic) and click <strong>Generate</strong> to create multiple-choice questions and flip flashcards.
              </p>
            </div>
          ) : viewMode === 'MCQ' ? (
            <div className="space-y-4">
              {items.map((item, qIdx) => {
                const selected = answers[qIdx];
                const isAnswered = selected !== undefined;
                return (
                  <div
                    key={qIdx}
                    className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30 text-[11px] font-semibold shrink-0">
                        Q{qIdx + 1}
                      </span>
                      <p className="text-sm text-slate-100 font-medium leading-relaxed">
                        {item.question}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-0 sm:pl-9">
                      {(item.options || []).map((opt, optIdx) => {
                        const isThisSelected = selected === optIdx;
                        const isCorrect = item.correctIndex === optIdx;

                        let btnClass =
                          'bg-slate-900 border-slate-800 text-slate-300 hover:border-purple-500/50 hover:bg-slate-800/80';
                        if (isAnswered) {
                          if (isCorrect) {
                            btnClass =
                              'bg-emerald-500/15 border-emerald-500/50 text-emerald-200';
                          } else if (isThisSelected) {
                            btnClass = 'bg-red-500/15 border-red-500/50 text-red-200';
                          } else {
                            btnClass = 'bg-slate-900/40 border-slate-800/60 text-slate-500';
                          }
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={isAnswered}
                            onClick={() => handleSelectOption(qIdx, optIdx)}
                            className={`text-left px-3 py-2 rounded-lg border text-xs transition flex items-start gap-2 ${btnClass}`}
                          >
                            <span className="font-semibold shrink-0">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            <span className="flex-1">{opt}</span>
                            {isAnswered && isCorrect && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            )}
                            {isAnswered && isThisSelected && !isCorrect && (
                              <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {isAnswered && item.explanation && (
                      <div className="ml-0 sm:ml-9 p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs text-slate-300">
                        <span className="font-semibold text-purple-300">Explanation: </span>
                        {item.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* FLASHCARDS VIEW */
            currentCard && (
              <div className="flex flex-col items-center justify-center py-4 space-y-5">
                <div className="text-xs text-slate-400">
                  Card <strong className="text-slate-200">{cardIndex + 1}</strong> of {items.length} — Click card to flip
                </div>

                <div
                  onClick={() => setFlipped((f) => !f)}
                  className={`w-full max-w-xl min-h-[220px] p-6 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between select-none shadow-lg ${
                    flipped
                      ? 'bg-purple-950/30 border-purple-500/40'
                      : 'bg-slate-950/90 border-slate-700/80 hover:border-purple-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider">
                    <span className={flipped ? 'text-purple-300 font-semibold' : 'text-slate-400 font-semibold'}>
                      {flipped ? 'Answer / Back' : 'Question / Front'}
                    </span>
                    <span className="text-slate-500">Click to flip</span>
                  </div>

                  <div className="my-auto py-4 text-center space-y-3">
                    {!flipped ? (
                      <p className="text-base font-medium text-slate-100 leading-relaxed">
                        {currentCard.question}
                      </p>
                    ) : (
                      <>
                        <p className="text-base font-semibold text-emerald-300 leading-relaxed">
                          {currentCard.flashcardBack ||
                            currentCard.options?.[currentCard.correctIndex] ||
                            ''}
                        </p>
                        {currentCard.explanation && (
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {currentCard.explanation}
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-500 text-center">
                    {flipped ? 'Showing answer' : 'Tap to reveal answer'}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={cardIndex === 0}
                    onClick={() => {
                      setCardIndex((i) => Math.max(0, i - 1));
                      setFlipped(false);
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-slate-200 transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Previous</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="px-4 py-1.5 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-xs text-purple-200 font-medium transition"
                  >
                    Flip Card
                  </button>

                  <button
                    type="button"
                    disabled={cardIndex >= items.length - 1}
                    onClick={() => {
                      setCardIndex((i) => Math.min(items.length - 1, i + 1));
                      setFlipped(false);
                    }}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-slate-200 transition"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
