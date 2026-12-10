import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import {
  X,
  User,
  Mail,
  GraduationCap,
  Building2,
  FileText,
  MessageSquare,
  HelpCircle,
  BookOpen,
  ShieldCheck,
  KeyRound,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Pencil,
} from 'lucide-react';

export default function ProfileModal({ isOpen, onClose }) {
  const { user, updateUser } = useAuth();
  const [activeSection, setActiveSection] = useState('details'); // 'details' | 'password'
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stats, setStats] = useState({
    documentCount: 0,
    totalPages: 0,
    threadCount: 0,
    queryCount: 0,
  });

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [institution, setInstitution] = useState('');
  const [studyFocus, setStudyFocus] = useState('');
  const [bio, setBio] = useState('');
  const [savedProfile, setSavedProfile] = useState({
    displayName: '',
    email: '',
    institution: '',
    studyFocus: '',
    bio: '',
  });
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    next: false,
    confirm: false,
  });

  const [notice, setNotice] = useState(null); // { type: 'success' | 'error', text }

  useEffect(() => {
    if (!isOpen) return;
    setNotice(null);
    setActiveSection('details');
    setIsEditingProfile(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswords({ current: false, next: false, confirm: false });
    loadProfile();
  }, [isOpen]);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const res = await api.get('/profile');
      const u = res.data.user || user;
      if (u) {
        updateUser(u);
        const nextSaved = {
          displayName: u.displayName || '',
          email: u.email || '',
          institution: u.institution || '',
          studyFocus: u.studyFocus || '',
          bio: u.bio || '',
        };
        setSavedProfile(nextSaved);
        setDisplayName(nextSaved.displayName);
        setEmail(nextSaved.email);
        setInstitution(nextSaved.institution);
        setStudyFocus(nextSaved.studyFocus);
        setBio(nextSaved.bio);
      }
      if (res.data.stats) {
        setStats(res.data.stats);
      }
    } catch (err) {
      setNotice({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to load profile details.',
      });
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const hasProfileChanges =
    displayName !== savedProfile.displayName ||
    email !== savedProfile.email ||
    institution !== savedProfile.institution ||
    studyFocus !== savedProfile.studyFocus ||
    bio !== savedProfile.bio;

  const handleCancelEdit = () => {
    setDisplayName(savedProfile.displayName);
    setEmail(savedProfile.email);
    setInstitution(savedProfile.institution);
    setStudyFocus(savedProfile.studyFocus);
    setBio(savedProfile.bio);
    setIsEditingProfile(false);
    setNotice(null);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!hasProfileChanges) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await api.put('/profile', {
        displayName,
        email,
        institution,
        studyFocus,
        bio,
      });
      const updated = res.data.user;
      if (updated) {
        updateUser(updated);
        const nextSaved = {
          displayName: updated.displayName || '',
          email: updated.email || '',
          institution: updated.institution || '',
          studyFocus: updated.studyFocus || '',
          bio: updated.bio || '',
        };
        setSavedProfile(nextSaved);
        setDisplayName(nextSaved.displayName);
        setEmail(nextSaved.email);
        setInstitution(nextSaved.institution);
        setStudyFocus(nextSaved.studyFocus);
        setBio(nextSaved.bio);
      } else {
        setSavedProfile({ displayName, email, institution, studyFocus, bio });
      }
      setIsEditingProfile(false);
      setNotice({ type: 'success', text: 'Profile saved' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err?.response?.data?.message || 'Could not update profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setNotice(null);

    if (newPassword.length < 6) {
      setNotice({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

    setSaving(true);
    try {
      const res = await api.put('/profile/password', {
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice({ type: 'success', text: res.data.message || 'Password updated.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to update password.',
      });
    } finally {
      setSaving(false);
    }
  };

  const initials = (user?.displayName || user?.username || 'U')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-600 text-white font-bold text-sm flex items-center justify-center shadow-md shadow-blue-600/20">
              {initials}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-100">
                  {user?.displayName || user?.username}
                </h2>
                {user?.role === 'ROLE_ADMIN' ? (
                  <span className="px-1.5 py-0.5 text-[10px] bg-purple-500/20 text-purple-300 border border-purple-500/40 rounded font-semibold flex items-center gap-0.5">
                    <ShieldCheck className="w-3 h-3" />
                    ADMIN
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded font-medium">
                    STUDENT
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                @{user?.username}
                {memberSince ? ` · Joined ${memberSince}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Study Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                <FileText className="w-3.5 h-3.5 text-blue-400" />
                <span>PDFs</span>
              </div>
              <div className="text-lg font-bold text-slate-100">{stats.documentCount}</div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                <span>Pages</span>
              </div>
              <div className="text-lg font-bold text-slate-100">{stats.totalPages}</div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                <MessageSquare className="w-3.5 h-3.5 text-purple-400" />
                <span>Chats</span>
              </div>
              <div className="text-lg font-bold text-slate-100">{stats.threadCount}</div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
                <span>Questions</span>
              </div>
              <div className="text-lg font-bold text-slate-100">{stats.queryCount}</div>
            </div>
          </div>

          {/* Section Switch */}
          <div className="flex items-center gap-1 p-1 bg-slate-950/70 border border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setActiveSection('details');
                setNotice(null);
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition ${
                activeSection === 'details'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Profile Details</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSection('password');
                setNotice(null);
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-medium transition ${
                activeSection === 'password'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Change Password</span>
            </button>
          </div>

          {notice && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                notice.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/15 border-red-500/30 text-red-300'
              }`}
            >
              {notice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              )}
              <span>{notice.text}</span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-10 text-slate-400 gap-2 text-xs">
              <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
              <span>Loading profile...</span>
            </div>
          ) : activeSection === 'details' ? (
            !isEditingProfile ? (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                      <User className="w-3 h-3" />
                      <span>Display Name</span>
                    </div>
                    <div className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 min-h-[34px] flex items-center">
                      {displayName ? (
                        <span>{displayName}</span>
                      ) : (
                        <span className="text-slate-500 italic">Not set</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                      <Mail className="w-3 h-3" />
                      <span>Email</span>
                    </div>
                    <div className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 min-h-[34px] flex items-center">
                      {email ? (
                        <span>{email}</span>
                      ) : (
                        <span className="text-slate-500 italic">Not set</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                      <Building2 className="w-3 h-3" />
                      <span>College / Institution</span>
                    </div>
                    <div className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 min-h-[34px] flex items-center">
                      {institution ? (
                        <span>{institution}</span>
                      ) : (
                        <span className="text-slate-500 italic">Not set</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                      <GraduationCap className="w-3 h-3" />
                      <span>Study Focus / Major</span>
                    </div>
                    <div className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 min-h-[34px] flex items-center">
                      {studyFocus ? (
                        <span>{studyFocus}</span>
                      ) : (
                        <span className="text-slate-500 italic">Not set</span>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-slate-400 mb-1">Bio / Study Goals</div>
                  <div className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 min-h-[68px] whitespace-pre-wrap leading-relaxed">
                    {bio ? (
                      <span>{bio}</span>
                    ) : (
                      <span className="text-slate-500 italic">No study goals added yet.</span>
                    )}
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(null);
                      setIsEditingProfile(true);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition shadow-md shadow-blue-600/20"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveProfile} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                      <User className="w-3 h-3" />
                      <span>Display Name</span>
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Abhijit Sharma"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                      <Mail className="w-3 h-3" />
                      <span>Email</span>
                    </label>
                    <input
                      type="email"
                      maxLength={120}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@college.edu"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                      <Building2 className="w-3 h-3" />
                      <span>College / Institution</span>
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                      placeholder="e.g. XYZ Institute of Tech"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1">
                      <GraduationCap className="w-3 h-3" />
                      <span>Study Focus / Major</span>
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={studyFocus}
                      onChange={(e) => setStudyFocus(e.target.value)}
                      placeholder="e.g. Computer Science, AI"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Bio / Study Goals
                  </label>
                  <textarea
                    rows={3}
                    maxLength={300}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Write a short note about what you're studying..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    disabled={saving}
                    className="px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-slate-200 text-xs font-medium transition disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !hasProfileChanges}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold transition shadow-md shadow-blue-600/20"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Changes</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type={showPasswords.current ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-3 pr-9 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((p) => ({ ...p, current: !p.current }))}
                    aria-label={showPasswords.current ? 'Hide current password' : 'Show current password'}
                    className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-300 transition"
                  >
                    {showPasswords.current ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPasswords.next ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-3 pr-9 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswords((p) => ({ ...p, next: !p.next }))}
                      aria-label={showPasswords.next ? 'Hide new password' : 'Show new password'}
                      className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-300 transition"
                    >
                      {showPasswords.next ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPasswords.confirm ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-3 pr-9 py-2 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswords((p) => ({ ...p, confirm: !p.confirm }))}
                      aria-label={showPasswords.confirm ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-300 transition"
                    >
                      {showPasswords.confirm ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold transition shadow-md shadow-blue-600/20"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Updating...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Update Password</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
