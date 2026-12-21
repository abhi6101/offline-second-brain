import React, { useState, useEffect } from 'react';
import api from '../services/api';
import ConfirmModal from './ConfirmModal';
import {
  ShieldCheck,
  Users,
  FileText,
  Database,
  Activity,
  ToggleLeft,
  ToggleRight,
  Trash2,
  ArrowUpCircle,
  ArrowDownCircle,
  RefreshCw,
  Server,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShieldAlert,
  Zap,
  HardDrive
} from 'lucide-react';

const MAX_DOCS_QUOTA = 25;
const MAX_CHUNKS_QUOTA = 1000;

export default function AdminPanel() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [alertMsg, setAlertMsg] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null); // { type: 'role' | 'delete', userId, username, newRole? }
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    loadAdminData();
  }, []);

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [statsRes, usersRes, healthRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/users'),
        api.get('/admin/health').catch(() => ({ data: null })),
      ]);
      setStats(statsRes.data.stats);
      setUsers(usersRes.data.users);
      if (healthRes.data) {
        setHealth(healthRes.data);
      }
    } catch (err) {
      console.error('Failed to load admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (userId, currentEnabled) => {
    setAlertMsg(null);
    try {
      await api.put(`/admin/users/${userId}/status`, { enabled: !currentEnabled });
      setAlertMsg({ type: 'success', text: `User status successfully updated.` });
      loadAdminData();
    } catch (err) {
      setAlertMsg({
        type: 'error',
        text: err.response?.data?.message || 'Lockout Guard: Failed to update user status.',
      });
    }
  };

  const handleToggleRole = (userId, currentRole) => {
    setAlertMsg(null);
    const newRole = currentRole === 'ROLE_ADMIN' ? 'ROLE_USER' : 'ROLE_ADMIN';
    setConfirmAction({ type: 'role', userId, newRole });
  };

  const handleDeleteUser = (userId, username) => {
    setAlertMsg(null);
    setConfirmAction({ type: 'delete', userId, username });
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction || actionLoading) return;
    setActionLoading(true);
    try {
      if (confirmAction.type === 'role') {
        await api.patch(`/admin/users/${confirmAction.userId}/role`, { role: confirmAction.newRole });
        setAlertMsg({ type: 'success', text: `User role changed to ${confirmAction.newRole}.` });
      } else if (confirmAction.type === 'delete') {
        await api.delete(`/admin/users/${confirmAction.userId}`);
        setAlertMsg({
          type: 'success',
          text: `User "${confirmAction.username}" and all associated data were deleted.`,
        });
      }
      setConfirmAction(null);
      loadAdminData();
    } catch (err) {
      const fallback =
        confirmAction.type === 'role'
          ? 'Lockout Guard: Failed to modify admin role.'
          : 'Lockout Guard: Failed to delete user.';
      setAlertMsg({
        type: 'error',
        text: err.response?.data?.message || fallback,
      });
      setConfirmAction(null);
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto w-full px-4 py-6 space-y-6">
      {/* Admin Header with Live Health Overview */}
      <div className="flex flex-col md:flex-row md:items-center justify-between bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-purple-500/10 border border-purple-500/30 rounded-xl text-purple-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              System Administration Panel
              <span className="px-2 py-0.5 text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/30 rounded-full font-semibold">
                ROLE_ADMIN
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              User quotas, system-wide refusal metrics, lockout guards, and cascade management.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          {health && (
            <div className="px-3 py-1.5 bg-slate-950/80 border border-slate-800 rounded-xl text-xs flex items-center gap-2">
              <Server className="w-3.5 h-3.5 text-blue-400" />
              <span className="text-slate-400 text-[11px]">DB:</span>
              <span className={`font-mono text-[11px] font-bold ${health.database === 'HEALTHY' ? 'text-emerald-400' : 'text-red-400'}`}>
                {health.database}
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-slate-400 text-[11px]">Ollama:</span>
              <span className={`font-mono text-[11px] font-bold ${health.ollama === 'HEALTHY' ? 'text-emerald-400' : 'text-red-400'}`}>
                {health.ollama}
              </span>
            </div>
          )}

          <button
            onClick={loadAdminData}
            className="flex items-center gap-1.5 px-3 py-2 text-xs text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Lockout Guard / Action Feedback Alert Banner */}
      {alertMsg && (
        <div
          className={`p-4 rounded-xl text-xs flex items-center justify-between border ${
            alertMsg.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {alertMsg.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span className="font-medium">{alertMsg.text}</span>
          </div>
          <button
            onClick={() => setAlertMsg(null)}
            className="text-slate-400 hover:text-slate-200 text-xs px-2 py-0.5 rounded"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* System KPI Grid: 8 Cards including Refusal Rate & Confidence */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400">Total Users</span>
            <div className="text-lg font-bold font-mono text-white">{stats.totalUsers}</div>
            <span className="text-[10px] text-emerald-400 font-mono">{stats.activeUsers} active</span>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400">Documents</span>
            <div className="text-lg font-bold font-mono text-white">{stats.totalDocuments}</div>
            <span className="text-[10px] text-slate-500">{stats.totalPages} pages</span>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400">Total Chunks</span>
            <div className="text-lg font-bold font-mono text-white">{stats.totalChunks}</div>
            <span className="text-[10px] text-blue-400 font-mono">768-dim vectors</span>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400">Total Queries</span>
            <div className="text-lg font-bold font-mono text-white">{stats.totalQueries}</div>
            <span className="text-[10px] text-slate-500 font-mono">system inquiries</span>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400">Avg Latency</span>
            <div className="text-lg font-bold font-mono text-white">{stats.avgTotalLatencyMs}ms</div>
            <span className="text-[10px] text-slate-500 font-mono">
              {stats.avgRetrievalMs} / {stats.avgGenerationMs}
            </span>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400">Satisfaction</span>
            <div className="text-lg font-bold font-mono text-emerald-400">{stats.satisfactionRate}%</div>
            <span className="text-[10px] text-slate-500 font-mono">
              👍 {stats.positiveFeedback} | 👎 {stats.negativeFeedback}
            </span>
          </div>

          {/* System Refusal Rate */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400">Refusal Rate</span>
            <div className="text-lg font-bold font-mono text-rose-400">{stats.refusalRate || 0}%</div>
            <span className="text-[10px] text-slate-500 font-mono">low-confidence</span>
          </div>

          {/* Average Confidence */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400">Avg Match</span>
            <div className="text-lg font-bold font-mono text-blue-400">
              {stats.avgConfidenceScore ? Math.round(stats.avgConfidenceScore * 100) : 0}%
            </div>
            <span className="text-[10px] text-slate-500 font-mono">vector cosine</span>
          </div>
        </div>
      )}

      {/* Users Management Table with Quota Progress Bars */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-purple-400" />
            <h3 className="text-sm font-bold text-white tracking-tight">All-Users Directory & Storage Quotas</h3>
            <span className="text-xs text-slate-500">({users.length} accounts)</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="p-3">User</th>
                <th className="p-3">Email</th>
                <th className="p-3">Role</th>
                <th className="p-3">Status</th>
                <th className="p-3">PDF Quota ({MAX_DOCS_QUOTA})</th>
                <th className="p-3">Chunks Quota ({MAX_CHUNKS_QUOTA})</th>
                <th className="p-3">Queries</th>
                <th className="p-3">Refusal</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {users.map((u) => {
                const docPercent = Math.min(100, Math.round((u.documentCount / MAX_DOCS_QUOTA) * 100));
                const chunkPercent = Math.min(100, Math.round(((u.chunkCount || 0) / MAX_CHUNKS_QUOTA) * 100));

                return (
                  <tr key={u.id} className="hover:bg-slate-800/40 transition">
                    <td className="p-3 font-medium text-slate-200">
                      <div>{u.username}</div>
                      <span className="text-[10px] font-mono text-slate-500">ID: {u.id}</span>
                    </td>
                    <td className="p-3">
                      <div className="text-slate-300 text-[11px] truncate max-w-[180px]">
                        {u.email || <span className="text-slate-500 italic">—</span>}
                      </div>
                      <span
                        className={`inline-block mt-0.5 px-1.5 py-0.2 text-[9px] font-semibold rounded-full ${
                          u.emailVerified
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-amber-500/15 text-amber-400'
                        }`}
                      >
                        {u.emailVerified ? 'Verified' : 'Unverified'}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                          u.role === 'ROLE_ADMIN'
                            ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                            : 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                        }`}
                      >
                        {u.role.replace('ROLE_', '')}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                          u.enabled
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-red-500/20 text-red-400'
                        }`}
                      >
                        {u.enabled ? 'Active' : 'Disabled'}
                      </span>
                    </td>

                    {/* PDF Quota Usage */}
                    <td className="p-3">
                      <div className="space-y-1 min-w-[90px]">
                        <div className="flex justify-between text-[10px] font-mono">
                          <span className="text-slate-300">{u.documentCount}/{MAX_DOCS_QUOTA}</span>
                          <span className="text-slate-500">{docPercent}%</span>
                        </div>
                        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${docPercent >= 90 ? 'bg-rose-500' : 'bg-blue-500'}`}
                            style={{ width: `${docPercent}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    {/* Chunk Quota Usage */}
                    <td className="p-3">
                      <div className="space-y-1 min-w-[100px]">
                        <div className="flex justify-between text-[10px] font-mono">
                          <span className="text-slate-300">{u.chunkCount || 0}/{MAX_CHUNKS_QUOTA}</span>
                          <span className="text-slate-500">{chunkPercent}%</span>
                        </div>
                        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${chunkPercent >= 90 ? 'bg-rose-500' : 'bg-purple-500'}`}
                            style={{ width: `${chunkPercent}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    <td className="p-3 text-slate-300 font-mono">{u.queryCount}</td>

                    {/* Refusal Rate */}
                    <td className="p-3">
                      <span className="font-mono text-slate-400 text-[11px]">
                        {u.refusalRate ? `${u.refusalRate}%` : '0%'}
                      </span>
                    </td>

                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Toggle status */}
                        <button
                          onClick={() => handleToggleStatus(u.id, u.enabled)}
                          className={`p-1.5 rounded-lg border transition ${
                            u.enabled
                              ? 'bg-amber-500/10 border-amber-500/30 text-amber-400 hover:bg-amber-500/20'
                              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                          }`}
                          title={u.enabled ? 'Disable user' : 'Enable user'}
                        >
                          {u.enabled ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                        </button>

                        {/* Toggle role */}
                        <button
                          onClick={() => handleToggleRole(u.id, u.role)}
                          className="p-1.5 rounded-lg border bg-purple-500/10 border-purple-500/30 text-purple-400 hover:bg-purple-500/20 transition"
                          title={u.role === 'ROLE_ADMIN' ? 'Demote to Student' : 'Promote to Admin'}
                        >
                          {u.role === 'ROLE_ADMIN' ? (
                            <ArrowDownCircle className="w-4 h-4" />
                          ) : (
                            <ArrowUpCircle className="w-4 h-4" />
                          )}
                        </button>

                        {/* Cascade delete */}
                        <button
                          onClick={() => handleDeleteUser(u.id, u.username)}
                          className="p-1.5 rounded-lg border bg-red-500/10 border-red-500/30 text-red-400 hover:bg-red-500/20 transition"
                          title="Cascade delete user"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        isOpen={!!confirmAction}
        title={confirmAction?.type === 'delete' ? 'Permanently Delete User?' : 'Change User Role?'}
        itemName={
          confirmAction?.type === 'delete' ? confirmAction.username : confirmAction?.newRole
        }
        description={
          confirmAction?.type === 'delete'
            ? 'This will CASCADE DELETE all their documents, PDF files, vector embeddings, query history, and evaluation records.'
            : `Are you sure you want to change this user's role to ${confirmAction?.newRole}?`
        }
        confirmLabel={confirmAction?.type === 'delete' ? 'Delete User' : 'Confirm Role Change'}
        variant={confirmAction?.type === 'delete' ? 'danger' : 'warning'}
        loading={actionLoading}
        onConfirm={executeConfirmedAction}
        onCancel={() => {
          if (!actionLoading) setConfirmAction(null);
        }}
      />
    </div>
  );
}
