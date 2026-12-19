import { useState } from 'react';
import { Building2, KeyRound, User, LogOut, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/apiClient';

export default function SettingsPage() {
  const { user, companySettings, changePassword, logout, refreshSettings } = useAuth();
  const { addToast } = useToast();

  const [companyName, setCompanyName] = useState(companySettings?.companyName || 'CHIVEN SPINNING');
  const [companyLogoUrl, setCompanyLogoUrl] = useState(companySettings?.companyLogoUrl || '');
  const [registerCompanyName, setRegisterCompanyName] = useState(
    companySettings?.registerCompanyName || 'CHIVEN SPINNING'
  );
  const [registerAddress, setRegisterAddress] = useState(companySettings?.registerAddress || '');
  const [registerPhone, setRegisterPhone] = useState(companySettings?.registerPhone || '');
  const [registerEmail, setRegisterEmail] = useState(companySettings?.registerEmail || '');
  const [savingCompany, setSavingCompany] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    setSavingCompany(true);
    try {
      await apiRequest('/settings', {
        method: 'PATCH',
        body: {
          companyName,
          companyLogoUrl,
          registerCompanyName,
          registerAddress,
          registerPhone,
          registerEmail,
        },
      });
      await refreshSettings();
      addToast('Company and register heading settings saved.');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSavingCompany(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      return addToast('New password must be at least 8 characters.', 'error');
    }
    if (newPassword !== confirmPassword) {
      return addToast('New passwords do not match.', 'error');
    }
    setSavingPwd(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      addToast('Password updated successfully.');
    } catch (err) {
      addToast(err.message || 'Failed to update password.', 'error');
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Settings</h2>
        <p className="text-xs text-slate-500">Manage company branding, register heading, profile, and password.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveCompany} className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm space-y-3 text-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <Building2 className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-bold text-slate-900">Company &amp; Register Heading</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">App Brand Name *</label>
              <input
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Company Logo URL</label>
              <input
                value={companyLogoUrl}
                onChange={(e) => setCompanyLogoUrl(e.target.value)}
                placeholder="https://example.com/logo.png"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Printed Register Heading</label>
            <input
              value={registerCompanyName}
              onChange={(e) => setRegisterCompanyName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Printed Register Address</label>
            <input
              value={registerAddress}
              onChange={(e) => setRegisterAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Phone</label>
              <input
                value={registerPhone}
                onChange={(e) => setRegisterPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email</label>
              <input
                value={registerEmail}
                onChange={(e) => setRegisterEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingCompany}
            className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {savingCompany ? 'Saving...' : 'Save Settings'}
          </button>
        </form>

        <form onSubmit={handleChangePassword} className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm space-y-4 text-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <KeyRound className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-bold text-slate-900">Change Password</h3>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={savingPwd}
            className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {savingPwd ? 'Updating...' : 'Update Password'}
          </button>
        </form>

        <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm space-y-3 text-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <User className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-bold text-slate-900">User Profile</h3>
          </div>
          <div className="space-y-1.5 text-slate-700">
            <div><strong>Name:</strong> {user?.name}</div>
            <div><strong>Email:</strong> {user?.email}</div>
            <div><strong>Role:</strong> {user?.role}</div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 font-semibold text-red-700 hover:bg-red-100"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm space-y-3 text-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <Info className="w-4 h-4 text-blue-700" />
            <h3 className="text-sm font-bold text-slate-900">Application Information</h3>
          </div>
          <div className="space-y-1.5 text-slate-600">
            <div><strong>Application:</strong> {companySettings?.companyName || 'CHIVEN SPINNING'} — Stock Management System</div>
            <div><strong>Version:</strong> v{companySettings?.appVersion || '2.0.0'}</div>
            <div><strong>Register Standard:</strong> CHIVEN SPINNING 12-Column Stock Maintenance Register</div>
          </div>
        </div>
      </div>
    </div>
  );
}
