import React, { useMemo, useState } from 'react';
import { getTableOccupancy, useKatsuStore } from '../store/useKatsuStore';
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
    markOrderPaid,
    markTableSeated,
    clearTableOccupancy,
  } = useKatsuStore();

  const [activeTab, setActiveTab] = useState<WaiterTab>('ready');
  const [scope, setScope] = useState<WaiterScope>('mine');
  const [collectingOrderId, setCollectingOrderId] = useState<string | null>(null);
  const [tableActionNotice, setTableActionNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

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

  const unpaidCodOrders = useMemo(
    () => scopedOrders.filter((o) => o.paymentStatus === 'pending'),
    [scopedOrders]
  );

  const unpaidCodTotal = useMemo(
    () => unpaidCodOrders.reduce((sum, o) => sum + o.total, 0),
    [unpaidCodOrders]
  );

  const unpaidTotalByTableId = useMemo(() => {
    const map: Record<string, number> = {};
    state.orders.forEach((o) => {
      if (o.paymentStatus === 'pending') {
        map[o.tableId] = (map[o.tableId] ?? 0) + o.total;
      }
    });
    return map;
  }, [state.orders]);

  if (!hasWaiterAccess || !waiterStaff) {
    return <StaffLoginCard role="waiter" />;
  }

  const visibleTables = scope === 'all' ? tables : myAssignedTables;

  const handleCollectCod = async (orderId: string, tableLabel: string, amount: number) => {
    setTableActionNotice(null);
    setCollectingOrderId(orderId);
    const res = await markOrderPaid(orderId, waiterStaff.name);
    setCollectingOrderId(null);
    if (res.ok) {
      setTableActionNotice({
        type: 'success',
        text: `Confirmed ₹${amount.toLocaleString('en-IN')} cash collected from ${tableLabel} (#${orderId}).`,
      });
    } else {
      setTableActionNotice({
        type: 'error',
        text: res.error || `Could not confirm cash collection for ${tableLabel}.`,
      });
    }
  };

  const handleSeatTable = async (tableId: string, label: string) => {
    setTableActionNotice(null);
    await markTableSeated(tableId);
    setTableActionNotice({
      type: 'success',
      text: `${label} marked Seated (occupied on Reception selector).`,
    });
  };

  const handleClearTable = async (tableId: string, label: string) => {
    setTableActionNotice(null);
    const res = await clearTableOccupancy(tableId);
    if (res.ok) {
      setTableActionNotice({
        type: 'success',
        text: `${label} cleared and reopened for new guests.`,
      });
    } else {
      setTableActionNotice({
        type: 'error',
        text: res.error || `Could not clear ${label}.`,
      });
    }
  };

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
        {/* Assigned / Floor Tables Occupancy Strip */}
        <section
          aria-labelledby="my-tables-heading"
          className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="my-tables-heading"
                className="font-headline text-base font-semibold text-light-on-surface"
              >
                {scope === 'all' ? 'All Floor Tables & Occupancy' : 'Your Assigned Tables & Occupancy'}
              </h2>
              <p className="font-body text-[11px] text-light-on-surface-variant">
                Mark tables Seated for walk-ins, and tap Clear Table once guests leave so Reception opens the table.
              </p>
            </div>
            <span className="font-body text-xs text-light-on-surface-variant">
              Managed by Floor Manager
            </span>
          </div>

          {tableActionNotice && (
            <div
              role="status"
              className={`rounded px-3 py-2 font-body text-xs font-medium border flex items-center justify-between gap-2 ${
                tableActionNotice.type === 'error'
                  ? 'bg-light-surface-container border-light-primary text-light-primary'
                  : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface'
              }`}
            >
              <span>{tableActionNotice.text}</span>
              <button
                type="button"
                onClick={() => setTableActionNotice(null)}
                className="text-xs font-semibold hover:underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {visibleTables.length === 0 ? (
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
              {visibleTables.map((tbl) => {
                const session = tableSessionsById[tbl.id];
                const occupancy = getTableOccupancy(tbl, session, state.orders);
                const tableUnpaidTotal = unpaidTotalByTableId[tbl.id] ?? 0;

                const cardStyle =
                  occupancy === 'out_of_order'
                    ? 'bg-light-surface-container-low border-light-outline-variant opacity-60'
                    : tableUnpaidTotal > 0
                      ? 'bg-amber-50/90 dark:bg-amber-950/45 border-amber-400 dark:border-amber-600/80'
                      : occupancy === 'ready'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-success'
                        : occupancy === 'preparing'
                          ? 'bg-amber-50/70 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700/70'
                          : occupancy === 'dining'
                            ? 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700/70'
                            : occupancy === 'seated'
                              ? 'bg-orange-50/70 dark:bg-orange-950/40 border-orange-300 dark:border-orange-700/70'
                              : 'bg-light-surface-container-low border-light-outline-variant';

                const statusLabel =
                  occupancy === 'out_of_order'
                    ? 'Out of Order'
                    : occupancy === 'ready'
                      ? 'Ready!'
                      : occupancy === 'preparing'
                        ? 'In Kitchen'
                        : occupancy === 'dining'
                          ? 'Dining'
                          : occupancy === 'seated'
                            ? 'Seated'
                            : 'Open';

                const statusTextStyle =
                  occupancy === 'out_of_order'
                    ? 'text-light-primary'
                    : occupancy === 'ready'
                      ? 'text-success'
                      : occupancy === 'preparing'
                        ? 'text-amber-800 dark:text-amber-300'
                        : occupancy === 'dining'
                          ? 'text-sky-800 dark:text-sky-300'
                          : occupancy === 'seated'
                            ? 'text-orange-800 dark:text-orange-300'
                            : 'text-success';

                return (
                  <div
                    key={tbl.id}
                    className={`rounded-md px-3 py-2 border flex items-center justify-between gap-2 ${cardStyle}`}
                  >
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-semibold text-light-on-surface tabular-nums">
                          {tbl.label}
                        </span>
                        <span className={`font-body text-[11px] font-semibold ${statusTextStyle}`}>
                          {statusLabel}
                        </span>
                      </div>
                      {tableUnpaidTotal > 0 && (
                        <span className="font-mono text-[10px] font-bold text-amber-900 dark:text-amber-300 tabular-nums">
                          COD Due · ₹{tableUnpaidTotal.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>

                    {occupancy === 'open' && (
                      <button
                        type="button"
                        onClick={() => void handleSeatTable(tbl.id, tbl.label)}
                        className="px-2 py-0.5 rounded bg-light-surface-container-lowest border border-light-outline-variant hover:bg-light-surface-container font-body text-[11px] font-semibold text-light-on-surface transition-colors cursor-pointer shrink-0"
                      >
                        Seat
                      </button>
                    )}

                    {(occupancy === 'dining' || occupancy === 'seated') && (
                      <button
                        type="button"
                        onClick={() => void handleClearTable(tbl.id, tbl.label)}
                        className="px-2 py-0.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
                      >
                        Clear Table
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Pending COD Payment Acknowledgement Banner */}
        {unpaidCodOrders.length > 0 && (
          <section
            aria-labelledby="waiter-cod-alert-heading"
            className="rounded-lg bg-amber-50/95 dark:bg-amber-950/45 border-2 border-amber-400 dark:border-amber-600/80 p-4 flex flex-col gap-3 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    payments
                  </span>
                </div>
                <div className="min-w-0">
                  <h2
                    id="waiter-cod-alert-heading"
                    className="font-headline text-base font-bold text-amber-950 dark:text-amber-100 leading-tight"
                  >
                    Payment Yet to Be Collected (COD) · {unpaidCodOrders.length}{' '}
                    {unpaidCodOrders.length === 1 ? 'Order' : 'Orders'}
                  </h2>
                  <p className="font-body text-xs text-amber-900 dark:text-amber-200/90">
                    Collect cash at the table and confirm below before clearing the table.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded bg-amber-200/80 dark:bg-amber-900/60 border border-amber-400 dark:border-amber-600 font-mono text-sm font-bold text-amber-950 dark:text-amber-100 tabular-nums shrink-0">
                ₹{unpaidCodTotal.toLocaleString('en-IN')} Due
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {unpaidCodOrders.map((order) => {
                const statusWord =
                  order.status === 'delivered'
                    ? 'Delivered'
                    : order.status === 'ready'
                      ? 'Ready at Pass'
                      : order.status === 'prep'
                        ? 'Preparing'
                        : 'Queued';
                const isBusy = collectingOrderId === order.id;

                return (
                  <div
                    key={order.id}
                    className="rounded-md bg-white dark:bg-light-surface-container-lowest border border-amber-300 dark:border-amber-700/70 px-3 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-bold text-light-on-surface tabular-nums">
                          {order.table}
                        </span>
                        <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                          #{order.id}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-light-surface-container font-body text-[10px] font-semibold text-light-on-surface-variant">
                          {statusWord}
                        </span>
                      </div>
                      <span className="font-body text-[11px] text-amber-900 dark:text-amber-200">
                        Waiter: <strong>{order.waiter}</strong> ·{' '}
                        <span className="font-mono font-bold tabular-nums">
                          ₹{order.total.toLocaleString('en-IN')}
                        </span>{' '}
                        unpaid
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleCollectCod(order.id, order.table, order.total)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-700 hover:bg-amber-800 text-white font-body text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-60"
                    >
                      <span className="material-symbols-outlined text-sm" aria-hidden="true">
                        check_circle
                      </span>
                      <span>{isBusy ? 'Saving...' : 'Cash Collected'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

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

                const tblForOrder = tables.find((t) => t.id === task.tableId);
                const tblOccupancy = tblForOrder
                  ? getTableOccupancy(tblForOrder, tableSessionsById[task.tableId], state.orders)
                  : 'open';

                return (
                  <article
                    key={task.id}
                    className={`rounded-md bg-light-surface-container-lowest border p-4 shadow-sm flex flex-col gap-2.5 ${
                      task.isAddOn
                        ? 'border-amber-400 border-l-4 border-l-amber-500'
                        : 'border-light-outline-variant'
                    }`}
                  >
                    <header className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-1 rounded bg-light-surface-container text-light-on-surface font-mono text-base font-semibold tabular-nums">
                          {task.table}
                        </span>
                        {task.isAddOn && (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 font-body text-[11px] font-bold uppercase tracking-wide">
                            <span className="material-symbols-outlined text-xs" aria-hidden="true">
                              bolt
                            </span>
                            <span>Add-On</span>
                          </span>
                        )}
                        <span className="font-mono text-[13px] font-semibold text-light-on-surface-variant tabular-nums">
                          #{task.id}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-1 rounded-full ${badgeClass} font-body text-xs whitespace-nowrap shrink-0`}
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

                    {task.paymentStatus === 'pending' ? (
                      <div className="rounded bg-amber-50 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-700/70 px-3 py-2.5 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-body text-xs font-bold text-amber-950 dark:text-amber-100">
                            <span
                              className="material-symbols-outlined text-sm text-amber-700 dark:text-amber-300"
                              aria-hidden="true"
                            >
                              payments
                            </span>
                            <span>Payment Pending (COD)</span>
                          </span>
                          <span className="font-mono text-xs font-bold text-amber-950 dark:text-amber-100 tabular-nums">
                            ₹{task.total.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={collectingOrderId === task.id}
                          onClick={() => void handleCollectCod(task.id, task.table, task.total)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-amber-700 hover:bg-amber-800 text-white font-body text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            check_circle
                          </span>
                          <span>
                            {collectingOrderId === task.id
                              ? 'Confirming...'
                              : `Mark Cash Collected (₹${task.total.toLocaleString('en-IN')})`}
                          </span>
                        </button>
                      </div>
                    ) : task.paymentCollectedBy ? (
                      <div className="rounded bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/70 px-2.5 py-1.5 flex items-center justify-between gap-2 text-emerald-900 dark:text-emerald-200">
                        <span className="inline-flex items-center gap-1 font-body text-[11px] font-semibold">
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            check_circle
                          </span>
                          <span>COD Paid · Collected by {task.paymentCollectedBy}</span>
                        </span>
                        <span className="font-mono text-[11px] font-semibold tabular-nums">
                          ₹{task.total.toLocaleString('en-IN')}
                        </span>
                      </div>
                    ) : null}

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
                              Mark Delivered to {task.table}
                            </span>
                          </button>
                          <p className="font-body text-[11px] text-center text-light-on-surface-variant">
                            Table stays Occupied (Dining) until you tap Clear Table when guests leave
                          </p>
                        </div>
                      )}

                      {(task.status === 'prep' || task.status === 'new') && (
                        <div className="rounded bg-light-surface-container-low border border-light-outline-variant px-4 py-2 flex items-center justify-center gap-1.5 text-light-on-surface-variant">
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            skillet
                          </span>
                          <span className="font-body text-xs">
                            Kitchen is preparing this {task.isAddOn ? 'express add-on' : 'order'}
                          </span>
                        </div>
                      )}

                      {task.status === 'delivered' && (
                        <div className="flex flex-col gap-2">
                          <div className="rounded bg-light-surface-container-low border border-light-outline-variant px-4 py-2 flex items-center justify-center gap-1.5 text-success">
                            <span className="material-symbols-outlined text-sm" aria-hidden="true">
                              verified
                            </span>
                            <span className="font-body text-sm font-semibold">
                              Served at {task.table}
                            </span>
                          </div>
                          {tblOccupancy === 'dining' && tblForOrder && (
                            <button
                              type="button"
                              onClick={() => void handleClearTable(tblForOrder.id, tblForOrder.label)}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-light-primary bg-light-surface-container-lowest hover:bg-light-primary hover:text-light-on-primary text-light-primary font-body text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                                cleaning_services
                              </span>
                              <span>Clear {task.table} (Guests Left)</span>
                            </button>
                          )}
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
