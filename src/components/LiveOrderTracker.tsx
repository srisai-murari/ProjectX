import React from 'react';
import { KitchenOrder, OrderStatus } from '../types/katsu';

interface LiveOrderTrackerProps {
  order: KitchenOrder;
  showReceipt?: boolean;
  onStartNewOrder?: () => void;
}

const STEPS: {
  key: OrderStatus;
  label: string;
  icon: string;
}[] = [
  { key: 'new', label: 'Order Sent', icon: 'receipt_long' },
  { key: 'prep', label: 'Getting Ready', icon: 'skillet' },
  { key: 'ready', label: 'On the Way', icon: 'room_service' },
  { key: 'delivered', label: 'On Table', icon: 'verified' },
];

const STATUS_INDEX: Record<OrderStatus, number> = {
  new: 0,
  prep: 1,
  ready: 2,
  delivered: 3,
};

function getWaiterInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export const LiveOrderTracker: React.FC<LiveOrderTrackerProps> = ({
  order,
  showReceipt = false,
  onStartNewOrder,
}) => {
  const currentStep = STATUS_INDEX[order.status];
  const isCodPending = order.paymentStatus === 'pending';

  const statusMeta: Record<
    OrderStatus,
    {
      headline: string;
      message: string;
      eta: string;
      icon: string;
      badgeClass: string;
    }
  > = {
    new: {
      headline: 'Order Sent to Kitchen',
      message: isCodPending
        ? `Order placed (Cash on Delivery). Waiting for the chef — ₹${order.total.toLocaleString('en-IN')} cash due at ${order.table}.`
        : `Payment confirmed. Waiting for the chef to accept your order for ${order.table}.`,
      eta: '~12 min',
      icon: 'receipt_long',
      badgeClass: 'bg-light-surface-container text-light-primary',
    },
    prep: {
      headline: 'Order is getting ready, please wait',
      message: `Chef has accepted your order! Your dishes are being freshly prepared for ${order.table}.`,
      eta: '~6 min',
      icon: 'skillet',
      badgeClass: 'bg-light-surface-container text-warning',
    },
    ready: {
      headline: 'Food is Ready · On the Way',
      message: `${order.waiter} is bringing your hot dishes directly to ${order.table}.`,
      eta: '~2 min',
      icon: 'room_service',
      badgeClass: 'bg-success text-on-success',
    },
    delivered: {
      headline: 'Food is on Your Table',
      message: `Served to ${order.table} by ${order.waiter}. Enjoy your meal!`,
      eta: 'Delivered',
      icon: 'verified',
      badgeClass: 'bg-success text-on-success',
    },
  };

  const meta = statusMeta[order.status];
  const totalDishCount = order.items.reduce((acc, it) => acc + it.qty, 0);

  return (
    <section
      aria-labelledby={`live-order-heading-${order.id}`}
      className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-sm overflow-hidden"
    >
      {/* Top Status Banner */}
      <div className="px-4 py-4 bg-light-surface-container-low border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              order.status === 'delivered' || order.status === 'ready'
                ? 'bg-success text-on-success'
                : order.status === 'prep'
                  ? 'bg-warning text-light-on-primary'
                  : 'bg-light-primary text-light-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-xl" aria-hidden="true">
              {meta.icon}
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                id={`live-order-heading-${order.id}`}
                className="font-headline text-xl font-bold text-light-on-surface leading-tight"
              >
                {meta.headline}
              </h2>
              {order.isAddOn && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 font-body text-[11px] font-bold uppercase tracking-wide">
                  <span className="material-symbols-outlined text-xs" aria-hidden="true">
                    bolt
                  </span>
                  Express Add-On
                </span>
              )}
              {isCodPending ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 font-body text-[11px] font-bold uppercase tracking-wide">
                  <span className="material-symbols-outlined text-xs" aria-hidden="true">
                    payments
                  </span>
                  COD · Payment Pending
                </span>
              ) : order.paymentCollectedBy ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700/70 text-emerald-900 dark:text-emerald-200 font-body text-[11px] font-bold uppercase tracking-wide">
                  <span className="material-symbols-outlined text-xs" aria-hidden="true">
                    check_circle
                  </span>
                  COD Paid
                </span>
              ) : null}
            </div>
            <p className="font-body text-xs text-light-on-surface-variant text-pretty mt-0.5">
              {meta.message}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs font-semibold text-light-on-surface-variant tabular-nums">
            #{order.id} · {order.table}
          </span>
          <span
            className={`px-2.5 py-1 rounded-full font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${meta.badgeClass}`}
          >
            {meta.eta}
          </span>
        </div>
      </div>

      {/* 4-Stage Horizontal Progress Stepper */}
      <div className="px-4 pt-5 pb-4">
        <ol className="grid grid-cols-4 gap-1.5 relative" aria-label="Order progress">
          {STEPS.map((step, idx) => {
            const completed = idx < currentStep || order.status === 'delivered';
            const active = idx === currentStep && order.status !== 'delivered';
            return (
              <li
                key={step.key}
                className="flex flex-col items-center text-center gap-1.5 relative"
              >
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-3.5 -left-1/2 w-full h-0.5 -z-0 ${
                      idx <= currentStep ? 'bg-light-primary' : 'bg-light-outline-variant'
                    }`}
                  />
                )}
                <span
                  className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center border transition-colors ${
                    completed
                      ? 'bg-success border-success text-on-success'
                      : active
                        ? 'bg-light-primary border-light-primary text-light-on-primary'
                        : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    {completed ? 'check' : step.icon}
                  </span>
                </span>
                <span
                  className={`font-body text-[11px] leading-tight ${
                    active || completed
                      ? 'font-semibold text-light-on-surface'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Waiter & Payment Summary */}
      <div className="px-4 pb-4 flex flex-col gap-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 items-stretch">
          <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                <span className="font-body text-xs font-semibold">
                  {getWaiterInitials(order.waiter)}
                </span>
              </div>
              <div className="min-w-0">
                <p className="font-body text-sm font-semibold text-light-on-surface truncate">
                  {order.waiter}
                </p>
                <p className="font-body text-xs text-light-on-surface-variant">
                  Assigned Waiter · {order.table}
                </p>
              </div>
            </div>
            <span
              className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                isCodPending ? 'text-amber-800 dark:text-amber-300' : 'text-success'
              }`}
            >
              {isCodPending
                ? `₹${order.total.toLocaleString('en-IN')} due`
                : `₹${order.total.toLocaleString('en-IN')}`}
            </span>
          </div>

          <div
            className={`rounded border p-3 flex flex-col justify-center gap-0.5 ${
              isCodPending
                ? 'bg-amber-50/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/70'
                : 'bg-light-surface-container-low border-light-outline-variant'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-body text-xs font-semibold ${
                  isCodPending ? 'text-amber-950 dark:text-amber-100' : 'text-light-on-surface'
                }`}
              >
                {isCodPending
                  ? `${totalDishCount} ${totalDishCount === 1 ? 'dish' : 'dishes'} · Payment Pending`
                  : order.paymentCollectedBy
                    ? `${totalDishCount} ${totalDishCount === 1 ? 'dish' : 'dishes'} paid · Collected by ${order.paymentCollectedBy}`
                    : `${totalDishCount} ${totalDishCount === 1 ? 'dish' : 'dishes'} paid`}
              </span>
              <span className="font-mono text-[11px] text-light-on-surface-variant truncate">
                {order.payLabel}
              </span>
            </div>
            <p className="font-body text-xs text-light-on-surface-variant truncate">
              {order.items.map((it) => `${it.qty}× ${it.name}`).join(', ')}
            </p>
          </div>
        </div>

        {/* Full Itemized Receipt when expanded on Active QR Session View */}
        {showReceipt && (
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-body text-xs font-semibold uppercase tracking-wider text-light-on-surface-variant">
                Order Receipt · #{order.id}
              </span>
              <span className="font-mono text-xs text-light-on-surface-variant">
                {order.table}
              </span>
            </div>

            <ul className="flex flex-col divide-y divide-light-outline-variant">
              {order.items.map((it, idx) => (
                <li
                  key={`${order.id}-${it.itemId}-${idx}`}
                  className="py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-baseline gap-2 min-w-0">
                    <span className="font-mono text-xs font-semibold text-light-primary tabular-nums shrink-0">
                      {it.qty}×
                    </span>
                    <span className="font-body text-sm text-light-on-surface truncate">
                      {it.name}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-light-on-surface tabular-nums shrink-0">
                    ₹{(it.price * it.qty).toLocaleString('en-IN')}
                  </span>
                </li>
              ))}
            </ul>

            {order.note && (
              <div className="rounded bg-light-surface-container-lowest border border-light-outline-variant px-2.5 py-1.5 flex items-center gap-1.5">
                <span
                  className="material-symbols-outlined text-sm text-warning shrink-0"
                  aria-hidden="true"
                >
                  edit_note
                </span>
                <span className="font-body text-xs text-light-on-surface">
                  Note: {order.note}
                </span>
              </div>
            )}

            <div className="pt-2 border-t border-light-outline-variant flex items-center justify-between text-xs">
              <span className="text-light-on-surface-variant">
                Subtotal ₹{order.subtotal.toLocaleString('en-IN')} + GST ₹
                {order.tax.toLocaleString('en-IN')}
              </span>
              <span
                className={`font-mono text-sm font-semibold tabular-nums ${
                  isCodPending ? 'text-amber-800 dark:text-amber-300' : 'text-light-on-surface'
                }`}
              >
                {isCodPending
                  ? `Cash Due (COD) ₹${order.total.toLocaleString('en-IN')}`
                  : `Paid ₹${order.total.toLocaleString('en-IN')}`}
              </span>
            </div>
          </div>
        )}

        {/* QR Table Live Footer */}
        {order.status !== 'delivered' ? (
          <div className="pt-2.5 border-t border-light-outline-variant flex items-start gap-2">
            <span
              className="material-symbols-outlined text-base text-light-primary shrink-0 mt-0.5"
              aria-hidden="true"
            >
              qr_code_2
            </span>
            <p className="font-body text-xs text-light-on-surface-variant text-pretty">
              Anyone scanning <strong className="text-light-on-surface">{order.table}</strong>&apos;s
              QR code sees this live status. Forgot a drink or starter? Add extra items anytime —
              they fire to the kitchen right away.
            </p>
          </div>
        ) : (
          <div className="pt-2.5 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
            <div
              className={`flex items-center gap-1.5 ${
                isCodPending ? 'text-amber-800 dark:text-amber-300' : 'text-success'
              }`}
            >
              <span className="material-symbols-outlined text-base shrink-0" aria-hidden="true">
                {isCodPending ? 'payments' : 'verified'}
              </span>
              <span className="font-body text-xs font-semibold">
                {isCodPending
                  ? `Served by ${order.waiter} · ₹${order.total.toLocaleString('en-IN')} COD cash due at table`
                  : `Served by ${order.waiter} · Enjoy your meal! Add more items anytime while dining.`}
              </span>
            </div>
            {onStartNewOrder && (
              <button
                type="button"
                onClick={onStartNewOrder}
                className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-xs font-semibold transition-colors cursor-pointer shrink-0"
              >
                Add More Items
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
