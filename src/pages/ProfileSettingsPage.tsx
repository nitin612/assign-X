/* Profile & Settings Page, on /users/me/* and /auth/2fa/*. */
import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  User,
  Building2,
  Bell,
  CheckCircle2,
  Lock,
  ShieldCheck,
  KeyRound,
  AlertCircle,
  Copy,
  Laptop,
  CreditCard,
  Plus
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  authService,
  errorMessage,
  formatDate,
  formatDateTime,
  userService,
  type ApiCompany,
  type ApiNotificationPreferences,
  type ApiSession,
} from '../services';

type Section = 'personal' | 'company' | 'security' | 'billing' | 'notifications';

const E164 = /^\+[1-9]\d{1,14}$/;
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const cardClass =
  'bg-white dark:bg-[#121216] border border-slate-200/90 dark:border-zinc-800/90 rounded-2xl p-6 sm:p-7 shadow-[0_4px_16px_-2px_rgba(15,23,42,0.06),0_2px_6px_-1px_rgba(15,23,42,0.04)]';

const TIMEZONES: string[] = (() => {
  try {
    const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
    return intl.supportedValuesOf ? intl.supportedValuesOf('timeZone') : ['Asia/Kolkata'];
  } catch {
    return ['Asia/Kolkata'];
  }
})();

const sections: { id: Section; label: string; icon: typeof User; desc: string }[] = [
  { id: 'personal', label: 'Personal Information', icon: User, desc: 'Your profile, contact and role' },
  { id: 'company', label: 'Company Information', icon: Building2, desc: 'Tax GSTIN, legal name and address' },
  { id: 'security', label: 'Security & Auth', icon: Lock, desc: 'Password, 2FA and active sessions' },
  { id: 'billing', label: 'Billing & Invoicing', icon: CreditCard, desc: 'Payment methods and invoices' },
  { id: 'notifications', label: 'Notification Preferences', icon: Bell, desc: 'Email alerts and weekly digests' }
];

const PREF_ITEMS: { key: keyof ApiNotificationPreferences; title: string; desc: string }[] = [
  { key: 'milestoneNotify', title: 'Project updates', desc: 'Quotes, deliveries and status changes on your requests.' },
  { key: 'supervisorMessageNotify', title: 'Coordinator messages', desc: 'When your Coordinator replies in a project chat.' },
  { key: 'paymentInvoiceNotify', title: 'Payment confirmations & tax receipts', desc: 'Payment receipts and tax invoices.' },
  { key: 'weeklyDigestNotify', title: 'Weekly work progress digest', desc: 'One email a week with where each request stands.' },
];

const CHANNEL_ITEMS: { key: keyof ApiNotificationPreferences; title: string }[] = [
  { key: 'notifyEmail', title: 'Email' },
  { key: 'notifyPush', title: 'Browser notifications' },
  { key: 'whatsappOptIn', title: 'WhatsApp' },
];

/** Loads every settings block at once; one failing call does not hide the others. */
const fetchSettings = () =>
  Promise.allSettled([
    userService.getProfile(),
    userService.getCompany(),
    userService.getNotificationPreferences(),
    userService.getSessions(),
  ]);
type SettingsResults = Awaited<ReturnType<typeof fetchSettings>>;

