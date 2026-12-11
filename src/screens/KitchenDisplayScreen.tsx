import React, { useMemo } from 'react';
import { useKatsuStore } from '../store/useKatsuStore';
import { KitchenOrder } from '../types/katsu';
import { KatsuLogo } from '../components/KatsuLogo';
import { StaffLoginCard } from '../components/StaffLoginCard';

export const KitchenDisplayScreen: React.FC = () => {
  const {
    state,
    kitchenStaff,
    firestoreLoading,
    advanceOrderStatus,
    seedSampleOrders,
  } = useKatsuStore();

  const hasKitchenAccess = Boolean(
    kitchenStaff && (kitchenStaff.role === 'kitchen' || kitchenStaff.role === 'both')
  );

  const newOrders = useMemo(
    () =>
      state.orders
        .filter((o) => o.status === 'new')
        .sort((a, b) => Number(Boolean(b.isAddOn)) - Number(Boolean(a.isAddOn))),
    [state.orders]
  );
  const prepOrders = useMemo(
    () => state.orders.filter((o) => o.status === 'prep'),
    [state.orders]
  );
  const readyOrders = useMemo(
    () => state.orders.filter((o) => o.status === 'ready'),
    [state.orders]
  );

  if (!hasKitchenAccess) {
    return <StaffLoginCard role="kitchen" />;
  }

  const renderOrderCard = (order: KitchenOrder) => {
    return (
      <article
        key={order.id}
        className={`rounded-md bg-light-surface-container-lowest border p-4 shadow-sm flex flex-col gap-2.5 ${
          order.isAddOn
            ? 'border-amber-400 border-l-4 border-l-amber-500'
            : 'border-light-outline-variant'
        }`}
      >
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-1 rounded bg-light-surface-container text-light-on-surface font-mono text-base font-semibold tabular-nums">
              {order.table}
            </span>
            {order.isAddOn && (
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 font-body text-[11px] font-bold uppercase tracking-wide">
                <span className="material-symbols-outlined text-xs" aria-hidden="true">
                  bolt
                </span>
                <span>Add-On</span>
              </span>
            )}
            <span className="font-mono text-[13px] font-semibold text-light-on-surface-variant tabular-nums">
              #{order.id}
            </span>
          </div>
          <span className="font-body text-xs text-light-on-surface-variant tabular-nums shrink-0">
            {order.elapsedLabel}
          </span>
        </header>

        <div className="font-body text-xs text-light-on-surface-variant flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5">
            <span className="material-symbols-outlined text-sm text-light-primary" aria-hidden="true">
              person
            </span>
            <span>
              Server: <strong className="text-light-on-surface">{order.waiter}</strong>
            </span>
          </span>
          {order.isAddOn && order.parentOrderId && (
            <span className="font-mono text-[11px] text-amber-800 dark:text-amber-300">
              Express add-on · #{order.parentOrderId}
            </span>
          )}
        </div>

        <ul className="flex flex-col">
          {order.items.map((it, idx) => (
            <li
              key={`${order.id}-${it.itemId}-${idx}`}
              className="flex items-baseline gap-2 py-1 border-b border-light-outline-variant last:border-b-0"
            >
              <span className="font-mono text-[13px] font-semibold text-light-primary tabular-nums shrink-0">
                {it.qty}×
              </span>
              <span className="font-body text-sm text-light-on-surface">{it.name}</span>
            </li>
          ))}
        </ul>

        {order.note && (
          <div className="rounded bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 flex items-center gap-1.5">
            <span
              className="material-symbols-outlined text-sm text-warning shrink-0"
              aria-hidden="true"
            >
              edit_note
            </span>
            <span className="font-body text-xs text-light-on-surface">{order.note}</span>
          </div>
        )}

        <footer className="pt-1">
          {order.status === 'new' && (
            <button
              type="button"
              onClick={() => void advanceOrderStatus(order.id)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container active:scale-[0.99] transition-colors duration-100 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                check
              </span>
              <span className="font-body text-sm font-semibold">Accept Order</span>
            </button>
          )}

          {order.status === 'prep' && (
            <button
              type="button"
              onClick={() => void advanceOrderStatus(order.id)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded bg-light-inverse-surface text-light-inverse-on-surface hover:bg-light-on-surface active:scale-[0.99] transition-colors duration-100 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                done_all
              </span>
              <span className="font-body text-sm font-semibold">Mark Ready for Pickup</span>
            </button>
          )}

          {order.status === 'ready' && (
            <div className="rounded bg-light-surface-container-low border border-success/40 px-3 py-2.5 flex items-center justify-center gap-2 text-success">
              <span className="material-symbols-outlined text-base shrink-0" aria-hidden="true">
                room_service
              </span>
              <span className="font-body text-xs font-semibold text-center">
                At Pass · Waiting for {order.waiter}
              </span>
            </div>
          )}
        </footer>
      </article>
    );
  };

  return (
    <div className="min-h-[calc(100vh-3rem)] w-full bg-light-surface flex flex-col">
      {/* Top Kitchen Header */}
      <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-4 md:px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <KatsuLogo className="w-10 h-10" />
            <div>
              <h1 className="font-headline text-2xl md:text-3xl font-bold text-light-on-surface leading-tight tracking-tight">
                Kitchen Display
              </h1>
              <p className="font-body text-sm text-light-on-surface-variant">
                Signed in as {kitchenStaff?.name} · Accept tickets &amp; mark ready for waiter pickup
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {state.orders.length === 0 && !firestoreLoading && (
              <button
                type="button"
                onClick={() => void seedSampleOrders()}
                className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container font-body text-xs font-semibold transition-colors cursor-pointer"
              >
                Load Sample Orders
              </button>
            )}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-light-surface-container-low text-light-on-surface border border-light-outline-variant">
              <span className="font-mono text-[13px] font-semibold tabular-nums whitespace-nowrap">
                {newOrders.length} New · {prepOrders.length} Prep · {readyOrders.length} At Pass
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Three-Column Kitchen Board */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 py-6 flex flex-col gap-6">
        {firestoreLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {[0, 1, 2].map((col) => (
              <div
                key={col}
                className="h-64 rounded-lg bg-light-surface-container-low border border-light-outline-variant p-4 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Column 1: New Orders */}
            <section
              aria-labelledby="col-new-heading"
              className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-4 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant">
                <div className="flex items-center gap-2">
                  <span
                    className="material-symbols-outlined text-base text-light-primary"
                    aria-hidden="true"
                  >
                    notifications_active
                  </span>
                  <h2
                    id="col-new-heading"
                    className="font-headline text-xl font-semibold text-light-on-surface"
                  >
                    New Orders
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-light-primary text-light-on-primary font-mono text-[13px] font-semibold tabular-nums">
                  {newOrders.length}
                </span>
              </div>
              <div className="flex flex-col gap-4">
                {newOrders.length ? (
                  newOrders.map(renderOrderCard)
                ) : (
                  <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 text-center flex flex-col items-center gap-2">
                    <p className="font-body text-sm text-light-on-surface-variant">
                      No new orders yet. Paid table orders arrive here live.
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Column 2: Preparing */}
            <section
              aria-labelledby="col-prep-heading"
              className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-4 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant">
                <div className="flex items-center gap-2">
                  <span
                    className="material-symbols-outlined text-base text-warning"
                    aria-hidden="true"
                  >
                    skillet
                  </span>
                  <h2
                    id="col-prep-heading"
                    className="font-headline text-xl font-semibold text-light-on-surface"
                  >
                    Preparing
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface border border-light-outline-variant font-mono text-[13px] font-semibold tabular-nums">
                  {prepOrders.length}
                </span>
              </div>
              <div className="flex flex-col gap-4">
                {prepOrders.length ? (
                  prepOrders.map(renderOrderCard)
                ) : (
                  <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 text-center">
                    <p className="font-body text-sm text-light-on-surface-variant">
                      Nothing cooking right now
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Column 3: Ready at Pass (Awaiting Waiter Pickup) */}
            <section
              aria-labelledby="col-ready-heading"
              className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-4 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant">
                <div className="flex items-center gap-2">
                  <span
                    className="material-symbols-outlined text-base text-success"
                    aria-hidden="true"
                  >
                    room_service
                  </span>
                  <h2
                    id="col-ready-heading"
                    className="font-headline text-xl font-semibold text-light-on-surface"
                  >
                    Ready at Pass
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-success text-on-success font-mono text-[13px] font-semibold tabular-nums">
                  {readyOrders.length}
                </span>
              </div>
              <div className="flex flex-col gap-4">
                {readyOrders.length ? (
                  readyOrders.map(renderOrderCard)
                ) : (
                  <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 text-center">
                    <p className="font-body text-sm text-light-on-surface-variant">
                      All plated dishes have been picked up
                    </p>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
