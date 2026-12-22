import React, { useState, useEffect } from 'react';
import api from '../services/api';
import Toast from './Toast';
import {
  Target,
  Activity,
  Clock,
  ThumbsUp,
  Play,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Zap,
  SlidersHorizontal,
  Plus,
  Trash2,
  FileText,
  BookmarkCheck,
  ChevronDown,
  Layers
} from 'lucide-react';

export default function EvalDashboard() {
  const [stats, setStats] = useState(null);
  const [evalReport, setEvalReport] = useState(null);
  const [evalLoading, setEvalLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [goldenPairs, setGoldenPairs] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [toast, setToast] = useState(null);

  // Benchmark Tuners
  const [topK, setTopK] = useState(5);
  const [similarityThreshold, setSimilarityThreshold] = useState(0.40);
  const [showPairForm, setShowPairForm] = useState(false);

  // New Golden Pair Form State
  const [newQuery, setNewQuery] = useState('');
  const [newDocId, setNewDocId] = useState('');
  const [newPage, setNewPage] = useState(1);
  const [newAnswer, setNewAnswer] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);

  useEffect(() => {
    loadStats();
    loadHistory();
    loadGoldenPairs();
    loadDocuments();
  }, []);

  const loadStats = async () => {
    try {
      const res = await api.get('/stats');
      setStats(res.data.stats);
    } catch (err) {
      console.error('Failed to load stats:', err);
    }
  };

  const loadHistory = async () => {
    try {
      const res = await api.get('/history');
      setHistory(res.data.history || []);
    } catch (err) {
      console.error('Failed to load history:', err);
    }
  };

  const loadGoldenPairs = async () => {
    try {
      const res = await api.get('/eval/pairs');
      setGoldenPairs(res.data.pairs || []);
    } catch (err) {
      console.error('Failed to load golden test pairs:', err);
    }
  };

  const loadDocuments = async () => {
    try {
      const res = await api.get('/documents');
      const docs = res.data.documents || [];
      setDocuments(docs);
      if (docs.length > 0 && !newDocId) {
        setNewDocId(docs[0].id);
      }
    } catch (err) {
      console.error('Failed to load documents:', err);
    }
  };

  const handleRunBenchmark = async () => {
    setEvalLoading(true);
    try {
      const res = await api.post(`/eval/run?topK=${topK}&similarityThreshold=${similarityThreshold}`);
      setEvalReport(res.data.report);
      loadGoldenPairs();
    } catch (err) {
      setToast({
        type: 'error',
        title: 'Evaluation failed',
        text: err.response?.data?.message || 'Ensure notes are uploaded before running benchmark.',
      });
    } finally {
      setEvalLoading(false);
    }
  };

  const handleSeedSamples = async () => {
    try {
      const res = await api.post('/eval/seed-samples');
      setToast({
        type: 'success',
        title: 'Sample questions seeded',
        text: `Auto-seeded ${res.data.pairsSeeded} golden test questions from your uploaded notes.`,
      });
      loadGoldenPairs();
      handleRunBenchmark();
    } catch (err) {
      setToast({
        type: 'error',
        title: 'Seed failed',
        text: err.response?.data?.message || 'Could not seed sample pairs.',
      });
    }
  };

  const handleAddPair = async (e) => {
    e.preventDefault();
    if (!newQuery.trim() || !newDocId) return;

    setFormSubmitting(true);
    try {
      await api.post('/eval/pairs', {
        queryText: newQuery.trim(),
        docId: newDocId,
        expectedPage: Number(newPage) || 1,
        expectedAnswer: newAnswer.trim() || null,
      });
      setNewQuery('');
      setNewAnswer('');
      setShowPairForm(false);
      loadGoldenPairs();
      setToast({
        type: 'success',
        title: 'Question added',
        text: 'Golden test question added to your benchmark set.',
      });
    } catch (err) {
      setToast({
        type: 'error',
        title: 'Failed to add question',
        text: err.response?.data?.message || 'Failed to add golden test question.',
      });
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeletePair = async (pairId) => {
    try {
      await api.delete(`/eval/pairs/${pairId}`);
      setGoldenPairs((prev) => prev.filter((p) => p.id !== pairId));
    } catch (err) {
      setToast({
        type: 'error',
        title: 'Delete failed',
        text: err.response?.data?.message || 'Failed to delete golden test pair.',
      });
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full px-4 py-6 space-y-6">
      {/* 6 KPI Cards: Including Refusal Rate & Grounding Confidence */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-1 shadow-lg">
          <div className="flex items-center justify-between text-slate-400 text-[11px]">
            <span>Total Queries</span>
            <Activity className="w-3.5 h-3.5 text-blue-400" />
          </div>
          <div className="text-xl font-bold font-mono text-white">
            {stats ? stats.totalQueries : 0}
          </div>
          <p className="text-[10px] text-slate-500">Student sessions</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-1 shadow-lg">
          <div className="flex items-center justify-between text-slate-400 text-[11px]">
            <span>Avg Retrieval</span>
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-xl font-bold font-mono text-white">
            {stats ? stats.avgRetrievalMs : 0} <span className="text-[10px] font-normal text-slate-400">ms</span>
          </div>
          <p className="text-[10px] text-slate-500">PgVector similarity</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-1 shadow-lg">
          <div className="flex items-center justify-between text-slate-400 text-[11px]">
            <span>Avg Generation</span>
            <Clock className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-xl font-bold font-mono text-white">
            {stats ? stats.avgGenerationMs : 0} <span className="text-[10px] font-normal text-slate-400">ms</span>
          </div>
          <p className="text-[10px] text-slate-500">Local Qwen2.5:3b</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-1 shadow-lg">
          <div className="flex items-center justify-between text-slate-400 text-[11px]">
            <span>Satisfaction</span>
            <ThumbsUp className="w-3.5 h-3.5 text-purple-400" />
          </div>
          <div className="text-xl font-bold font-mono text-emerald-400">
            {stats ? stats.satisfactionRate : 100}%
          </div>
          <p className="text-[10px] text-slate-500">
            👍 {stats ? stats.positiveFeedback : 0} | 👎 {stats ? stats.negativeFeedback : 0}
          </p>
        </div>

        {/* Refusal Rate */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-1 shadow-lg">
          <div className="flex items-center justify-between text-slate-400 text-[11px]">
            <span>Refusal Rate</span>
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
          </div>
          <div className="text-xl font-bold font-mono text-rose-400">
            {stats ? stats.refusalRate : 0}%
          </div>
          <p className="text-[10px] text-slate-500">Strict grounding cutoffs</p>
        </div>

        {/* Grounding Confidence Score */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-1 shadow-lg">
          <div className="flex items-center justify-between text-slate-400 text-[11px]">
            <span>Avg Confidence</span>
            <Zap className="w-3.5 h-3.5 text-blue-400" />
          </div>
          <div className="text-xl font-bold font-mono text-blue-400">
            {stats && stats.avgConfidenceScore ? Math.round(stats.avgConfidenceScore * 100) : 0}%
          </div>
          <p className="text-[10px] text-slate-500">Top-1 similarity match</p>
        </div>
      </div>

      {/* Retrieval Benchmark Suite with Hit@K, MRR & Precision@K */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
              <Target className="w-4 h-4 text-blue-400" />
              Retrieval Accuracy & Ranking Benchmark
            </h3>
            <p className="text-xs text-slate-400">
              Evaluates Hit@K, Mean Reciprocal Rank (MRR), and Precision@K against your Golden Question Set.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSeedSamples}
              className="px-3 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-400" />
              <span>Auto-Seed from PDFs</span>
            </button>

            <button
              onClick={handleRunBenchmark}
              disabled={evalLoading}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shadow-lg shadow-blue-600/20"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{evalLoading ? 'Running...' : 'Run Benchmark'}</span>
            </button>
          </div>
        </div>

        {/* Sliders: Top-K and Similarity Threshold */}
        <div className="p-3 bg-slate-950/60 border border-slate-800/80 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">Candidate Top-K:</span>
              <span className="font-mono text-blue-400 font-bold">{topK} chunks</span>
            </div>
            <input
              type="range"
              min="1"
              max="10"
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="w-full accent-blue-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">Similarity Cutoff:</span>
              <span className="font-mono text-blue-400 font-bold">{Math.round(similarityThreshold * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.10"
              max="0.80"
              step="0.05"
              value={similarityThreshold}
              onChange={(e) => setSimilarityThreshold(Number(e.target.value))}
              className="w-full accent-blue-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
            />
          </div>
        </div>

        {/* Benchmark Results Banner */}
        {evalReport && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs">
            <div>
              <span className="text-slate-400 text-[10px] uppercase font-semibold">Hit@{evalReport.k}:</span>
              <div className="text-2xl font-bold font-mono text-emerald-400">{evalReport.hitAtKRate}%</div>
              <p className="text-[10px] text-slate-400">{evalReport.hits} / {evalReport.totalTests} queries</p>
            </div>

            <div>
              <span className="text-slate-400 text-[10px] uppercase font-semibold">MRR (Mean Reciprocal Rank):</span>
              <div className="text-2xl font-bold font-mono text-blue-400">{evalReport.mrr}</div>
              <p className="text-[10px] text-slate-400">Avg rank reciprocal (0.0 to 1.0)</p>
            </div>

            <div>
              <span className="text-slate-400 text-[10px] uppercase font-semibold">Precision@{evalReport.k}:</span>
              <div className="text-2xl font-bold font-mono text-purple-400">{evalReport.precisionAtK}%</div>
              <p className="text-[10px] text-slate-400">Relevant density in Top-{evalReport.k}</p>
            </div>

            <div>
              <span className="text-slate-400 text-[10px] uppercase font-semibold">Avg Retrieval:</span>
              <div className="text-2xl font-bold font-mono text-white">{evalReport.avgRetrievalMs} <span className="text-xs font-normal">ms</span></div>
              <p className="text-[10px] text-slate-400">Local pgvector search</p>
            </div>
          </div>
        )}

        {/* Benchmark Results Table */}
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="p-3">Golden Test Query</th>
                <th className="p-3">Target PDF & Page</th>
                <th className="p-3">Hit Status</th>
                <th className="p-3">Hit Rank</th>
                <th className="p-3">Reciprocal Rank</th>
                <th className="p-3">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {!evalReport || evalReport.results.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-500 text-xs">
                    No benchmark has been run yet. Click "Run Benchmark" above.
                  </td>
                </tr>
              ) : (
                evalReport.results.map((r) => (
                  <tr key={r.pairId} className="hover:bg-slate-800/40 transition">
                    <td className="p-3 font-medium text-slate-200">{r.query}</td>
                    <td className="p-3 text-slate-400">
                      <span className="text-slate-300 font-medium">{r.targetFileName}</span>
                      <span className="text-blue-400 font-mono text-[10px] block">Page {r.targetPage}</span>
                    </td>
                    <td className="p-3">
                      {r.hit ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-bold flex items-center gap-1 w-fit">
                          <CheckCircle2 className="w-3 h-3" />
                          HIT
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/40 text-[10px] font-bold flex items-center gap-1 w-fit">
                          <XCircle className="w-3 h-3" />
                          MISS
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-slate-300 font-mono">
                      {r.hitRank ? `#${r.hitRank}` : '—'}
                    </td>
                    <td className="p-3 text-blue-400 font-mono">
                      {r.reciprocalRank ? r.reciprocalRank : '0.00'}
                    </td>
                    <td className="p-3 text-slate-500 font-mono">{r.retrievalMs} ms</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Golden Question Set Manager */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-white tracking-tight flex items-center gap-2">
              <BookmarkCheck className="w-4 h-4 text-emerald-400" />
              Golden Question Set ({goldenPairs.length} questions)
            </h3>
            <p className="text-xs text-slate-400">
              Ground truth question-to-page pairs used to evaluate retrieval accuracy.
            </p>
          </div>

          <button
            onClick={() => setShowPairForm(!showPairForm)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-white bg-blue-600 hover:bg-blue-500 rounded-xl font-medium transition shadow-md shadow-blue-600/20"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Golden Question</span>
          </button>
        </div>

        {/* Add Question Form */}
        {showPairForm && (
          <form onSubmit={handleAddPair} className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-300">Question Text:</label>
              <input
                type="text"
                value={newQuery}
                onChange={(e) => setNewQuery(e.target.value)}
                placeholder="e.g. How does ATP synthase work in oxidative phosphorylation?"
                required
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-300">Expected Source Document:</label>
                <select
                  value={newDocId}
                  onChange={(e) => setNewDocId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                >
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fileName} ({d.pageCount} pages)
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-300">Expected Target Page Number:</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={newPage}
                  onChange={(e) => setNewPage(e.target.value)}
                  required
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowPairForm(false)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={formSubmitting || !newQuery.trim()}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold"
              >
                {formSubmitting ? 'Saving...' : 'Save Golden Question'}
              </button>
            </div>
          </form>
        )}

        {/* Golden Pairs Table */}
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="p-3">Question</th>
                <th className="p-3">Target Document</th>
                <th className="p-3">Expected Page</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {goldenPairs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-slate-500 text-xs">
                    No golden test questions defined yet. Click "Auto-Seed from PDFs" or add one manually.
                  </td>
                </tr>
              ) : (
                goldenPairs.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/40 transition">
                    <td className="p-3 font-medium text-slate-200">{p.queryText}</td>
                    <td className="p-3 text-slate-300">{p.docFileName}</td>
                    <td className="p-3 font-mono text-blue-400">Page {p.expectedPage}</td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => handleDeletePair(p.id)}
                        className="p-1 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded transition"
                        title="Delete test question"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