export const ProfileSettingsPage: React.FC = () => {
  const { currentUser, setCurrentUser } = useApp();
  const [activeSection, setActiveSection] = useState<Section>('personal');
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // 1. Personal Information State
  const [personalInfo, setPersonalInfo] = useState({
    firstName: currentUser?.firstName ?? '',
    lastName: currentUser?.lastName ?? '',
    phoneE164: currentUser?.phoneE164 ?? '',
    designation: currentUser?.designation ?? '',
    department: currentUser?.department ?? '',
    timezone: currentUser?.timezone ?? '',
  });

  // 2. Company, preferences and sessions (null until loaded)
  const [companyInfo, setCompanyInfo] = useState<Omit<ApiCompany, 'currency'> | null>(null);
  const [notificationPrefs, setNotificationPrefs] = useState<ApiNotificationPreferences | null>(null);
  const [sessions, setSessions] = useState<ApiSession[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // 3. Password State
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });

  // 4. 2FA State
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(Boolean(currentUser?.twoFactorEnabled));
  const [setup2FAData, setSetup2FAData] = useState<{ secret: string; qr: string } | null>(null);
  const [verify2FACode, setVerify2FACode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Fetch all profile data from the backend on mount
  const applyUserData = useCallback((results: SettingsResults) => {
    const [p, c, n, s] = results;
    if (p.status === 'fulfilled') {
      const u = p.value;
      setCurrentUser(u);
      setTwoFactorEnabled(u.twoFactorEnabled);
      setPersonalInfo({
        firstName: u.firstName ?? '',
        lastName: u.lastName ?? '',
        phoneE164: u.phoneE164 ?? '',
        designation: u.designation ?? '',
        department: u.department ?? '',
        timezone: u.timezone ?? '',
      });
    }
    if (c.status === 'fulfilled') {
      const { companyName, gstNumber, registeredAddress, city, country, website } = c.value;
      setCompanyInfo({ companyName, gstNumber, registeredAddress, city, country, website });
    }
    if (n.status === 'fulfilled') setNotificationPrefs(n.value);
    if (s.status === 'fulfilled') setSessions(s.value);
    const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    setLoadError(failed ? errorMessage(failed.reason, 'Some settings could not be loaded.') : null);
  }, [setCurrentUser]);

  const loadUserData = useCallback(() => fetchSettings().then(applyUserData), [applyUserData]);

  useEffect(() => {
    let alive = true;
    void fetchSettings().then((results) => {
      if (alive) applyUserData(results);
    });
    return () => {
      alive = false;
    };
  }, [applyUserData]);

  const showSuccess = (msg: string) => {
    setSaveSuccess(msg);
    setError(null);
    window.setTimeout(() => setSaveSuccess(null), 3500);
  };

  const save = async (fn: () => Promise<void>) => {
    setSaving(true);
    setError(null);
    setSaveSuccess(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // 1. Save Personal Info
  const handleSavePersonal = (e: React.FormEvent) => {
    e.preventDefault();
    const phone = personalInfo.phoneE164.replace(/[\s-]/g, '');
    if (phone && !E164.test(phone)) return setError('Enter the phone number with country code, for example +919876543210.');
    if (personalInfo.timezone && !TIMEZONES.includes(personalInfo.timezone)) return setError('Pick a time zone from the list.');
    // The backend cannot clear a phone number yet (BACKEND-GAPS 4.16): say so instead of claiming it saved.
    if (!phone && currentUser?.phoneE164) return setError('Removing your phone number is not possible yet. You can replace it with a new one.');
    return save(async () => {
      const user = await userService.updatePersonalInfo({
        firstName: personalInfo.firstName.trim(),
        lastName: personalInfo.lastName.trim(),
        phoneE164: phone || undefined,
        designation: personalInfo.designation.trim(),
        department: personalInfo.department.trim(),
        // An empty string clears it (the backend rejects null); leaving it out would keep the old value.
        timezone: personalInfo.timezone,
      });
      setCurrentUser(user);
      // Show what the server actually stored.
      setPersonalInfo({
        firstName: user.firstName ?? '',
        lastName: user.lastName ?? '',
        phoneE164: user.phoneE164 ?? '',
        designation: user.designation ?? '',
        department: user.department ?? '',
        timezone: user.timezone ?? '',
      });
      showSuccess('Personal information saved.');
    });
  };

  // 2. Save Company Info
  const handleSaveCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyInfo) return;
    const gst = companyInfo.gstNumber.trim().toUpperCase();
    if (gst && !GSTIN.test(gst)) return setError('That GSTIN does not look right. It has 15 characters, for example 27AABCA1234F1Z8.');
    if (companyInfo.website && !/^https?:\/\/\S+\.\S+/.test(companyInfo.website.trim())) return setError('Enter the website with https://');
    return save(async () => {
      await userService.updateCompany({
        companyName: companyInfo.companyName.trim(),
        gstNumber: gst,
        registeredAddress: companyInfo.registeredAddress.trim(),
        city: companyInfo.city.trim(),
        country: companyInfo.country.trim(),
        website: companyInfo.website.trim(),
      });
      setCompanyInfo({ ...companyInfo, gstNumber: gst });
      showSuccess('Company details saved.');
    });
  };

  // 3. Change Password
  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwords.current) return setError('Enter your current password.');
    if (passwords.next.length < 8) return setError('Use at least 8 characters for the new password.');
    if (passwords.next !== passwords.confirm) return setError('The new passwords do not match.');
    return save(async () => {
      await userService.changePassword(passwords.current, passwords.next);
      setPasswords({ current: '', next: '', confirm: '' });
      showSuccess('Password changed.');
    });
  };

  // 4. Start 2FA Setup
  const handleStart2FASetup = () =>
    save(async () => {
      const res = await authService.setup2FA();
      // Drawn in the browser: the secret never goes to a third-party QR service.
      const qr = await QRCode.toDataURL(res.otpAuthUrl, { width: 200, margin: 1 });
      setSetup2FAData({ secret: res.secret, qr });
      setVerify2FACode('');
      setBackupCodes([]);
    });

  // 4b. Confirm 2FA Code
  const handleConfirm2FA = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(verify2FACode)) return setError('Enter the 6-digit code from your app.');
    return save(async () => {
      const codes = await authService.enable2FA(verify2FACode);
      setTwoFactorEnabled(true);
      setBackupCodes(codes);
      if (currentUser) setCurrentUser({ ...currentUser, twoFactorEnabled: true });
      showSuccess('Two-factor authentication is on.');
    });
  };

  const close2FASetup = () => {
    setSetup2FAData(null);
    setBackupCodes([]);
    setVerify2FACode('');
    setError(null);
  };

  // 5. Revoke Session
  const handleRevokeSession = (id: string) =>
    save(async () => {
      await userService.revokeSession(id);
      setSessions((s) => (s ?? []).filter((x) => x.id !== id));
      showSuccess('Device signed out.');
    });

  // 6. Save Notification Preferences
  const handleSaveNotificationPrefs = () =>
    save(async () => {
      if (!notificationPrefs) return;
      setNotificationPrefs(await userService.updateNotificationPreferences(notificationPrefs));
      showSuccess('Notification preferences saved.');
    });

  const initials = (currentUser?.fullName || currentUser?.email || '?')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const setupFinished = setup2FAData !== null && twoFactorEnabled;

  return (
    <div className="w-full max-w-7xl mx-auto pb-12">
      {/* Page Header */}
      <div className="mb-6 flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="h-[46px] flex items-center">
            <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-none">
              Profile & Settings
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 font-normal leading-relaxed mt-1">
            Manage your account, company details for invoices, and security credentials.
          </p>
        </div>
      </div>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6 items-start">
        {/* Left Column: Navigation & Status Card */}
        <div className="flex flex-col gap-4">
          {/* Section Navigation */}
          <nav
            aria-label="Settings sections"
            className="bg-white dark:bg-[#121216] border border-slate-200/90 dark:border-zinc-800/90 rounded-2xl p-2.5 shadow-[0_3px_12px_-1px_rgba(15,23,42,0.06),0_1px_4px_-1px_rgba(15,23,42,0.04)]"
          >
            <div className="flex flex-col gap-1">
              {sections.map(s => {
                const Icon = s.icon;
                const isActive = activeSection === s.id;

                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      setActiveSection(s.id);
                      setError(null);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-start gap-3 p-3 rounded-xl text-left w-full transition-all cursor-pointer ${isActive
                      ? 'bg-indigo-50/90 dark:bg-indigo-950/50 text-[#6366F1] dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-900/80 shadow-2xs'
                      : 'text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-zinc-800/40 border border-transparent'
                      }`}
                  >
                    <Icon size={18} className={`shrink-0 mt-0.5 ${isActive ? 'text-[#6366F1] dark:text-indigo-400' : 'text-slate-400 dark:text-zinc-500'}`} />
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs font-bold leading-tight ${isActive ? 'text-[#6366F1] dark:text-indigo-400' : 'text-slate-950 dark:text-white'}`}>
                        {s.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5 font-normal">
                        {s.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Account Summary Card */}
          <div className="bg-gradient-to-br from-indigo-50/60 to-purple-50/40 dark:from-zinc-900/90 dark:to-zinc-900/50 border border-indigo-100 dark:border-zinc-800 rounded-2xl p-4 shadow-2xs">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-slate-950 dark:bg-white text-white dark:text-slate-950 font-bold flex items-center justify-center text-sm shadow-xs overflow-hidden">
                {currentUser?.avatarUrl ? (
                  <img src={currentUser.avatarUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  initials
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-950 dark:text-white truncate">
                  {currentUser?.fullName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                  {currentUser?.email}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-orange-100/80 dark:border-zinc-800 text-[11.5px]">
              <div className="flex justify-between items-center text-slate-600 dark:text-zinc-400">
                <span>Two-Factor Auth:</span>
                <span className={`font-semibold ${twoFactorEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white'}`}>
                  {twoFactorEnabled ? 'Active' : 'Off'}
                </span>
              </div>
              {sessions !== null && (
                <div className="flex justify-between items-center text-slate-600 dark:text-zinc-400">
                  <span>Signed-in Devices:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {sessions.length}
                  </span>
                </div>
              )}
              {currentUser?.createdAt && (
                <div className="flex justify-between items-center text-slate-600 dark:text-zinc-400">
                  <span>Member Since:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {formatDate(currentUser.createdAt)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Settings Form & Detail Cards */}
        <div className="flex flex-col gap-6">
          {saveSuccess && (
            <div role="status" className="flex items-center gap-2.5 p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-2xl text-emerald-800 dark:text-emerald-300 text-xs font-medium animate-fade-in shadow-2xs">
              <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{saveSuccess}</span>
            </div>
          )}

          {(error || loadError) && (
            <div role="alert" className="flex items-center gap-2.5 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-2xl text-rose-800 dark:text-rose-300 text-xs font-medium animate-fade-in shadow-2xs">
              <AlertCircle size={16} className="text-rose-600 dark:text-rose-400 shrink-0" />
              <span>{error || loadError}</span>
              {!error && loadError && (
                <button onClick={() => void loadUserData()} className="ml-auto underline cursor-pointer">
                  Try again
                </button>
              )}
            </div>
          )}

          {/* 1. PERSONAL INFORMATION */}
          {activeSection === 'personal' && (
            <form onSubmit={handleSavePersonal} className={`${cardClass} flex flex-col gap-6`}>
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-150 dark:border-zinc-800">
                <div>
                  <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                    Personal Information
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Your personal contact details and communication settings.
                  </p>
                </div>
                <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
                  Save Changes
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="form-group">
                  <label className="form-label" htmlFor="pi-first">First Name</label>
                  <input
                    id="pi-first"
                    type="text"
                    className="form-input"
                    autoComplete="given-name"
                    value={personalInfo.firstName}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, firstName: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="pi-last">Last Name</label>
                  <input
                    id="pi-last"
                    type="text"
                    className="form-input"
                    autoComplete="family-name"
                    value={personalInfo.lastName}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, lastName: e.target.value })}
                  />
                </div>

                <div className="form-group md:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="form-label mb-0" htmlFor="pi-email">Work Email Address</label>
                    <span className="text-[11px] font-normal text-slate-400">Primary credential (cannot be modified)</span>
                  </div>
                  <input
                    id="pi-email"
                    type="email"
                    disabled
                    readOnly
                    className="form-input opacity-75 cursor-not-allowed bg-slate-100 dark:bg-zinc-800/60 text-slate-600 dark:text-zinc-400 select-none"
                    value={currentUser?.email ?? ''}
                  />
                  <span className="form-hint">Used for sign-in, project updates and tax invoice receipts. Contact support to change your account email.</span>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="pi-phone">Phone Number</label>
                  <input
                    id="pi-phone"
                    type="tel"
                    className="form-input"
                    placeholder="+919876543210"
                    autoComplete="tel"
                    value={personalInfo.phoneE164}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, phoneE164: e.target.value })}
                  />
                  <span className="form-hint">Include the country code.</span>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="pi-role">Title / Role</label>
                  <input
                    id="pi-role"
                    type="text"
                    className="form-input"
                    autoComplete="organization-title"
                    value={personalInfo.designation}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, designation: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="pi-dept">Department</label>
                  <input
                    id="pi-dept"
                    type="text"
                    className="form-input"
                    value={personalInfo.department}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, department: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="pi-tz">Primary Timezone</label>
                  <input
                    id="pi-tz"
                    type="text"
                    className="form-input"
                    list="tz-list"
                    placeholder="Asia/Kolkata"
                    value={personalInfo.timezone}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, timezone: e.target.value })}
                  />
                  <datalist id="tz-list">
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz} />
                    ))}
                  </datalist>
                </div>
              </div>
            </form>
          )}

          {/* 2. COMPANY INFORMATION */}
          {activeSection === 'company' && (
            <form onSubmit={handleSaveCompany} className={`${cardClass} flex flex-col gap-6`}>
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-150 dark:border-zinc-800">
                <div>
                  <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                    Company & Entity Information
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Legal business details printed on your invoices. Leave blank if you are buying as an individual.
                  </p>
                </div>
                <button type="submit" disabled={saving || !companyInfo} className="btn btn-primary btn-sm">
                  Save Details
                </button>
              </div>

              {!companyInfo ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400">Loading company details...</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="form-group md:col-span-2">
                    <label className="form-label" htmlFor="co-name">Company Legal Name</label>
                    <input
                      id="co-name"
                      type="text"
                      className="form-input"
                      autoComplete="organization"
                      value={companyInfo.companyName}
                      onChange={(e) => setCompanyInfo({ ...companyInfo, companyName: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="co-gst">GSTIN / Tax Identification Number</label>
                    <input
                      id="co-gst"
                      type="text"
                      className="form-input font-mono uppercase"
                      maxLength={15}
                      value={companyInfo.gstNumber}
                      onChange={(e) => setCompanyInfo({ ...companyInfo, gstNumber: e.target.value })}
                    />
                    <span className="form-hint">Printed on your tax invoices for input tax credit.</span>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="co-web">Official Website</label>
                    <input
                      id="co-web"
                      type="url"
                      className="form-input"
                      placeholder="https://"
                      value={companyInfo.website}
                      onChange={(e) => setCompanyInfo({ ...companyInfo, website: e.target.value })}
                    />
                  </div>

                  <div className="form-group md:col-span-2">
                    <label className="form-label" htmlFor="co-addr">Registered Office Address</label>
                    <textarea
                      id="co-addr"
                      className="form-textarea"
                      rows={2}
                      value={companyInfo.registeredAddress}
                      onChange={(e) => setCompanyInfo({ ...companyInfo, registeredAddress: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="co-city">City</label>
                    <input
                      id="co-city"
                      type="text"
                      className="form-input"
                      value={companyInfo.city}
                      onChange={(e) => setCompanyInfo({ ...companyInfo, city: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="co-country">Country</label>
                    <input
                      id="co-country"
                      type="text"
                      className="form-input"
                      autoComplete="country-name"
                      value={companyInfo.country}
                      onChange={(e) => setCompanyInfo({ ...companyInfo, country: e.target.value })}
                    />
                  </div>
                </div>
              )}
              <p className="text-[11px] text-slate-400">All prices are in Indian rupees (INR).</p>
            </form>
          )}

          {/* 3. SECURITY & AUTHENTICATION */}
          {activeSection === 'security' && (
            <div className="space-y-6">
              {/* 2FA Card */}
              <div className={cardClass}>
                <div className="flex items-center justify-between gap-4 mb-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-950 dark:text-white mb-1">
                      Two-Factor Authentication (2FA)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Ask for a code from your authenticator app when you sign in with a password.
                    </p>
                  </div>
                  {!twoFactorEnabled && (
                    <button
                      type="button"
                      onClick={() => void handleStart2FASetup()}
                      disabled={saving}
                      className="btn btn-secondary btn-sm"
                    >
                      <KeyRound size={14} />
                      <span>Setup 2FA</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${twoFactorEnabled ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400' : 'bg-slate-200 dark:bg-zinc-800 text-slate-500'}`}>
                      <ShieldCheck size={20} />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-950 dark:text-white">Authenticator App (TOTP)</div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {twoFactorEnabled ? 'Codes from your authenticator app are required' : 'Not configured yet'}
                      </div>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${twoFactorEnabled ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-200 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300'}`}>
                    {twoFactorEnabled ? 'Active' : 'Disabled'}
                  </span>
                </div>
              </div>

              {/* Password Card */}
              <form onSubmit={handleChangePassword} className={cardClass}>
                <h3 className="text-lg font-bold text-slate-950 dark:text-white mb-1">
                  Password & Credentials
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mb-5">
                  Ensure your account uses a secure password with at least 8 characters.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div className="form-group md:col-span-2">
                    <label className="form-label" htmlFor="pw-current">Current Password</label>
                    <input
                      id="pw-current"
                      type="password"
                      placeholder="••••••••••••"
                      autoComplete="current-password"
                      className="form-input"
                      value={passwords.current}
                      onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="pw-new">New Password</label>
                    <input
                      id="pw-new"
                      type="password"
                      placeholder="Minimum 8 chars"
                      autoComplete="new-password"
                      minLength={8}
                      className="form-input"
                      value={passwords.next}
                      onChange={(e) => setPasswords({ ...passwords, next: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="pw-confirm">Confirm New Password</label>
                    <input
                      id="pw-confirm"
                      type="password"
                      placeholder="Re-enter password"
                      autoComplete="new-password"
                      className="form-input"
                      value={passwords.confirm}
                      onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
                    />
                  </div>
                </div>

                <button type="submit" disabled={saving} className="btn btn-secondary btn-sm">
                  Update Password
                </button>
              </form>

              {/* Active Sessions Card */}
              <div className={cardClass}>
                <h3 className="text-lg font-bold text-slate-950 dark:text-white mb-1">
                  Active Devices & Sessions
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mb-4">
                  Devices currently signed in to your AssignX account. Sign out any device you do not recognise.
                </p>

                <div className="space-y-3">
                  {sessions === null && <p className="text-xs text-slate-500 dark:text-zinc-400">Loading devices...</p>}
                  {sessions?.length === 0 && <p className="text-xs text-slate-500 dark:text-zinc-400">No other devices.</p>}
                  {sessions?.map((s) => (
                    <div key={s.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-zinc-900/50">
                      <div className="flex items-center gap-3 min-w-0">
                        <Laptop className="w-5 h-5 text-slate-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <span className="truncate">{s.device || 'Unknown device'}</span>
                            {s.isCurrent && (
                              <span className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded-full font-semibold shrink-0">
                                Current Device
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                            {[s.location, s.ipAddress ? `IP: ${s.ipAddress}` : null, s.createdAt ? `Signed in ${formatDateTime(s.createdAt)}` : null]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </div>
                      </div>

                      {!s.isCurrent && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleRevokeSession(s.id)}
                          className="text-xs text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. BILLING: saved payment methods are not on the backend yet (BACKEND-GAPS 3.4) */}
          {activeSection === 'billing' && (
            <div className={cardClass}>
              <div className="flex items-center justify-between mb-5 gap-3 flex-wrap">
                <div>
                  <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                    Payment Methods
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Cards, UPI and bank accounts you use to pay your quotes.
                  </p>
                </div>
                <button className="btn btn-secondary btn-sm" disabled title="Coming soon">
                  <Plus size={14} />
                  <span>Add Method</span>
                </button>
              </div>

              <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50/50 dark:bg-zinc-900/50 flex items-start gap-3">
                <div className="w-10 h-8 rounded-md bg-slate-200 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 flex items-center justify-center shrink-0">
                  <CreditCard size={16} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">No saved payment methods</span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200 dark:text-amber-400 dark:bg-amber-950/40 dark:border-amber-900 px-2 py-0.5 rounded-full">
                      Coming soon
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
                    Saving a card or bank account here is coming soon. When online payment opens, you will pay each quote through a secure Razorpay checkout. Receipts and GST invoices will appear on the Payments page.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 5. NOTIFICATION PREFERENCES */}
          {activeSection === 'notifications' && (
            <div className={cardClass}>
              <h3 className="text-lg font-bold text-slate-950 dark:text-white mb-1">
                Email & In-App Alerts
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mb-6">
                Choose when and how you hear about your requests, messages and payments.
              </p>

              {!notificationPrefs ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400">Loading preferences...</p>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                    {PREF_ITEMS.map((item) => (
                      <label
                        key={item.key}
                        className="p-4 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-900/50 flex items-start gap-3 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={notificationPrefs[item.key]}
                          onChange={(e) => setNotificationPrefs({ ...notificationPrefs, [item.key]: e.target.checked })}
                          className="mt-1 accent-[#EE6B50] w-4 h-4 rounded-md cursor-pointer"
                        />
                        <span>
                          <span className="block text-xs font-bold text-slate-900 dark:text-white leading-snug">{item.title}</span>
                          <span className="block text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-tight">{item.desc}</span>
                        </span>
                      </label>
                    ))}
                  </div>

                  <div className="text-xs font-bold text-slate-900 dark:text-white mb-2">Delivery Channels</div>
                  <div className="flex flex-wrap gap-4 mb-6">
                    {CHANNEL_ITEMS.map((item) => (
                      <label key={item.key} className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notificationPrefs[item.key]}
                          onChange={(e) => setNotificationPrefs({ ...notificationPrefs, [item.key]: e.target.checked })}
                          className="accent-[#EE6B50] w-4 h-4 rounded-md cursor-pointer"
                        />
                        {item.title}
                      </label>
                    ))}
                  </div>

                  <button type="button" disabled={saving} className="btn btn-primary btn-sm" onClick={() => void handleSaveNotificationPrefs()}>
                    Save Preferences
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2FA Setup Modal */}
      {setup2FAData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div role="dialog" aria-modal="true" aria-labelledby="setup-2fa-title" className="bg-white dark:bg-[#15151A] rounded-2xl border border-slate-200 dark:border-white/10 p-6 max-w-md w-full shadow-2xl text-left">
            <h4 id="setup-2fa-title" className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#EE6B50]" />
              <span>Configure Authenticator App</span>
            </h4>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Scan this QR code with Google Authenticator, 1Password, or Authy, or copy the manual entry key.
            </p>

            {error && (
              <div role="alert" className="mt-3 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {setupFinished ? (
              <div className="mt-4">
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 mb-3">
                  {backupCodes.length > 0
                    ? 'Two-factor authentication is on. Store these one-time backup codes somewhere safe:'
                    : 'Two-factor authentication is on.'}
                </div>
                {backupCodes.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs bg-slate-100 dark:bg-zinc-900 p-3 rounded-xl">
                    {backupCodes.map((code) => (
                      <div key={code} className="text-slate-800 dark:text-slate-200">{code}</div>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={close2FASetup}
                  className="mt-4 w-full py-2 bg-gradient-to-r from-[#FA795C] to-[#D95236] text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  {backupCodes.length > 0 ? 'I saved them' : 'Done'}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="flex justify-center p-3 bg-white rounded-xl border border-slate-200">
                  <img src={setup2FAData.qr} alt="QR code for your authenticator app" className="w-40 h-40" />
                </div>

                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
                  <span className="font-mono text-xs text-slate-700 dark:text-slate-300 break-all">
                    {setup2FAData.secret}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(setup2FAData.secret);
                      setCopiedSecret(true);
                      window.setTimeout(() => setCopiedSecret(false), 2000);
                    }}
                    className="text-xs text-[#EE6B50] flex items-center gap-1 font-semibold cursor-pointer shrink-0"
                  >
                    <Copy size={13} />
                    <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <form onSubmit={handleConfirm2FA} className="space-y-3">
                  <label htmlFor="setup-code" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Enter 6-digit confirmation code:
                  </label>
                  <input
                    id="setup-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={verify2FACode}
                    onChange={(e) => setVerify2FACode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full text-center tracking-widest font-mono font-bold text-base px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                  />
                  <button
                    type="submit"
                    disabled={saving || verify2FACode.length !== 6}
                    className="w-full py-2 bg-gradient-to-r from-[#FA795C] to-[#D95236] text-white rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    Verify & Activate 2FA
                  </button>
                </form>

                <button
                  type="button"
                  onClick={close2FASetup}
                  className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileSettingsPage;
