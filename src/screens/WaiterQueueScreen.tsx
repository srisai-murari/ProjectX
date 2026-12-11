import React, { useMemo, useState } from 'react';
import { useKatsuStore } from '../store/useKatsuStore';
import { KatsuLogo } from '../components/KatsuLogo';
import { StaffLoginCard } from '../components/StaffLoginCard';

type WaiterTab = 'ready' | 'prep' | 'delivered';
type WaiterScope = 'mine' | 'all';

export const WaiterQueueScreen: React.FC = () => {
  const {
    state,
    tables,
    tableSessionsById,
    waiterStaff,
    firestoreLoading,
    markOrderDelivered,
  } = useKatsuStore();

  const [activeTab, setActiveTab] = useState<WaiterTab>('ready');
  const [scope, setScope] = useState<WaiterScope>('mine');

  const hasWaiterAccess = Boolean(
    waiterStaff && (waiterStaff.role === 'waiter' || waiterStaff.role === 'both')
  );

  // Tables explicitly assigned to this signed-in waiter by Manager
  const myAssignedTables = useMemo(() => {
    if (!waiterStaff) return [];
    const targetName = waiterStaff.name.trim().toLowerCase();
    return tables.filter(
      (tbl) => (tbl.assignedWaiter ?? '').trim().toLowerCase() === targetName
    );
  }, [tables, waiterStaff]);

  const myAssignedTableIds = useMemo(
    () => new Set(myAssignedTables.map((t) => t.id)),
    [myAssignedTables]
  );

  const scopedOrders = useMemo(() => {
    if (scope === 'all' || !waiterStaff) return state.orders;
    const myName = waiterStaff.name.trim().toLowerCase();
    return state.orders.filter(
      (o) =>
        o.waiter.trim().toLowerCase() === myName || myAssignedTableIds.has(o.tableId)
    );
  }, [myAssignedTableIds, scope, state.orders, waiterStaff]);

  const readyList = useMemo(
    () => scopedOrders.filter((o) => o.status === 'ready'),
    [scopedOrders]
  );
  const prepList = useMemo(
    () => scopedOrders.filter((o) => o.status === 'prep' || o.status === 'new'),
    [scopedOrders]
  );
  const deliveredList = useMemo(
    () => scopedOrders.filter((o) => o.status === 'delivered'),
    [scopedOrders]
  );

  if (!hasWaiterAccess || !waiterStaff) {
    return <StaffLoginCard role="waiter" />;
  }

  const currentList =
    activeTab === 'ready'
      ? readyList
      : activeTab === 'prep'
        ? prepList
        : deliveredList;

  const headingMap: Record<WaiterTab, string> = {
    ready: 'Ready for Pickup',
    prep: 'Preparing in Kitchen',
    delivered: 'Delivered to Table',
  };

  return (
    <div className="min-h-[calc(100vh-3rem)] w-full max-w-6xl mx-auto bg-light-surface flex flex-col">
      {/* Sticky Waiter Floor Service Header */}
      <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-4 md:px-6 pt-4 pb-3 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <KatsuLogo className="w-9 h-9" />
            <div className="min-w-0">
              <h1 className="font-headline text-2xl font-bold text-light-on-surface leading-none tracking-tight">
                {waiterStaff.name}&apos;s Floor Display
              </h1>
              <p className="font-body text-xs text-light-on-surface-variant truncate mt-0.5">
                {myAssignedTables.length > 0
                  ? `Assigned ${myAssignedTables.length} ${myAssignedTables.length === 1 ? 'table' : 'tables'} · Pick up ready dishes & mark delivered`
                  : 'No specific tables assigned yet — ask Manager to assign your tables or view All Floor'}
              </p>
            </div>
          </div>

          {/* Scope Switcher: My Tables vs All Floor */}
          <div
            role="group"
            aria-label="Waiter floor scope"
            className="inline-flex items-center rounded-md bg-light-surface-container p-0.5 border border-light-outline-variant shrink-0"
          >
            <button
              type="button"
              aria-pressed={scope === 'mine'}
              onClick={() => setScope('mine')}
              className={`px-3 py-1 rounded text-xs font-semibold font-body transition-colors cursor-pointer ${
                scope === 'mine'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              My Tables ({myAssignedTables.length})
            </button>
            <button
              type="button"
              aria-pressed={scope === 'all'}
              onClick={() => setScope('all')}
              className={`px-3 py-1 rounded text-xs font-semibold font-body transition-colors cursor-pointer ${
                scope === 'all'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              All Floor
            </button>
          </div>
        </div>

        {/* Waiter Status Tabs */}
        <nav
          aria-label="Order status tabs"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          <button
            type="button"
            aria-pressed={activeTab === 'ready'}
            onClick={() => setActiveTab('ready')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full transition-colors duration-100 shrink-0 cursor-pointer ${
              activeTab === 'ready'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span className="font-body text-sm font-semibold whitespace-nowrap">
              Ready for Pickup
            </span>
            <span className="font-mono text-xs tabular-nums">({readyList.length})</span>
          </button>

          <button
            type="button"
            aria-pressed={activeTab === 'prep'}
            onClick={() => setActiveTab('prep')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full transition-colors duration-100 shrink-0 cursor-pointer ${
              activeTab === 'prep'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span className="font-body text-sm font-semibold whitespace-nowrap">
              In Kitchen
            </span>
            <span className="font-mono text-xs tabular-nums">({prepList.length})</span>
          </button>

          <button
            type="button"
            aria-pressed={activeTab === 'delivered'}
            onClick={() => setActiveTab('delivered')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full transition-colors duration-100 shrink-0 cursor-pointer ${
              activeTab === 'delivered'
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span className="font-body text-sm font-semibold whitespace-nowrap">
              Delivered
            </span>
            <span className="font-mono text-xs tabular-nums">({deliveredList.length})</span>
          </button>
        </nav>
      </header>

      {/* Main Waiter Floor Content */}
      <main className="flex-1 px-4 md:px-6 pt-4 pb-10 flex flex-col gap-6">
        {/* Assigned Tables Overview Strip */}
        <section
          aria-labelledby="my-tables-heading"
          className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="my-tables-heading"
              className="font-headline text-base font-semibold text-light-on-surface"
            >
              Your Assigned Tables
            </h2>
            <span className="font-body text-xs text-light-on-surface-variant">
              Managed by Floor Manager
            </span>
          </div>

          {myAssignedTables.length === 0 ? (
            <div className="rounded bg-light-surface-container-low border border-light-outline-variant px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <p className="font-body text-xs text-light-on-surface-variant">
                No tables are assigned to <strong>{waiterStaff.name}</strong> yet. Ask the manager
                to assign tables in Manager Portal, or switch to All Floor above.
              </p>
              {scope === 'mine' && (
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className="px-2.5 py-1 rounded bg-light-surface-container border border-light-outline-variant font-body text-xs font-semibold text-light-on-surface hover:bg-light-surface-container-high cursor-pointer"
                >
                  View All Floor
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {myAssignedTables.map((tbl) => {
                const session = tableSessionsById[tbl.id];
                const isOutOfOrder = tbl.status === 'out_of_order';
                const isReady = Boolean(session && session.status === 'ready');
                const isCooking = Boolean(
                  session && (session.status === 'new' || session.status === 'prep')
                );

                return (
                  <div
                    key={tbl.id}
                    className={`rounded-md px-3 py-2 border flex items-center gap-2 ${
                      isOutOfOrder
                        ? 'bg-light-surface-container-low border-light-outline-variant opacity-60'
                        : isReady
                          ? 'bg-emerald-50 border-success'
                          : isCooking
                            ? 'bg-amber-50/70 border-amber-300'
                            : 'bg-light-surface-container-low border-light-outline-variant'
                    }`}
                  >
                    <span className="font-mono text-xs font-semibold text-light-on-surface tabular-nums">
                      {tbl.label}
                    </span>
                    <span
                      className={`font-body text-[11px] font-semibold ${
                        isOutOfOrder
                          ? 'text-light-primary'
                          : isReady
                            ? 'text-success'
                            : isCooking
                              ? 'text-amber-800'
                              : 'text-light-on-surface-variant'
                      }`}
                    >
                      {isOutOfOrder
                        ? 'Out of Order'
                        : isReady
                          ? 'Ready!'
                          : isCooking
                            ? 'In Kitchen'
                            : 'Open'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Ready at Kitchen Pass Alert */}
        {readyList.length > 0 && (
          <section className="rounded-md bg-light-surface-container-low border border-success/50 p-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-success text-on-success flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  notifications_active
                </span>
              </div>
              <div className="min-w-0">
                <p className="font-body text-base font-semibold text-light-on-surface">
                  {readyList.length} {readyList.length === 1 ? 'order' : 'orders'} ready at
                  kitchen pass
                </p>
                <p className="font-body text-xs text-light-on-surface-variant">
                  Pick up hot dishes and tap Mark Delivered once placed on the table
                </p>
              </div>
            </div>
            <span className="font-mono text-[13px] font-semibold text-success whitespace-nowrap shrink-0">
              Pass #1
            </span>
          </section>
        )}

        {/* Orders Grid */}
        <section aria-labelledby="orders-section-heading" className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2
              id="orders-section-heading"
              className="font-headline text-xl font-semibold text-light-on-surface"
            >
              {headingMap[activeTab]}
            </h2>
            <span className="font-body text-xs text-light-on-surface-variant tabular-nums">
              {currentList.length} {currentList.length === 1 ? 'order' : 'orders'}
            </span>
          </div>

          {firestoreLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-44 rounded-md bg-light-surface-container-low border border-light-outline-variant animate-pulse"
                />
              ))}
            </div>
          ) : currentList.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-6 text-center flex flex-col items-center gap-1">
              <span
                className="material-symbols-outlined text-2xl text-light-on-surface-variant"
                aria-hidden="true"
              >
                task_alt
              </span>
              <p className="font-body text-base font-semibold text-light-on-surface">
                All caught up
              </p>
              <p className="font-body text-xs text-light-on-surface-variant">
                {scope === 'mine'
                  ? 'No orders in this tab for your assigned tables right now.'
                  : 'No orders in this queue right now.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
              {currentList.map((task) => {
                let badgeClass =
                  'bg-light-surface-container text-light-on-surface border border-light-outline-variant';
                let badgeText = task.status === 'new' ? 'Queued' : 'Preparing';
                if (task.status === 'ready') {
                  badgeClass = 'bg-success text-on-success';
                  badgeText = 'Ready at Pass';
                } else if (task.status === 'delivered') {
                  badgeClass =
                    'bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant';
                  badgeText = task.elapsedLabel;
                }

                return (
                  <article
                    key={task.id}
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 shadow-sm flex flex-col gap-2.5"
                  >
                    <header className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-1 rounded bg-light-surface-container text-light-on-surface font-mono text-base font-semibold tabular-nums">
                          {task.table}
                        </span>
                        <span className="font-mono text-[13px] font-semibold text-light-on-surface-variant tabular-nums">
                          #{task.id}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-1 rounded-full ${badgeClass} font-body text-xs whitespace-nowrap`}
                      >
                        {badgeText}
                      </span>
                    </header>

                    <div className="font-body text-xs text-light-on-surface-variant">
                      Server: <strong className="text-light-on-surface">{task.waiter}</strong>
                    </div>

                    <ul className="flex flex-col">
                      {task.items.map((it, idx) => (
                        <li
                          key={`${task.id}-${it.itemId}-${idx}`}
                          className="flex items-baseline gap-2 py-1 border-b border-light-outline-variant last:border-b-0"
                        >
                          <span className="font-mono text-[13px] font-semibold text-light-primary tabular-nums shrink-0">
                            {it.qty}×
                          </span>
                          <span className="font-body text-sm text-light-on-surface">
                            {it.name}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {task.note && (
                      <div className="rounded bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5 flex items-center gap-1.5">
                        <span
                          className="material-symbols-outlined text-sm text-warning shrink-0"
                          aria-hidden="true"
                        >
                          edit_note
                        </span>
                        <span className="font-body text-xs text-light-on-surface">
                          {task.note}
                        </span>
                      </div>
                    )}

                    <footer className="pt-1">
                      {task.status === 'ready' && (
                        <div className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            onClick={() => void markOrderDelivered(task.id)}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container active:scale-[0.99] transition-colors duration-100 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-base" aria-hidden="true">
                              room_service
                            </span>
                            <span className="font-body text-sm font-semibold">
                              Mark Delivered · Free {task.table}
                            </span>
                          </button>
                          <p className="font-body text-[11px] text-center text-light-on-surface-variant">
                            Unlocks {task.table}&apos;s QR code for the next order
                          </p>
                        </div>
                      )}

                      {(task.status === 'prep' || task.status === 'new') && (
                        <div className="rounded bg-light-surface-container-low border border-light-outline-variant px-4 py-2 flex items-center justify-center gap-1.5 text-light-on-surface-variant">
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            skillet
                          </span>
                          <span className="font-body text-xs">
                            Kitchen is preparing this order
                          </span>
                        </div>
                      )}

                      {task.status === 'delivered' && (
                        <div className="rounded bg-light-surface-container-low border border-light-outline-variant px-4 py-2 flex items-center justify-center gap-1.5 text-success">
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            verified
                          </span>
                          <span className="font-body text-sm font-semibold">
                            Served at {task.table}
                          </span>
                        </div>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
