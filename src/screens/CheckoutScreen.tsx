import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { tableLabelToNumber, useKatsuStore } from '../store/useKatsuStore';
import { KitchenOrder, PaymentMethod, UpiApp } from '../types/katsu';
import { DishImage } from '../components/DishImage';
import { QtyStepper } from '../components/QtyStepper';
import { VegBadge } from '../components/VegBadge';
import { LiveOrderTracker } from '../components/LiveOrderTracker';
import { TableNotFoundView } from '../components/TableNotFoundView';

const UPI_APPS: { id: UpiApp; subtitle: string; badge: string }[] = [
  { id: 'GPay', subtitle: 'Google Pay', badge: 'GP' },
  { id: 'PhonePe', subtitle: 'PhonePe UPI', badge: 'Pe' },
  { id: 'Paytm', subtitle: 'Paytm UPI', badge: 'PT' },
];

const VPA_HANDLES = ['@okaxis', '@okhdfcbank', '@ybl', '@ibl'];

function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)} / ${digits.slice(2)}`;
}

function detectCardNetwork(digits: string): 'Visa' | 'Mastercard' | 'RuPay' | null {
  if (!digits) return null;
  if (digits.startsWith('4')) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^(60|65|81|82|508)/.test(digits)) return 'RuPay';
  return null;
}

const UpiQrVisual: React.FC<{ amount: number; table: string }> = ({ amount, table }) => {
  const cells = [
    1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1,
    1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1,
    1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1,
    1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1,
    1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1,
    1, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1,
    1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1,
    0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0,
    1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1,
    0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1,
    1, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 1,
    1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 0,
    1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1,
    1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 1,
    1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0,
    1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1,
    1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1,
  ];

  return (
    <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3.5 flex items-center gap-3.5">
      <div className="p-2 rounded bg-white border border-light-outline-variant shrink-0">
        <svg
          width="96"
          height="96"
          viewBox="0 0 20 20"
          shapeRendering="crispEdges"
          role="img"
          aria-label={`UPI QR code to pay ₹${amount} for ${table}`}
        >
          <rect width="20" height="20" fill="#FFFFFF" />
          {cells.map((filled, idx) =>
            filled ? (
              <rect
                key={idx}
                x={idx % 20}
                y={Math.floor(idx / 20)}
                width="1"
                height="1"
                fill="#241916"
              />
            ) : null
          )}
        </svg>
      </div>
      <div className="flex flex-col gap-1 min-w-0">
        <span className="font-body text-xs font-semibold text-light-on-surface">
          Scan with any UPI app
        </span>
        <span className="font-mono text-xs text-light-on-surface-variant truncate">
          katsu.kitchen@okhdfcbank
        </span>
        <span className="font-mono text-sm font-semibold text-light-primary tabular-nums">
          Payable: ₹{amount.toLocaleString('en-IN')}
        </span>
        <span className="font-body text-[11px] text-light-on-surface-variant">
          Auto-confirms for {table} once paid
        </span>
      </div>
    </div>
  );
};

export const CheckoutScreen: React.FC = () => {
  const {
    state,
    hasTableAssigned,
    tablesLoaded,
    isTableNotFound,
    isActiveTableUnavailable,
    requestedTableLabel,
    submittingOrder,
    orderError,
    adjustCartItem,
    setKitchenNote,
    placeOrder,
    cartCount,
    cartSubtotal,
    cartCgst,
    cartSgst,
    cartTotal,
    activeTableOrder,
    activeTableOrders,
    hasActiveTableSession,
    isTableOrderPending,
  } = useKatsuStore();

  const navigate = useNavigate();
  const tableParam = state.activeTable ? tableLabelToNumber(state.activeTable) : '01';

  const [method, setMethod] = useState<PaymentMethod>('upi-apps');
  const [upiApp, setUpiApp] = useState<UpiApp>('GPay');
  const [showQr, setShowQr] = useState(true);

  const [upiId, setUpiId] = useState('');
  const [vpaVerified, setVpaVerified] = useState(false);

  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [processingStage, setProcessingStage] = useState<string | null>(null);
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(null);
  const [fallbackOrder, setFallbackOrder] = useState<KitchenOrder | null>(null);

  const activeItems = useMemo(() => {
    return Object.entries(state.cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const item = state.menuItems.find((m) => m.id === id);
        return item ? { item, qty } : null;
      })
      .filter(
        (entry): entry is { item: (typeof state.menuItems)[number]; qty: number } =>
          Boolean(entry)
      );
  }, [state.cart, state.menuItems]);

  // Show live tracker after payment/COD completes OR when cart is empty during an active table session.
  // If cart has items (including Express Add-Ons while an earlier order is cooking), show checkout so the guest can pay!
  const liveOrderToShow = useMemo(() => {
    if (confirmedOrderId) {
      const liveMatch = activeTableOrders.find((o) => o.id === confirmedOrderId);
      if (liveMatch) return liveMatch;
      if (activeTableOrder && activeTableOrder.id === confirmedOrderId) {
        return activeTableOrder;
      }
      return fallbackOrder;
    }
    if (activeItems.length === 0 && (isTableOrderPending || hasActiveTableSession) && activeTableOrder) {
      return activeTableOrder;
    }
    return null;
  }, [
    activeItems.length,
    activeTableOrder,
    activeTableOrders,
    confirmedOrderId,
    fallbackOrder,
    hasActiveTableSession,
    isTableOrderPending,
  ]);

  // Include ALL orders passed to the kitchen for this table's current seating (main order + all add-ons)
  const liveOrdersToShow = useMemo(() => {
    if (!liveOrderToShow) return [];
    const byId = new Map<string, KitchenOrder>();
    activeTableOrders.forEach((o) => byId.set(o.id, o));
    if (!byId.has(liveOrderToShow.id)) {
      byId.set(liveOrderToShow.id, liveOrderToShow);
    }
    return Array.from(byId.values()).sort((a, b) => {
      if (confirmedOrderId) {
        if (a.id === confirmedOrderId && b.id !== confirmedOrderId) return -1;
        if (b.id === confirmedOrderId && a.id !== confirmedOrderId) return 1;
      }
      const aDelivered = a.status === 'delivered' ? 1 : 0;
      const bDelivered = b.status === 'delivered' ? 1 : 0;
      if (aDelivered !== bDelivered) return aDelivered - bDelivered;
      return b.createdAt - a.createdAt;
    });
  }, [activeTableOrders, confirmedOrderId, liveOrderToShow]);

  const combinedLiveTotal = useMemo(
    () => liveOrdersToShow.reduce((sum, o) => sum + o.total, 0),
    [liveOrdersToShow]
  );

  const combinedPendingCodTotal = useMemo(
    () =>
      liveOrdersToShow.reduce(
        (sum, o) => (o.paymentStatus === 'pending' ? sum + o.total : sum),
        0
      ),
    [liveOrdersToShow]
  );

  const cardDigits = cardNumber.replace(/\D/g, '');
  const cardNetwork = detectCardNetwork(cardDigits);

  const isVpaFormatValid = (value: string) =>
    /^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(value.trim());

  const handleVerifyVpa = () => {
    if (!isVpaFormatValid(upiId)) {
      setVpaVerified(false);
      setPaymentError('Enter a valid UPI ID such as name@okaxis or name@ybl.');
      return;
    }
    setPaymentError(null);
    setVpaVerified(true);
  };

  const handleFillDemoCard = () => {
    setCardNumber('4532 1890 4421 8910');
    setCardHolder('Aarav Mehta');
    setCardExpiry('08 / 29');
    setCardCvv('742');
    setPaymentError(null);
  };

  const methodSummaryLabel =
    method === 'cod'
      ? 'Cash on Delivery'
      : method === 'upi-apps'
        ? `${upiApp} UPI`
        : method === 'upi-id'
          ? 'UPI ID'
          : cardNetwork
            ? `${cardNetwork} Card`
            : 'Card';

  const handlePay = async () => {
    if (!hasTableAssigned || !state.activeTable || isActiveTableUnavailable) return;
    if (cartTotal <= 0 || submittingOrder || processingStage) return;
    setPaymentError(null);

    if (method === 'cod') {
      const payLabel = 'Cash on Delivery (Pending)';
      setProcessingStage('Confirming Cash on Delivery...');
      await new Promise((resolve) => setTimeout(resolve, 450));
      setProcessingStage(`Sending COD order for ${state.activeTable} to kitchen...`);

      const created = await placeOrder(payLabel, 'pending');
      setProcessingStage(null);

      if (created) {
        setFallbackOrder(created);
        setConfirmedOrderId(created.id);
      }
      return;
    }

    if (method === 'upi-id') {
      if (!isVpaFormatValid(upiId)) {
        setPaymentError('Please enter a valid UPI ID (e.g., yourname@okaxis) before paying.');
        return;
      }
    }

    if (method === 'card') {
      if (cardDigits.length < 16) {
        setPaymentError('Enter a complete 16-digit card number (or tap Fill Test Card).');
        return;
      }
      if (!cardHolder.trim()) {
        setPaymentError('Enter the cardholder name.');
        return;
      }
      const expiryDigits = cardExpiry.replace(/\D/g, '');
      const expMonth = parseInt(expiryDigits.slice(0, 2), 10);
      if (expiryDigits.length !== 4 || expMonth < 1 || expMonth > 12) {
        setPaymentError('Enter a valid card expiry in MM / YY format.');
        return;
      }
      if (cardCvv.replace(/\D/g, '').length < 3) {
        setPaymentError('Enter a valid 3 or 4 digit CVV.');
        return;
      }
    }

    const txRef = `pay_${String(Math.floor(100000 + Math.random() * 899999))}`;
    const payLabel =
      method === 'upi-apps'
        ? `${upiApp} UPI · ${txRef}`
        : method === 'upi-id'
          ? `UPI · ${txRef}`
          : `${cardNetwork ?? 'Card'} •${cardDigits.slice(-4)} · ${txRef}`;

    setProcessingStage(`Authorizing ${methodSummaryLabel}...`);
    await new Promise((resolve) => setTimeout(resolve, 650));
    setProcessingStage(`Sending order for ${state.activeTable} to kitchen...`);

    const created = await placeOrder(payLabel, 'paid');
    setProcessingStage(null);

    if (created) {
      setFallbackOrder(created);
      setConfirmedOrderId(created.id);
    }
  };

  const displayError = paymentError || orderError;

  if (hasTableAssigned && !tablesLoaded) {
    return (
      <div className="min-h-[calc(100vh-3rem)] w-full max-w-5xl mx-auto bg-light-surface flex items-center justify-center px-4 py-12">
        <div className="flex items-center gap-2.5 text-light-on-surface-variant font-body text-sm">
          <span className="w-4 h-4 rounded-full border-2 border-light-primary border-t-transparent animate-spin" />
          <span>Checking table status...</span>
        </div>
      </div>
    );
  }

  if (isTableNotFound) {
    return <TableNotFoundView tableLabel={requestedTableLabel} />;
  }

  if (!hasTableAssigned || !state.activeTable || isActiveTableUnavailable) {
    return (
      <div className="min-h-[calc(100vh-3rem)] w-full max-w-5xl mx-auto bg-light-surface flex flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 text-center flex flex-col items-center gap-3 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-light-surface-container flex items-center justify-center text-light-primary">
            <span className="material-symbols-outlined text-2xl" aria-hidden="true">
              {isActiveTableUnavailable ? 'block' : 'table_restaurant'}
            </span>
          </div>
          <h1 className="font-headline text-2xl font-bold text-light-on-surface">
            {isActiveTableUnavailable
              ? `${state.activeTable ?? 'This table'} is Out of Order`
              : 'Select a Table to Order'}
          </h1>
          <p className="font-body text-sm text-light-on-surface-variant text-pretty">
            {isActiveTableUnavailable
              ? 'Ordering is temporarily paused for this table. Please scan another active table QR code or select an open table from the reception menu.'
              : 'You are currently browsing the reception view-only menu. Scan your table QR code or pick your table from the menu to place an order.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-sm font-semibold transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              restaurant_menu
            </span>
            <span>Back to Reception Menu</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3rem)] w-full max-w-5xl mx-auto bg-light-surface flex flex-col relative">
      {/* Contextual Task Header */}
      <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-4 md:px-6 py-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              setConfirmedOrderId(null);
              setFallbackOrder(null);
              navigate(`/?table=${tableParam}`);
            }}
            aria-label="Back to menu"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container text-light-on-surface hover:bg-light-surface-container-high transition-colors duration-100 shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <div className="min-w-0">
            <h1 className="font-headline text-2xl font-bold text-light-on-surface leading-none tracking-tight">
              {liveOrderToShow ? 'Live Order Status' : 'Payment & Checkout'}
            </h1>
            <p className="font-body text-xs text-light-on-surface-variant">
              {liveOrderToShow
                ? `Synced directly to ${liveOrderToShow.table}'s QR code`
                : 'Review dishes & pay directly from your table'}
            </p>
          </div>
        </div>
      </header>

      {/* Processing Overlay */}
      {processingStage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 bg-light-on-surface/55 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 shadow-xl flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-full bg-light-surface-container border-2 border-light-primary border-t-transparent animate-spin" />
            <h2 className="font-headline text-lg font-bold text-light-on-surface">
              {method === 'cod' ? 'Placing COD Order' : 'Processing Payment'}
            </h2>
            <p className="font-body text-sm text-light-on-surface-variant">{processingStage}</p>
            <span className="font-mono text-sm font-semibold text-light-primary tabular-nums">
              ₹{cartTotal.toLocaleString('en-IN')} · {methodSummaryLabel}
            </span>
          </div>
        </div>
      )}

      {!liveOrderToShow ? (
        <>
          <main className="flex-1 px-4 md:px-6 pt-4 pb-32 flex flex-col gap-6">
            {hasActiveTableSession && activeTableOrder && (
              <div className="rounded-lg bg-amber-50/80 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-700/70 px-4 py-3 flex items-start gap-3">
                <span
                  className="material-symbols-outlined text-lg text-amber-800 dark:text-amber-300 shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  bolt
                </span>
                <div className="min-w-0">
                  <p className="font-body text-sm font-semibold text-amber-950 dark:text-amber-100">
                    Express Add-On for {state.activeTable}
                  </p>
                  <p className="font-body text-xs text-amber-900 dark:text-amber-200/90 mt-0.5 text-pretty">
                    Linked to your current seating (#{activeTableOrder.id}). Once confirmed, these
                    items go straight to the kitchen as a priority add-on so fast items arrive right
                    away.
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Itemized Order List + Cooking Instructions */}
              <section
                aria-labelledby="items-heading"
                className="lg:col-span-6 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2
                      id="items-heading"
                      className="font-headline text-xl font-semibold text-light-on-surface"
                    >
                      Your Order
                    </h2>
                    <span className="font-body text-xs text-light-on-surface-variant tabular-nums">
                      {cartCount} {cartCount === 1 ? 'item' : 'items'} for {state.activeTable}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/?table=${tableParam}`)}
                    className="inline-flex items-center gap-1 font-body text-xs font-semibold text-light-primary hover:underline cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      add
                    </span>
                    Add more dishes
                  </button>
                </div>

                {activeItems.length === 0 ? (
                  <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-6 text-center flex flex-col items-center gap-3">
                    <span
                      className="material-symbols-outlined text-3xl text-light-on-surface-variant"
                      aria-hidden="true"
                    >
                      shopping_bag
                    </span>
                    <p className="font-body text-sm text-light-on-surface-variant">
                      Your {state.activeTable} order is empty. Pick dishes from the menu to pay.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate(`/?table=${tableParam}`)}
                      className="px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Browse Menu
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {activeItems.map(({ item, qty }) => (
                      <article
                        key={item.id}
                        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-2.5 flex items-center gap-3"
                      >
                        <div className="w-16 h-16 rounded overflow-hidden shrink-0 bg-light-surface-container">
                          <DishImage src={item.image} alt={item.name} />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <div className="flex items-center gap-1.5">
                            <VegBadge veg={item.veg} />
                            <h3 className="font-body text-base font-semibold text-light-on-surface truncate">
                              {item.name}
                            </h3>
                          </div>
                          <p className="font-body text-xs text-light-on-surface-variant truncate">
                            {item.meta}
                          </p>
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
                              ₹{(item.price * qty).toLocaleString('en-IN')}
                            </span>
                            <QtyStepper
                              itemId={item.id}
                              itemName={item.name}
                              qty={qty}
                              inStock={item.inStock}
                              onAdjust={adjustCartItem}
                            />
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                {/* Kitchen Note */}
                <div className="flex flex-col gap-1 pt-2">
                  <label
                    htmlFor="checkout-kitchen-note"
                    className="font-body text-sm font-semibold text-light-on-surface"
                  >
                    Cooking instructions (optional)
                  </label>
                  <input
                    id="checkout-kitchen-note"
                    type="text"
                    maxLength={200}
                    value={state.kitchenNote}
                    onChange={(e) => setKitchenNote(e.target.value)}
                    placeholder="e.g., Less spicy curry, extra tonkatsu sauce on side"
                    className="w-full px-3 py-2.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary focus:border-light-primary"
                  />
                </div>

                {/* Bill Summary */}
                <section aria-labelledby="bill-heading" className="flex flex-col gap-2 pt-2">
                  <h2
                    id="bill-heading"
                    className="font-headline text-xl font-semibold text-light-on-surface"
                  >
                    Bill Summary
                  </h2>

                  <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-body text-sm text-light-on-surface-variant">
                        Item subtotal
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
                        ₹{cartSubtotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-body text-sm text-light-on-surface-variant">
                        CGST (2.5%)
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
                        ₹{cartCgst.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-body text-sm text-light-on-surface-variant">
                        SGST (2.5%)
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
                        ₹{cartSgst.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-body text-sm text-light-on-surface-variant">
                        Table service fee
                      </span>
                      <span className="font-mono text-[13px] font-semibold text-success">
                        FREE
                      </span>
                    </div>
                    <div className="border-t border-light-outline-variant my-1" />
                    <div className="flex items-center justify-between">
                      <span className="font-body text-base font-semibold text-light-on-surface">
                        Total payable
                      </span>
                      <span className="font-mono text-xl font-semibold text-light-on-surface tabular-nums">
                        ₹{cartTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </section>
              </section>

              {/* Right Column: Complete UPI & Card Payment Gateway */}
              <section
                aria-labelledby="payment-heading"
                className="lg:col-span-6 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2
                      id="payment-heading"
                      className="font-headline text-xl font-semibold text-light-on-surface"
                    >
                      Payment Method
                    </h2>
                    <span className="font-body text-xs text-light-on-surface-variant">
                      Pay online now or choose Cash on Delivery at your table
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-body text-xs font-medium text-light-on-surface-variant shrink-0">
                    <span
                      className={`material-symbols-outlined text-sm ${
                        method === 'cod' ? 'text-amber-700 dark:text-amber-300' : 'text-success'
                      }`}
                      aria-hidden="true"
                    >
                      {method === 'cod' ? 'payments' : 'verified_user'}
                    </span>
                    {method === 'cod' ? 'Pay at Table' : 'Razorpay Secure'}
                  </span>
                </div>

                {displayError && (
                  <div
                    role="alert"
                    className="rounded-md bg-light-surface-container border border-light-primary px-3.5 py-2.5 flex items-center gap-2 text-light-primary"
                  >
                    <span className="material-symbols-outlined text-base shrink-0" aria-hidden="true">
                      error
                    </span>
                    <span className="font-body text-xs font-medium">{displayError}</span>
                  </div>
                )}

                <div className="flex flex-col gap-3">
                  {/* Option 1: UPI Apps & QR */}
                  <div
                    className={`rounded-md bg-light-surface-container-lowest p-4 flex flex-col gap-3 transition-colors ${
                      method === 'upi-apps'
                        ? 'border-2 border-light-primary'
                        : 'border border-light-outline-variant'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('upi-apps');
                        setPaymentError(null);
                      }}
                      className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`material-symbols-outlined text-lg ${
                            method === 'upi-apps'
                              ? 'text-light-primary'
                              : 'text-light-on-surface-variant'
                          }`}
                          aria-hidden="true"
                        >
                          qr_code_scanner
                        </span>
                        <div>
                          <div className="font-body text-base font-semibold text-light-on-surface">
                            UPI Apps &amp; QR Code
                          </div>
                          <div className="font-body text-xs text-light-on-surface-variant">
                            Google Pay, PhonePe, Paytm or scan QR
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          method === 'upi-apps'
                            ? 'border-light-primary'
                            : 'border-light-outline-variant'
                        }`}
                        aria-hidden="true"
                      >
                        {method === 'upi-apps' && (
                          <span className="w-2.5 h-2.5 rounded-full bg-light-primary" />
                        )}
                      </span>
                    </button>

                    {method === 'upi-apps' && (
                      <div className="flex flex-col gap-3 pt-1">
                        <div className="grid grid-cols-3 gap-2">
                          {UPI_APPS.map((app) => {
                            const active = upiApp === app.id;
                            return (
                              <button
                                key={app.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setUpiApp(app.id)}
                                className={`rounded-md p-2.5 flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                                  active
                                    ? 'border-2 border-light-primary bg-light-surface-container-low'
                                    : 'border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
                                }`}
                              >
                                <span
                                  className={`w-8 h-8 rounded-full flex items-center justify-center font-mono text-xs font-bold ${
                                    active
                                      ? 'bg-light-primary text-light-on-primary'
                                      : 'bg-light-surface-container text-light-on-surface'
                                  }`}
                                >
                                  {app.badge}
                                </span>
                                <span className="font-body text-sm font-semibold text-light-on-surface">
                                  {app.id}
                                </span>
                                <span className="font-body text-[11px] text-light-on-surface-variant">
                                  {app.subtitle}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="font-body text-xs text-light-on-surface-variant">
                            Prefer scanning from another phone?
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowQr((s) => !s)}
                            className="font-body text-xs font-semibold text-light-primary hover:underline cursor-pointer"
                          >
                            {showQr ? 'Hide QR' : 'Show UPI QR'}
                          </button>
                        </div>

                        {showQr && cartTotal > 0 && (
                          <UpiQrVisual amount={cartTotal} table={state.activeTable} />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Option 2: UPI ID (VPA) */}
                  <div
                    className={`rounded-md bg-light-surface-container-lowest p-4 flex flex-col gap-3 transition-colors ${
                      method === 'upi-id'
                        ? 'border-2 border-light-primary'
                        : 'border border-light-outline-variant'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('upi-id');
                        setPaymentError(null);
                      }}
                      className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`material-symbols-outlined text-lg ${
                            method === 'upi-id'
                              ? 'text-light-primary'
                              : 'text-light-on-surface-variant'
                          }`}
                          aria-hidden="true"
                        >
                          alternate_email
                        </span>
                        <div>
                          <div className="font-body text-base font-semibold text-light-on-surface">
                            Pay via UPI ID (VPA)
                          </div>
                          <div className="font-body text-xs text-light-on-surface-variant">
                            Receive an instant collect request on your UPI app
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          method === 'upi-id'
                            ? 'border-light-primary'
                            : 'border-light-outline-variant'
                        }`}
                        aria-hidden="true"
                      >
                        {method === 'upi-id' && (
                          <span className="w-2.5 h-2.5 rounded-full bg-light-primary" />
                        )}
                      </span>
                    </button>

                    {method === 'upi-id' && (
                      <div className="flex flex-col gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <label htmlFor="upi-id-input" className="sr-only">
                            Enter UPI ID
                          </label>
                          <input
                            id="upi-id-input"
                            type="text"
                            value={upiId}
                            onChange={(e) => {
                              setUpiId(e.target.value);
                              setVpaVerified(false);
                              setPaymentError(null);
                            }}
                            placeholder="yourname@okaxis"
                            className="flex-1 px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[13px] font-semibold text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
                          />
                          <button
                            type="button"
                            onClick={handleVerifyVpa}
                            className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container text-light-on-surface hover:bg-light-surface-container-high font-body text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                          >
                            Verify
                          </button>
                        </div>

                        {vpaVerified ? (
                          <div className="flex items-center gap-1.5 text-success">
                            <span className="material-symbols-outlined text-sm" aria-hidden="true">
                              check_circle
                            </span>
                            <span className="font-body text-xs font-semibold">
                              Verified VPA: {upiId.trim()}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {VPA_HANDLES.map((handle) => (
                              <button
                                key={handle}
                                type="button"
                                onClick={() => {
                                  const base = (upiId.split('@')[0] || 'guest').replace(/\s+/g, '');
                                  setUpiId(`${base}${handle}`);
                                  setVpaVerified(true);
                                  setPaymentError(null);
                                }}
                                className="px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[11px] text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container cursor-pointer"
                              >
                                {handle}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Option 3: Credit / Debit Card */}
                  <div
                    className={`rounded-md bg-light-surface-container-lowest p-4 flex flex-col gap-3 transition-colors ${
                      method === 'card'
                        ? 'border-2 border-light-primary'
                        : 'border border-light-outline-variant'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('card');
                        setPaymentError(null);
                      }}
                      className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`material-symbols-outlined text-lg ${
                            method === 'card'
                              ? 'text-light-primary'
                              : 'text-light-on-surface-variant'
                          }`}
                          aria-hidden="true"
                        >
                          credit_card
                        </span>
                        <div>
                          <div className="font-body text-base font-semibold text-light-on-surface">
                            Credit or Debit Card
                          </div>
                          <div className="font-body text-xs text-light-on-surface-variant">
                            Visa, Mastercard, RuPay
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          method === 'card'
                            ? 'border-light-primary'
                            : 'border-light-outline-variant'
                        }`}
                        aria-hidden="true"
                      >
                        {method === 'card' && (
                          <span className="w-2.5 h-2.5 rounded-full bg-light-primary" />
                        )}
                      </span>
                    </button>

                    {method === 'card' && (
                      <div className="flex flex-col gap-2.5 pt-1">
                        <div className="flex items-center justify-between">
                          <span className="font-body text-xs text-light-on-surface-variant">
                            Enter card details
                          </span>
                          <button
                            type="button"
                            onClick={handleFillDemoCard}
                            className="font-body text-xs font-semibold text-light-primary hover:underline cursor-pointer"
                          >
                            Fill Test Card
                          </button>
                        </div>

                        <div className="relative">
                          <label htmlFor="card-number" className="sr-only">
                            Card number
                          </label>
                          <input
                            id="card-number"
                            type="text"
                            inputMode="numeric"
                            value={cardNumber}
                            onChange={(e) => {
                              setCardNumber(formatCardNumber(e.target.value));
                              setPaymentError(null);
                            }}
                            placeholder="4532 1890 4421 8910"
                            className="w-full pl-3 pr-20 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[13px] font-semibold text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
                          />
                          {cardNetwork && (
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded bg-light-surface-container font-mono text-[11px] font-bold text-light-on-surface">
                              {cardNetwork}
                            </span>
                          )}
                        </div>

                        <div>
                          <label htmlFor="card-holder" className="sr-only">
                            Cardholder name
                          </label>
                          <input
                            id="card-holder"
                            type="text"
                            value={cardHolder}
                            onChange={(e) => {
                              setCardHolder(e.target.value);
                              setPaymentError(null);
                            }}
                            placeholder="Name on card"
                            className="w-full px-3 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label htmlFor="card-expiry" className="sr-only">
                              Expiry MM/YY
                            </label>
                            <input
                              id="card-expiry"
                              type="text"
                              inputMode="numeric"
                              value={cardExpiry}
                              onChange={(e) => {
                                setCardExpiry(formatExpiry(e.target.value));
                                setPaymentError(null);
                              }}
                              placeholder="MM / YY"
                              className="w-full px-3 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[13px] font-semibold text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
                            />
                          </div>
                          <div>
                            <label htmlFor="card-cvv" className="sr-only">
                              CVV
                            </label>
                            <input
                              id="card-cvv"
                              type="password"
                              inputMode="numeric"
                              maxLength={4}
                              value={cardCvv}
                              onChange={(e) => {
                                setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4));
                                setPaymentError(null);
                              }}
                              placeholder="CVV"
                              className="w-full px-3 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[13px] font-semibold text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Option 4: Cash on Delivery (Pay at Table) */}
                  <div
                    className={`rounded-md bg-light-surface-container-lowest p-4 flex flex-col gap-3 transition-colors ${
                      method === 'cod'
                        ? 'border-2 border-light-primary'
                        : 'border border-light-outline-variant'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('cod');
                        setPaymentError(null);
                      }}
                      className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`material-symbols-outlined text-lg ${
                            method === 'cod'
                              ? 'text-light-primary'
                              : 'text-light-on-surface-variant'
                          }`}
                          aria-hidden="true"
                        >
                          payments
                        </span>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-body text-base font-semibold text-light-on-surface">
                              Cash on Delivery (COD)
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 font-body text-[10px] font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                              Pay at Table
                            </span>
                          </div>
                          <div className="font-body text-xs text-light-on-surface-variant">
                            Pay cash directly to your waiter when food arrives or after dining
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          method === 'cod'
                            ? 'border-light-primary'
                            : 'border-light-outline-variant'
                        }`}
                        aria-hidden="true"
                      >
                        {method === 'cod' && (
                          <span className="w-2.5 h-2.5 rounded-full bg-light-primary" />
                        )}
                      </span>
                    </button>

                    {method === 'cod' && (
                      <div className="rounded bg-amber-50/80 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-700/70 px-3 py-2.5 flex items-start gap-2">
                        <span
                          className="material-symbols-outlined text-base text-amber-800 dark:text-amber-300 shrink-0 mt-0.5"
                          aria-hidden="true"
                        >
                          info
                        </span>
                        <p className="font-body text-xs text-amber-950 dark:text-amber-100 text-pretty leading-relaxed">
                          Kitchen starts preparing right away. Your waiter and manager will receive
                          a <strong>Payment Pending</strong> alert to collect{' '}
                          <strong className="font-mono tabular-nums">
                            ₹{cartTotal.toLocaleString('en-IN')}
                          </strong>{' '}
                          in cash at <strong>{state.activeTable}</strong>.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Desktop Inline Pay / Place COD Order CTA */}
                <div className="hidden lg:block pt-2">
                  <button
                    type="button"
                    disabled={cartTotal === 0 || submittingOrder || Boolean(processingStage)}
                    onClick={() => void handlePay()}
                    className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container active:scale-[0.99] transition-colors duration-100 cursor-pointer ${
                      cartTotal === 0 || submittingOrder || Boolean(processingStage)
                        ? 'opacity-50 cursor-not-allowed'
                        : ''
                    }`}
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      {method === 'cod' ? 'payments' : 'lock'}
                    </span>
                    <span className="font-body text-sm font-semibold tabular-nums">
                      {cartTotal > 0
                        ? method === 'cod'
                          ? `Place COD Order · ₹${cartTotal.toLocaleString('en-IN')} (Pay at Table)`
                          : `Pay Now · ₹${cartTotal.toLocaleString('en-IN')} via ${methodSummaryLabel}`
                        : method === 'cod'
                          ? 'Add items to order'
                          : 'Add items to pay'}
                    </span>
                  </button>
                </div>
              </section>
            </div>
          </main>

          {/* Mobile Sticky Bottom Pay Bar */}
          <div className="lg:hidden fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-30 bg-light-surface-container-lowest border-t border-light-outline-variant px-4 py-3.5">
            <button
              type="button"
              disabled={cartTotal === 0 || submittingOrder || Boolean(processingStage)}
              onClick={() => void handlePay()}
              className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container active:scale-[0.99] transition-colors duration-100 cursor-pointer ${
                cartTotal === 0 || submittingOrder || Boolean(processingStage)
                  ? 'opacity-50 cursor-not-allowed'
                  : ''
              }`}
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                {method === 'cod' ? 'payments' : 'lock'}
              </span>
              <span className="font-body text-sm font-semibold tabular-nums">
                {cartTotal > 0
                  ? method === 'cod'
                    ? `Place COD Order · ₹${cartTotal.toLocaleString('en-IN')} (COD)`
                    : `Pay Now · ₹${cartTotal.toLocaleString('en-IN')} (${methodSummaryLabel})`
                  : method === 'cod'
                    ? 'Add items to order'
                    : 'Add items to pay'}
              </span>
            </button>
          </div>
        </>
      ) : (
        <main className="flex-1 max-w-2xl mx-auto w-full px-4 md:px-6 py-8 flex flex-col gap-6">
          {liveOrderToShow.paymentStatus === 'pending' ? (
            <div className="rounded-lg bg-amber-50/90 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-700/70 p-4 flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                  payments
                </span>
              </div>
              <div className="min-w-0">
                <h2 className="font-headline text-xl font-bold text-amber-950 dark:text-amber-100">
                  {liveOrderToShow.status === 'delivered'
                    ? 'Delivered · Payment Pending (COD)'
                    : 'Order Placed · Payment Pending (COD)'}
                </h2>
                <p className="font-body text-xs text-amber-900 dark:text-amber-200/90">
                  <span className="font-mono font-semibold tabular-nums">
                    ₹{liveOrderToShow.total.toLocaleString('en-IN')}
                  </span>{' '}
                  due in cash at <strong>{liveOrderToShow.table}</strong>. Your waiter &amp; manager
                  have been notified that payment is yet to be collected.
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-4 flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-success text-on-success flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl" aria-hidden="true">
                  check_circle
                </span>
              </div>
              <div className="min-w-0">
                <h2 className="font-headline text-xl font-bold text-light-on-surface">
                  {liveOrderToShow.status === 'delivered'
                    ? 'Order Delivered'
                    : 'Payment Confirmed'}
                </h2>
                <p className="font-body text-xs text-light-on-surface-variant">
                  Paid ₹{liveOrderToShow.total.toLocaleString('en-IN')} via{' '}
                  <span className="font-mono font-semibold text-light-on-surface">
                    {liveOrderToShow.payLabel}
                  </span>
                  {liveOrderToShow.paymentCollectedBy
                    ? ` (collected by ${liveOrderToShow.paymentCollectedBy})`
                    : ''}
                  . All orders for {liveOrderToShow.table} are linked to this QR code and update
                  live below.
                </p>
              </div>
            </div>
          )}

          {liveOrdersToShow.length > 1 && (
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-body text-xs font-semibold text-light-on-surface">
                All Kitchen Orders for {liveOrderToShow.table} ({liveOrdersToShow.length} tickets)
              </span>
              <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                <span className="font-semibold text-light-on-surface">
                  Total ₹{combinedLiveTotal.toLocaleString('en-IN')}
                </span>
                {combinedPendingCodTotal > 0 && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 font-bold">
                    ₹{combinedPendingCodTotal.toLocaleString('en-IN')} COD due
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-4">
            {liveOrdersToShow.map((ord) => (
              <LiveOrderTracker
                key={ord.id}
                order={ord}
                showReceipt
                onStartNewOrder={
                  ord.status === 'delivered'
                    ? () => {
                        setConfirmedOrderId(null);
                        setFallbackOrder(null);
                        navigate(`/?table=${tableParam}`);
                      }
                    : undefined
                }
              />
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => {
                setConfirmedOrderId(null);
                setFallbackOrder(null);
                navigate(`/?table=${tableParam}`);
              }}
              className="flex-1 py-3 px-4 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-100 font-body text-sm font-semibold cursor-pointer"
            >
              {liveOrdersToShow.every((o) => o.status === 'delivered')
                ? 'Order More Items'
                : 'Back to Table View & Add-Ons'}
            </button>
          </div>
        </main>
      )}
    </div>
  );
};
