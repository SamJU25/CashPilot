'use client';

import { ChevronDown, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { api, type User } from '@/lib/api';
import { PasswordInput } from '@/components/ui/password-input';
import { getInitials } from '@/lib/format';

interface AccountTabProps {
  user: User;
  fullName: string;
  setFullName: (v: string) => void;
  resendingVerify: boolean;
  setResendingVerify: (v: boolean) => void;
  onUserUpdated: (user: User) => void;
  showPassword: boolean;
  setShowPassword: React.Dispatch<React.SetStateAction<boolean>>;
  currentPassword: string;
  setCurrentPassword: (v: string) => void;
  newPassword: string;
  setNewPassword: (v: string) => void;
  confirmPassword: string;
  setConfirmPassword: (v: string) => void;
}

export function AccountTab({
  user,
  fullName,
  setFullName,
  resendingVerify,
  setResendingVerify,
  onUserUpdated,
  showPassword,
  setShowPassword,
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  confirmPassword,
  setConfirmPassword,
}: AccountTabProps) {
  return (
    <div key="account" className="space-y-6 cp-tab-panel">
      <section className="space-y-4">
        <div className="flex items-center gap-3 p-3 rounded-xl bg-canvas border border-line">
          <div className="w-9 h-9 rounded-full bg-ink text-canvas flex items-center justify-center text-xs font-semibold shrink-0">
            {getInitials(fullName || user.full_name)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-ink truncate" title={fullName || user.full_name}>
              {fullName || user.full_name}
            </div>
            <div className="text-muted truncate" title={user.email}>
              {user.email}
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-subtle text-ink-2 capitalize text-[11px] font-medium shrink-0">
            {user.role}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-canvas border border-line text-[11px]">
          <div className="text-muted">
            Email status:{' '}
            <span className={user.email_verified ? 'text-good font-medium' : 'text-warning font-medium'}>
              {user.email_verified ? 'Verified' : 'Unverified'}
            </span>
          </div>
          {user.email_verified === false && (
            <button
              type="button"
              disabled={resendingVerify}
              onClick={async () => {
                setResendingVerify(true);
                try {
                  const r = await api.resendVerification();
                  if (r.already_verified) {
                    onUserUpdated({ ...user, email_verified: true });
                    toast.success('Email is already verified');
                  } else {
                    toast.success('Verification link sent to your email');
                  }
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Could not resend link');
                } finally {
                  setResendingVerify(false);
                }
              }}
              className="pressable min-h-[40px] sm:min-h-0 px-3 py-1.5 sm:py-1 rounded-md border border-line bg-surface text-ink font-medium hover:border-ink/30 disabled:opacity-40"
            >
              {resendingVerify ? 'Sending…' : 'Resend link'}
            </button>
          )}
        </div>

        <label className="block space-y-1.5">
          <span className="text-muted">Full name</span>
          <input
            type="text"
            required
            maxLength={120}
            autoCapitalize="words"
            enterKeyHint="done"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="cp-input w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-canvas text-ink"
          />
        </label>
      </section>

      <section className="pt-5 border-t border-line space-y-3">
        <button
          type="button"
          aria-expanded={showPassword}
          onClick={() => {
            setShowPassword((v) => {
              if (v) {
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
              }
              return !v;
            });
          }}
          className="w-full min-h-[44px] flex items-center justify-between text-left py-2 text-ink hover:opacity-80 transition-opacity duration-150"
        >
          <span className="inline-flex items-center gap-2 text-[13px] font-semibold">
            <Lock className="w-4 h-4 text-muted" strokeWidth={1.6} />
            {user.has_password === false ? 'Set password' : 'Change password'}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-muted transition-transform duration-150 [transition-timing-function:var(--ease-out)] ${showPassword ? 'rotate-0' : '-rotate-90'}`}
            strokeWidth={1.6}
          />
        </button>

        <div className="cp-collapse" data-open={showPassword ? 'true' : 'false'}>
          <div className="cp-collapse-inner">
            <div className="p-4 rounded-xl bg-canvas border border-line space-y-3">
              {user.has_password !== false && (
                <div className="space-y-1.5">
                  <label htmlFor="settings-current-password" className="block text-muted">
                    Current password
                  </label>
                  <PasswordInput
                    id="settings-current-password"
                    autoComplete="current-password"
                    enterKeyHint="next"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="bg-surface"
                  />
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="settings-new-password" className="block text-muted">
                    New password
                  </label>
                  <PasswordInput
                    id="settings-new-password"
                    minLength={8}
                    autoComplete="new-password"
                    enterKeyHint="next"
                    placeholder="Min 8 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="bg-surface"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="settings-confirm-password" className="block text-muted">
                    Confirm new password
                  </label>
                  <PasswordInput
                    id="settings-confirm-password"
                    minLength={8}
                    autoComplete="new-password"
                    enterKeyHint="done"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="bg-surface"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
