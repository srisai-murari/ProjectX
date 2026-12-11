import React, { useState } from 'react';
import { useKatsuStore } from '../store/useKatsuStore';
import { KatsuLogo } from './KatsuLogo';

interface StaffLoginCardProps {
  role: 'kitchen' | 'waiter';
}

export const StaffLoginCard: React.FC<StaffLoginCardProps> = ({ role }) => {
  const {
    loginKitchenStaff,
    kitchenAuthBusy,
    kitchenAuthError,
    clearKitchenAuthError,
    loginWaiterStaff,
    waiterAuthBusy,
    waiterAuthError,
    clearWaiterAuthError,
  } = useKatsuStore();

  const [staffId, setStaffId] = useState('');
  const [password, setPassword] = useState('');

  const isKitchen = role === 'kitchen';
  const authBusy = isKitchen ? kitchenAuthBusy : waiterAuthBusy;
  const authError = isKitchen ? kitchenAuthError : waiterAuthError;
  const clearError = isKitchen ? clearKitchenAuthError : clearWaiterAuthError;

  const title = isKitchen ? 'Kitchen Display Login' : 'Waiter Display Login';
  const subtitle = isKitchen
    ? 'Sign in with your Kitchen Staff ID to accept and prepare table orders'
    : 'Sign in with your Waiter ID to view your assigned tables and mark orders delivered';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = isKitchen
      ? await loginKitchenStaff(staffId, password)
      : await loginWaiterStaff(staffId, password);
    if (ok) {
      setPassword('');
    }
  };

  return (
    <div className="min-h-[calc(100vh-3rem)] w-full bg-light-surface flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 shadow-sm flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <KatsuLogo className="w-10 h-10" />
          <div>
            <h1 className="font-headline text-2xl font-bold text-light-on-surface leading-tight tracking-tight">
              {title}
            </h1>
            <p className="font-body text-xs text-light-on-surface-variant text-pretty">
              {subtitle}
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`staff-id-${role}`}
              className="font-body text-xs font-semibold text-light-on-surface"
            >
              Staff ID
            </label>
            <input
              id={`staff-id-${role}`}
              type="text"
              autoComplete="username"
              required
              value={staffId}
              onChange={(e) => {
                setStaffId(e.target.value);
                if (authError) clearError();
              }}
              placeholder={isKitchen ? 'e.g. chef1' : 'e.g. ananya'}
              className="w-full px-3 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary focus:border-light-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`staff-pass-${role}`}
              className="font-body text-xs font-semibold text-light-on-surface"
            >
              Password
            </label>
            <input
              id={`staff-pass-${role}`}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (authError) clearError();
              }}
              placeholder="Enter staff password"
              className="w-full px-3 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary focus:border-light-primary"
            />
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded bg-light-surface-container border border-light-primary px-3 py-2 flex items-center gap-2 text-light-primary"
            >
              <span className="material-symbols-outlined text-base shrink-0" aria-hidden="true">
                error
              </span>
              <span className="font-body text-xs font-medium">{authError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={authBusy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              login
            </span>
            <span>{authBusy ? 'Verifying...' : 'Sign In'}</span>
          </button>
        </form>

        <p className="font-body text-xs text-light-on-surface-variant border-t border-light-outline-variant pt-3 text-pretty">
          Need a Staff ID or password reset? Ask your floor manager to create or update your
          credentials in the Manager Portal.
        </p>
      </div>
    </div>
  );
};
