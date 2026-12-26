import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Lock,
  LogOut,
  Server,
  CheckCircle2,
  AlertTriangle,
  Shield,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authApi, systemApi } from '../services/api';

export default function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });
  const [profileBusy, setProfileBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState({ type: '', text: '' });
  const [pwBusy, setPwBusy] = useState(false);

  const [systemStatus, setSystemStatus] = useState(null);

  useEffect(() => {
    systemApi
      .getStatus()
      .then(setSystemStatus)
      .catch(() => setSystemStatus(null));
  }, []);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileMsg({ type: '', text: '' });
    setProfileBusy(true);
    try {
      const updated = await authApi.updateProfile({ name: name.trim(), email: email.trim() });
      refreshUser(updated);
      setProfileMsg({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err) {
      setProfileMsg({ type: 'error', text: err.message || 'Could not update profile.' });
    } finally {
      setProfileBusy(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwMsg({ type: '', text: '' });
    if (newPassword !== confirmPassword) {
      setPwMsg({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    setPwBusy(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg({ type: 'success', text: 'Password changed successfully.' });
    } catch (err) {
      setPwMsg({ type: 'error', text: err.message || 'Could not change password.' });
    } finally {
      setPwBusy(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900 tracking-tight">Settings & Profile</h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage your account credentials and inspect backend service health. Private API keys are never exposed to the browser.
        </p>
      </div>

      {/* Profile Form */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-2.5 mb-5">
          <User className="w-5 h-5 text-blue-600" />
          <h2 className="text-base font-bold text-navy-900">User Profile</h2>
        </div>

        {profileMsg.text && (
          <div
            className={`mb-4 p-3 rounded-xl text-sm ${
              profileMsg.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
          >
            {profileMsg.text}
          </div>
        )}

        <form onSubmit={handleProfileSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="profName" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Full Name
            </label>
            <input
              id="profName"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-blue-600"
            />
          </div>
          <div>
            <label htmlFor="profEmail" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Address
            </label>
            <input
              id="profEmail"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-blue-600"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={profileBusy}
              className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
            >
              {profileBusy ? 'Saving…' : 'Save Profile'}
            </button>
          </div>
        </form>
      </section>

      {/* Change Password */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-2.5 mb-5">
          <Lock className="w-5 h-5 text-violet-600" />
          <h2 className="text-base font-bold text-navy-900">Change Password</h2>
        </div>

        {pwMsg.text && (
          <div
            className={`mb-4 p-3 rounded-xl text-sm ${
              pwMsg.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
          >
            {pwMsg.text}
          </div>
        )}

        <form onSubmit={handlePasswordChange} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="curPw" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Current Password
            </label>
            <input
              id="curPw"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-blue-600"
            />
          </div>
          <div>
            <label htmlFor="newPw" className="block text-xs font-semibold text-slate-700 mb-1.5">
              New Password
            </label>
            <input
              id="newPw"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-blue-600"
            />
          </div>
          <div>
            <label htmlFor="confPw" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Confirm New Password
            </label>
            <input
              id="confPw"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:border-blue-600"
            />
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={pwBusy}
              className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-navy-900 hover:bg-navy-800 disabled:opacity-50"
            >
              {pwBusy ? 'Updating…' : 'Update Password'}
            </button>
          </div>
        </form>
      </section>

      {/* Safe API & Processing Configuration Status */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-2.5 mb-4">
          <Server className="w-5 h-5 text-blue-600" />
          <h2 className="text-base font-bold text-navy-900">API & Processing Pipeline Status</h2>
        </div>

        {systemStatus ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {[
              {
                label: 'MongoDB Database',
                ok: systemStatus.database?.connected,
                detail: `${systemStatus.database?.connected ? 'Connected' : 'Disconnected'} · Vector mode: ${systemStatus.database?.vectorSearchMode}`,
              },
              {
                label: 'LLM Provider',
                ok: systemStatus.llm?.configured,
                detail: `${systemStatus.llm?.provider} (${systemStatus.llm?.model}) · ${
                  systemStatus.llm?.configured ? 'Configured' : 'Missing LLM_API_KEY'
                }`,
              },
              {
                label: 'Embedding Provider',
                ok: systemStatus.embeddings?.configured,
                detail: `${systemStatus.embeddings?.provider} (${systemStatus.embeddings?.model}, ${systemStatus.embeddings?.dimensions}d) · ${
                  systemStatus.embeddings?.configured ? 'Configured' : 'Missing EMBEDDING_API_KEY'
                }`,
              },
              {
                label: 'Background Queue',
                ok: true,
                detail: `Active mode: ${systemStatus.queue?.activeMode} (Redis configured: ${
                  systemStatus.queue?.redisConfigured ? 'Yes' : 'No'
                })`,
              },
              {
                label: 'Scanned PDF OCR',
                ok: systemStatus.ocr?.configured,
                detail: `Provider: ${systemStatus.ocr?.provider} · ${
                  systemStatus.ocr?.configured ? 'Enabled' : 'Not configured (digital PDFs only)'
                }`,
              },
              {
                label: 'URL & PDF Ingestion',
                ok: true,
                detail: `Max PDF size: ${systemStatus.uploads?.maxFileSizeMb} MB · Direct URL & arXiv import enabled`,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5"
              >
                {item.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-bold text-navy-900">{item.label}</p>
                  <p className="text-slate-600 mt-0.5">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Loading server configuration status…</p>
        )}
      </section>

      {/* Privacy & Account Logout */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <Shield className="w-5 h-5 text-slate-500 mt-0.5 shrink-0" />
          <div>
            <h2 className="text-sm font-bold text-navy-900">Privacy & Session Control</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Deleting any paper removes its PDF, text chunks, vector embeddings, and summary from our database.
              Third-party LLM API logs or database snapshots follow your infrastructure provider’s retention settings.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 shrink-0"
        >
          <LogOut className="w-4 h-4" />
          Log Out
        </button>
      </section>
    </div>
  );
}
