import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { tableLabelToNumber, useKatsuStore } from '../store/useKatsuStore';
import { useTheme } from '../context/ThemeContext';

const ThemeToggleButton: React.FC<{ variant: 'inverse' | 'surface' }> = ({ variant }) => {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'Light' : 'Dark';

  const variantClass =
    variant === 'inverse'
      ? 'bg-light-surface-container/15 text-light-inverse-on-surface hover:bg-light-surface-container/25 border border-light-inverse-on-surface/15'
      : 'bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container border border-light-outline-variant';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary ${variantClass}`}
    >
      <span className="material-symbols-outlined text-sm" aria-hidden="true">
        {isDark ? 'light_mode' : 'dark_mode'}
      </span>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
};

export const TopNav: React.FC = () => {
  const {
    state,
    hasTableAssigned,
    isTableNotFound,
    isActiveTableOutOfOrder,
    isActiveTableUnavailable,
    cartCount,
    managerAuthed,
    logoutManager,
    kitchenStaff,
    logoutKitchenStaff,
    waiterStaff,
    logoutWaiterStaff,
  } = useKatsuStore();
  const location = useLocation();
  const isManagerRoute = location.pathname === '/manager';
  const isKitchenRoute = location.pathname === '/kitchen';
  const isWaiterRoute = location.pathname === '/waiter';
  const tableQuery =
    hasTableAssigned && state.activeTable
      ? `?table=${tableLabelToNumber(state.activeTable)}`
      : '';

  // 1. Standalone Manager Portal Bar
  if (isManagerRoute) {
    return (
      <nav
        aria-label="Katsu manager portal navigation"
        className="w-full bg-light-inverse-surface text-light-inverse-on-surface border-b border-light-outline-variant"
      >
        <div className="max-w-5xl mx-auto px-4 md:px-6 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="font-headline text-base font-bold tracking-tight text-light-inverse-on-surface whitespace-nowrap">
              Katsu Manager
            </span>
            <span className="hidden sm:inline-block text-xs text-light-inverse-on-surface/65 font-body">
              Admin Portal
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton variant="inverse" />
            {managerAuthed && (
              <button
                type="button"
                onClick={logoutManager}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container/15 text-light-inverse-on-surface hover:bg-light-surface-container/25 transition-colors text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  logout
                </span>
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </nav>
    );
  }

  // 2. Standalone Kitchen Display Bar (isolated from Waiter Display)
  if (isKitchenRoute) {
    return (
      <nav
        aria-label="Katsu kitchen display navigation"
        className="w-full bg-light-inverse-surface text-light-inverse-on-surface border-b border-light-outline-variant"
      >
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-base text-light-inverse-primary" aria-hidden="true">
              skillet
            </span>
            <span className="font-headline text-base font-bold tracking-tight text-light-inverse-on-surface whitespace-nowrap">
              Katsu Kitchen
            </span>
            <span className="hidden sm:inline-block text-xs text-light-inverse-on-surface/65 font-body">
              Kitchen Display Station
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {kitchenStaff ? (
              <>
                <span className="hidden md:inline-block font-body text-xs text-light-inverse-on-surface/80 whitespace-nowrap">
                  Chef: {kitchenStaff.name}
                </span>
                <ThemeToggleButton variant="inverse" />
                <button
                  type="button"
                  onClick={logoutKitchenStaff}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container/15 text-light-inverse-on-surface hover:bg-light-surface-container/25 transition-colors text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    logout
                  </span>
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <>
                <ThemeToggleButton variant="inverse" />
                <span className="hidden sm:inline-block font-body text-xs text-light-inverse-on-surface/65 whitespace-nowrap shrink-0">
                  Kitchen Staff Login
                </span>
              </>
            )}
          </div>
        </div>
      </nav>
    );
  }

  // 3. Standalone Waiter Floor Service Bar (isolated from Kitchen Display)
  if (isWaiterRoute) {
    return (
      <nav
        aria-label="Katsu waiter display navigation"
        className="w-full bg-light-inverse-surface text-light-inverse-on-surface border-b border-light-outline-variant"
      >
        <div className="max-w-6xl mx-auto px-4 md:px-6 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-base text-light-inverse-primary" aria-hidden="true">
              room_service
            </span>
            <span className="font-headline text-base font-bold tracking-tight text-light-inverse-on-surface whitespace-nowrap">
              Katsu Waiter
            </span>
            <span className="hidden sm:inline-block text-xs text-light-inverse-on-surface/65 font-body">
              Floor Service Display
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {waiterStaff ? (
              <>
                <span className="hidden md:inline-block font-body text-xs text-light-inverse-on-surface/80 whitespace-nowrap">
                  {waiterStaff.name}
                </span>
                <ThemeToggleButton variant="inverse" />
                <button
                  type="button"
                  onClick={logoutWaiterStaff}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container/15 text-light-inverse-on-surface hover:bg-light-surface-container/25 transition-colors text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    logout
                  </span>
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <>
                <ThemeToggleButton variant="inverse" />
                <span className="hidden sm:inline-block font-body text-xs text-light-inverse-on-surface/65 whitespace-nowrap shrink-0">
                  Waiter Staff Login
                </span>
              </>
            )}
          </div>
        </div>
      </nav>
    );
  }

  // 4. Pure Customer Navigation — Reception View-Only on / vs Table Ordering on /?table=XX
  const customerItems =
    hasTableAssigned && !isActiveTableUnavailable
      ? [
          { path: '/', to: `/${tableQuery}`, label: 'Menu' },
          { path: '/explore', to: `/explore${tableQuery}`, label: 'Explore' },
          { path: '/checkout', to: `/checkout${tableQuery}`, label: 'Payment' },
        ]
      : [
          { path: '/', to: '/', label: 'Menu' },
          { path: '/explore', to: '/explore', label: 'Explore' },
        ];

  return (
    <nav
      aria-label="Customer ordering navigation"
      className="w-full bg-light-surface-container-lowest border-b border-light-outline-variant"
    >
      <div className="max-w-5xl mx-auto px-4 md:px-6 h-12 flex items-center justify-between gap-3 md:gap-8">
        <Link
          to={hasTableAssigned && !isTableNotFound ? `/${tableQuery}` : '/'}
          className="font-headline text-lg font-bold tracking-tight text-light-on-surface hover:text-light-primary transition-colors whitespace-nowrap shrink-0"
        >
          Katsu
        </Link>

        <div className="flex items-center gap-4 md:gap-7 overflow-x-auto no-scrollbar">
          {customerItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-light-primary font-semibold'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {item.label}
                {item.path === '/checkout' && cartCount > 0 && (
                  <span className="ml-1 font-mono text-xs tabular-nums text-light-primary">
                    ({cartCount})
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-light-primary"
                  />
                )}
              </Link>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggleButton variant="surface" />
          {isTableNotFound ? (
            <div
              title="This table does not exist on the floor plan"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-semibold whitespace-nowrap shrink-0 select-none bg-light-surface-container-low text-light-primary border-light-primary"
            >
              <span className="material-symbols-outlined text-sm text-light-primary" aria-hidden="true">
                error_outline
              </span>
              <span className="font-mono tabular-nums">404 · Not Found</span>
            </div>
          ) : hasTableAssigned && state.activeTable ? (
            <div
              title={
                isActiveTableOutOfOrder
                  ? 'This table is temporarily out of order'
                  : 'Locked to your scanned table QR code'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-semibold whitespace-nowrap shrink-0 select-none ${
                isActiveTableOutOfOrder
                  ? 'bg-light-surface-container-low text-light-primary border-light-primary'
                  : 'bg-light-surface-container text-light-on-surface border-light-outline-variant'
              }`}
            >
              <span className="material-symbols-outlined text-sm text-light-primary" aria-hidden="true">
                {isActiveTableOutOfOrder ? 'block' : 'qr_code_2'}
              </span>
              <span className="font-mono tabular-nums">{state.activeTable}</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-light-surface-container text-light-on-surface-variant border border-light-outline-variant text-xs font-semibold whitespace-nowrap shrink-0 select-none">
              <span className="material-symbols-outlined text-sm text-light-primary" aria-hidden="true">
                restaurant_menu
              </span>
              <span>Reception</span>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};
