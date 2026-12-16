import React from 'react';
import { AlertCircle } from 'lucide-react';
import { ACQUISITION_SOURCES, CLIENT_SEGMENTS } from '../../config/prdCategories';
import { useNavigation } from '../../context/NavigationContext';
import { COUNTRY_DIAL_CODES, type AccountFormValues } from '../../lib/accountValidation';

export const CrossSurfaceNotice: React.FC<{ message: string }> = ({ message }) => {
  const { navigate } = useNavigation();
  return (
    <div
      role="alert"
      className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs sm:text-sm text-rose-800 dark:text-rose-200 flex items-start gap-2.5"
    >
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
      <div>
        <p>{message}</p>
        <a
          href="/contact"
          onClick={(e) => {
            e.preventDefault();
            navigate('/contact');
          }}
          className="inline-block mt-1.5 font-semibold underline text-rose-900 dark:text-rose-100"
        >
          Contact support
        </a>
      </div>
    </div>
  );
};

interface ClientAccountFieldsProps {
  values: AccountFormValues;
  onChange: (next: AccountFormValues) => void;
  errors: Partial<Record<keyof AccountFormValues, string>>;
  onBlurIdentity?: (field: 'email' | 'phone') => void;
  emailReadOnly?: boolean;
  idPrefix?: string;
}

const inputCls = (hasError?: boolean) =>
  `w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 transition-colors ${
    hasError
      ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
      : 'border-slate-300 dark:border-white/15 focus:border-[#EE6B50] focus:ring-[#EE6B50]/20'
  }`;

export const ClientAccountFields: React.FC<ClientAccountFieldsProps> = ({
  values,
  onChange,
  errors,
  onBlurIdentity,
  emailReadOnly = false,
  idPrefix = 'acc',
}) => {
  const set = <K extends keyof AccountFormValues>(key: K, val: AccountFormValues[K]) =>
    onChange({ ...values, [key]: val });

  const showBusinessName = values.segment === 'business' || values.segment === 'agency';

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={`${idPrefix}-fullName`} className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
          Full name <span className="text-rose-600">*</span>
        </label>
        <input
          id={`${idPrefix}-fullName`}
          type="text"
          value={values.fullName}
          onChange={(e) => set('fullName', e.target.value)}
          placeholder="Your full name"
          autoComplete="name"
          minLength={2}
          maxLength={80}
          required
          aria-invalid={errors.fullName ? 'true' : undefined}
          aria-describedby={errors.fullName ? `${idPrefix}-fullName-err` : undefined}
          className={inputCls(Boolean(errors.fullName))}
        />
        {errors.fullName && (
          <p id={`${idPrefix}-fullName-err`} role="alert" aria-live="polite" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
            {errors.fullName}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${idPrefix}-email`} className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
          Email <span className="text-rose-600">*</span>
        </label>
        <input
          id={`${idPrefix}-email`}
          type="email"
          value={values.email}
          readOnly={emailReadOnly}
          onChange={(e) => set('email', e.target.value)}
          onBlur={() => onBlurIdentity?.('email')}
          placeholder="you@company.com"
          autoComplete="email"
          required
          aria-invalid={errors.email ? 'true' : undefined}
          aria-describedby={errors.email ? `${idPrefix}-email-err` : undefined}
          className={`${inputCls(Boolean(errors.email))} ${emailReadOnly ? 'opacity-70 cursor-not-allowed' : ''}`}
        />
        {errors.email && (
          <p id={`${idPrefix}-email-err`} role="alert" aria-live="polite" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
            {errors.email}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${idPrefix}-phone`} className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
          {values.notOnWhatsApp ? 'Phone number' : 'WhatsApp number'} <span className="text-rose-600">*</span>
        </label>
        <div className="flex gap-2">
          <select
            aria-label="Country code"
            value={values.dialCode}
            onChange={(e) => set('dialCode', e.target.value)}
            className="min-h-[44px] px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-300 dark:border-white/15 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-hidden focus:border-[#EE6B50]"
          >
            {COUNTRY_DIAL_CODES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            id={`${idPrefix}-phone`}
            type="tel"
            inputMode="tel"
            value={values.phoneNumber}
            onChange={(e) => set('phoneNumber', e.target.value)}
            onBlur={() => onBlurIdentity?.('phone')}
            placeholder="9876543210"
            autoComplete="tel-national"
            required
            aria-invalid={errors.phoneNumber ? 'true' : undefined}
            aria-describedby={errors.phoneNumber ? `${idPrefix}-phone-err` : undefined}
            className={`flex-1 ${inputCls(Boolean(errors.phoneNumber))}`}
          />
        </div>
        <label className="mt-2 inline-flex items-center gap-2 min-h-[36px] text-xs text-slate-600 dark:text-zinc-400 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={values.notOnWhatsApp}
            onChange={(e) => set('notOnWhatsApp', e.target.checked)}
            className="w-4 h-4 rounded accent-[#EE6B50]"
          />
          <span>Not on WhatsApp</span>
        </label>
        {errors.phoneNumber && (
          <p id={`${idPrefix}-phone-err`} role="alert" aria-live="polite" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
            {errors.phoneNumber}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${idPrefix}-dob`} className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
          Date of birth <span className="text-rose-600">*</span>
        </label>
        <input
          id={`${idPrefix}-dob`}
          type="date"
          value={values.dateOfBirth}
          onChange={(e) => set('dateOfBirth', e.target.value)}
          max={new Date().toISOString().slice(0, 10)}
          required
          aria-invalid={errors.dateOfBirth ? 'true' : undefined}
          aria-describedby={`${idPrefix}-dob-help${errors.dateOfBirth ? ` ${idPrefix}-dob-err` : ''}`}
          className={inputCls(Boolean(errors.dateOfBirth))}
        />
        <p id={`${idPrefix}-dob-help`} className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
          You must be 18 or over to use AssignX.
        </p>
        {errors.dateOfBirth && (
          <p id={`${idPrefix}-dob-err`} role="alert" aria-live="polite" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
            {errors.dateOfBirth}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor={`${idPrefix}-segment`} className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
            You are
          </label>
          <select
            id={`${idPrefix}-segment`}
            value={values.segment}
            onChange={(e) => set('segment', e.target.value as AccountFormValues['segment'])}
            className={inputCls(false)}
          >
            <option value="">Select one (optional)</option>
            {CLIENT_SEGMENTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={`${idPrefix}-source`} className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
            How did you hear about us
          </label>
          <select
            id={`${idPrefix}-source`}
            value={values.acquisitionSource}
            onChange={(e) => set('acquisitionSource', e.target.value)}
            className={inputCls(false)}
          >
            <option value="">Select one (optional)</option>
            {ACQUISITION_SOURCES.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>
        </div>
      </div>

      {showBusinessName && (
        <div>
          <label htmlFor={`${idPrefix}-biz`} className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
            Business name
          </label>
          <input
            id={`${idPrefix}-biz`}
            type="text"
            value={values.businessName}
            onChange={(e) => set('businessName', e.target.value)}
            placeholder="Your company or agency name"
            maxLength={120}
            className={inputCls(false)}
          />
        </div>
      )}

      {values.acquisitionSource === 'Other' && (
        <div>
          <label htmlFor={`${idPrefix}-source-other`} className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
            Please specify where you heard about us
          </label>
          <input
            id={`${idPrefix}-source-other`}
            type="text"
            value={values.acquisitionOther}
            onChange={(e) => set('acquisitionOther', e.target.value)}
            placeholder="Podcast, newsletter, event..."
            maxLength={120}
            className={inputCls(false)}
          />
        </div>
      )}
    </div>
  );
};
