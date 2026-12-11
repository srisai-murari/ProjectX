import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getTableOccupancy,
  tableLabelToNumber,
  useKatsuStore,
} from '../store/useKatsuStore';
import { DishCategory } from '../types/katsu';
import { DishImage } from '../components/DishImage';
import { KatsuLogo } from '../components/KatsuLogo';
import { QtyStepper } from '../components/QtyStepper';
import { VegBadge } from '../components/VegBadge';
import { LiveOrderTracker } from '../components/LiveOrderTracker';
import { TableNotFoundView } from '../components/TableNotFoundView';

export const TableMenuScreen: React.FC = () => {
  const {
    state,
    hasTableAssigned,
    tables,
    tablesLoaded,
    categories,
    isTableNotFound,
    isActiveTableOutOfOrder,
    isActiveTableUnavailable,
    requestedTableLabel,
    tableSessionLoading,
    adjustCartItem,
    cartCount,
    cartTotal,
    activeTableOrder,
    activeTableOrders,
    hasActiveTableSession,
    canAddToActiveOrder,
    isTableOrderPending,
    tableSessionsById,
  } = useKatsuStore();

  const navigate = useNavigate();
  const isViewOnly = !hasTableAssigned || isActiveTableUnavailable;
  const tableParam = state.activeTable ? tableLabelToNumber(state.activeTable) : null;

  const [category, setCategory] = useState<'all' | DishCategory>('all');
  const [vegOnly, setVegOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [addOnFilter, setAddOnFilter] = useState<'fast' | 'all' | DishCategory>('all');
  const [dismissedDeliveredId, setDismissedDeliveredId] = useState<string | null>(null);

  const categoryTabs = useMemo(
    () => [{ id: 'all', label: 'All' }, ...categories],
    [categories]
  );

  const effectiveCategory =
    category === 'all' || categories.some((c) => c.id === category) ? category : 'all';

  const featuredDish = useMemo(
    () => state.menuItems.find((d) => d.featured) ?? state.menuItems[0],
    [state.menuItems]
  );

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.menuItems.filter((item) => {
      const matchCat = effectiveCategory === 'all' || item.category === effectiveCategory;
      const matchVeg = !vegOnly || item.veg;
      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return matchCat && matchVeg && matchSearch;
    });
  }, [state.menuItems, effectiveCategory, vegOnly, search]);

  const addOnMenuItems = useMemo(() => {
    const sorted = [...state.menuItems].sort((a, b) => a.prepMin - b.prepMin);
    if (addOnFilter === 'fast') {
      return sorted.filter((item) => item.prepMin <= 8);
    }
    if (addOnFilter === 'all') {
      return sorted;
    }
    return sorted.filter((item) => item.category === addOnFilter);
  }, [addOnFilter, state.menuItems]);

  const showDeliveredBanner =
    !isViewOnly &&
    activeTableOrder &&
    activeTableOrder.status === 'delivered' &&
    dismissedDeliveredId !== activeTableOrder.id;

  // Wait briefly for Firestore table list when a table QR is present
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

  // Nonexistent table -> 404
  if (isTableNotFound) {
    return <TableNotFoundView tableLabel={requestedTableLabel} />;
  }

  // Seated table with undelivered order(s) -> Live Order Tracker(s) + Paid Express Add-On Menu
  if (!isViewOnly && !tableSessionLoading && isTableOrderPending && activeTableOrder) {
    const ordersToTrack =
      activeTableOrders.length > 0 ? activeTableOrders : [activeTableOrder];
    // Show pending tickets first (newest/ready at top), followed by delivered tickets in this seating
    const sortedOrdersToTrack = [...ordersToTrack].sort((a, b) => {
      const aDelivered = a.status === 'delivered' ? 1 : 0;
      const bDelivered = b.status === 'delivered' ? 1 : 0;
      if (aDelivered !== bDelivered) return aDelivered - bDelivered;
      return b.createdAt - a.createdAt;
    });

    return (
      <div className="min-h-[calc(100vh-3rem)] w-full max-w-5xl mx-auto bg-light-surface flex flex-col relative">
        <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-4 md:px-6 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <KatsuLogo className="w-9 h-9" />
            <div>
              <h1 className="font-headline text-2xl font-bold text-light-on-surface leading-none tracking-tight">
                {state.activeTable} · Live Order
              </h1>
              <p className="font-body text-xs text-light-on-surface-variant">
                {sortedOrdersToTrack.length > 1
                  ? `${sortedOrdersToTrack.length} linked orders for ${state.activeTable} · Add quick items anytime below`
                  : `Synced to ${state.activeTable}'s QR code · Add quick items anytime below`}
              </p>
            </div>
          </div>
          {canAddToActiveOrder && (
            <a
              href="#express-addon-section"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-xs font-semibold shrink-0 transition-colors"
            >
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                add_shopping_cart
              </span>
              <span className="whitespace-nowrap">Add Items</span>
            </a>
          )}
        </header>

        <main
          className={`flex-1 max-w-4xl mx-auto w-full px-4 md:px-6 py-6 flex flex-col gap-6 ${
            cartCount > 0 ? 'pb-32' : 'pb-12'
          }`}
        >
          {sortedOrdersToTrack.length > 1 && (
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-body text-xs font-semibold text-light-on-surface">
                All Kitchen Orders for {state.activeTable} ({sortedOrdersToTrack.length} tickets)
              </span>
              <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                <span className="font-semibold text-light-on-surface">
                  Total ₹
                  {sortedOrdersToTrack
                    .reduce((sum, o) => sum + o.total, 0)
                    .toLocaleString('en-IN')}
                </span>
                {sortedOrdersToTrack.some((o) => o.paymentStatus === 'pending') && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 font-bold">
                    ₹
                    {sortedOrdersToTrack
                      .reduce(
                        (sum, o) => (o.paymentStatus === 'pending' ? sum + o.total : sum),
                        0
                      )
                      .toLocaleString('en-IN')}{' '}
                    COD due
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-4">
            {sortedOrdersToTrack.map((ord) => (
              <LiveOrderTracker key={ord.id} order={ord} showReceipt />
            ))}
          </div>

          {/* Express Add-On Menu for Seated Guests */}
          {canAddToActiveOrder && (
            <section
              id="express-addon-section"
              aria-labelledby="express-addon-heading"
              className="pt-4 border-t border-light-outline-variant flex flex-col gap-4"
            >
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-4 flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 text-amber-900 dark:text-amber-200 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    bolt
                  </span>
                </div>
                <div className="min-w-0">
                  <h2
                    id="express-addon-heading"
                    className="font-headline text-lg font-bold text-light-on-surface leading-tight"
                  >
                    Forgot Something? Add Express Items to {state.activeTable}
                  </h2>
                  <p className="font-body text-xs text-light-on-surface-variant mt-0.5 text-pretty">
                    Need a drink, water bottle, or quick starter? Add &amp; pay now — express
                    add-ons fire straight to the kitchen as a priority ticket so quick items arrive
                    without waiting for your main order.
                  </p>
                </div>
              </div>

              {/* Add-on quick filter chips */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  aria-pressed={addOnFilter === 'all'}
                  onClick={() => setAddOnFilter('all')}
                  className={`px-3.5 py-1 rounded-full font-body text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                    addOnFilter === 'all'
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  All Items
                </button>
                <button
                  type="button"
                  aria-pressed={addOnFilter === 'fast'}
                  onClick={() => setAddOnFilter('fast')}
                  className={`inline-flex items-center gap-1 px-3.5 py-1 rounded-full font-body text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                    addOnFilter === 'fast'
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <span className="material-symbols-outlined text-xs" aria-hidden="true">
                    schedule
                  </span>
                  <span>Fast (≤8 min)</span>
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={addOnFilter === cat.id}
                    onClick={() => setAddOnFilter(cat.id)}
                    className={`px-3.5 py-1 rounded-full font-body text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                      addOnFilter === cat.id
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {addOnMenuItems.map((item) => (
                  <article
                    key={item.id}
                    className={`rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3.5 flex items-stretch gap-3.5 ${
                      !item.inStock ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex-1 flex flex-col justify-between gap-2 min-w-0">
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <VegBadge veg={item.veg} />
                          <span className="font-body text-[11px] text-light-on-surface-variant">
                            ~{item.prepMin} min · {item.tag}
                          </span>
                        </div>
                        <h3
                          className={`font-body text-sm font-semibold text-light-on-surface ${
                            !item.inStock ? 'line-through' : ''
                          }`}
                        >
                          {item.name}
                        </h3>
                        <p className="font-body text-xs text-light-on-surface-variant line-clamp-2 text-pretty">
                          {item.description}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
                          ₹{item.price}
                        </span>
                        <QtyStepper
                          itemId={item.id}
                          itemName={item.name}
                          qty={state.cart[item.id] || 0}
                          inStock={item.inStock}
                          onAdjust={adjustCartItem}
                        />
                      </div>
                    </div>
                    <div className="w-20 h-20 rounded bg-light-surface-container overflow-hidden shrink-0 self-center">
                      <DishImage src={item.image} alt={item.name} />
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </main>

        {/* Sticky Bottom Add-On Pay Bar */}
        {tableParam && cartCount > 0 && (
          <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-30 px-4 pb-4 pt-2 bg-gradient-to-t from-light-surface via-light-surface to-transparent pointer-events-none">
            <div className="pointer-events-auto rounded-md bg-light-inverse-surface text-light-inverse-on-surface p-2.5 pl-4 shadow-lg flex items-center justify-between gap-2">
              <div className="flex flex-col">
                <span className="font-body text-xs text-light-inverse-on-surface opacity-90 tabular-nums">
                  Add-On · {cartCount} {cartCount === 1 ? 'item' : 'items'} · {state.activeTable}
                </span>
                <span className="font-mono text-base font-semibold text-light-inverse-on-surface tabular-nums">
                  ₹{cartTotal.toLocaleString('en-IN')}{' '}
                  <span className="font-body text-[11px] font-normal opacity-80">incl. GST</span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/checkout?table=${tableParam}`)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-100 cursor-pointer"
              >
                <span className="font-body text-sm font-semibold whitespace-nowrap">
                  Pay Add-On
                </span>
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3rem)] w-full max-w-5xl mx-auto bg-light-surface flex flex-col relative">
      {/* Sticky Header */}
      <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-4 md:px-6 pt-4 pb-2 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <KatsuLogo className="w-9 h-9" />
            <div>
              <h1 className="font-headline text-2xl font-bold text-light-on-surface leading-none tracking-tight">
                Katsu
              </h1>
              <p className="font-body text-xs text-light-on-surface-variant">
                {isViewOnly
                  ? 'Reception Menu · View dishes & pick your table below to order'
                  : 'Order & pay right from your table · No sign-in required'}
              </p>
            </div>
          </div>

          {!hasTableAssigned && (
            <a
              href="#select-table-section"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container text-light-on-surface hover:bg-light-surface-container-high border border-light-outline-variant shrink-0 transition-colors"
            >
              <span className="material-symbols-outlined text-sm text-light-primary" aria-hidden="true">
                table_restaurant
              </span>
              <span className="font-body text-xs font-semibold whitespace-nowrap">
                Select Table
              </span>
            </a>
          )}
        </div>

        {/* Search & Veg Toggle Row */}
        <div className="flex items-center gap-2">
          <label className="relative flex-1">
            <span className="sr-only">Search menu</span>
            <span
              className="material-symbols-outlined text-base text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search katsu, curry, gyoza..."
              className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary focus:border-light-primary"
            />
          </label>

          <button
            type="button"
            aria-pressed={vegOnly}
            onClick={() => setVegOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded border transition-colors duration-100 shrink-0 cursor-pointer ${
              vegOnly
                ? 'bg-light-surface-container border-success text-light-on-surface'
                : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <VegBadge veg size="sm" />
            <span className="font-body text-sm font-semibold whitespace-nowrap">Veg</span>
          </button>
        </div>

        {/* Category Filter Chips */}
        <nav
          aria-label="Menu categories"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          {categoryTabs.map((cat) => {
            const active = effectiveCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(cat.id)}
                className={`inline-flex items-center px-4 py-1 rounded-full transition-colors duration-100 shrink-0 cursor-pointer ${
                  active
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                <span className="font-body text-sm font-semibold whitespace-nowrap">
                  {cat.label}
                </span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Menu Feed */}
      <main className={`flex-1 px-4 md:px-6 pt-4 ${isViewOnly ? 'pb-12' : 'pb-32'} flex flex-col gap-6`}>
        {/* Out-of-order Table Notice */}
        {hasTableAssigned && isActiveTableOutOfOrder && (
          <div
            role="alert"
            className="rounded-lg bg-light-surface-container border border-light-primary px-4 py-3 flex items-start gap-2.5"
          >
            <span className="material-symbols-outlined text-lg text-light-primary shrink-0 mt-0.5" aria-hidden="true">
              report_problem
            </span>
            <div className="min-w-0">
              <p className="font-body text-sm font-semibold text-light-on-surface">
                {state.activeTable} is temporarily unavailable
              </p>
              <p className="font-body text-xs text-light-on-surface-variant">
                This table is currently marked out of order. You can browse our menu below and
                select an available table at the bottom once seated.
              </p>
            </div>
          </div>
        )}

        {/* Completed Delivery / Dining Banner */}
        {showDeliveredBanner && (() => {
          const seatingCount = Math.max(1, activeTableOrders.length);
          const seatingPendingCod = activeTableOrders.reduce(
            (sum, o) => (o.paymentStatus === 'pending' ? sum + o.total : sum),
            0
          );
          return (
            <div
              className={`rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                seatingPendingCod > 0
                  ? 'bg-amber-50/90 dark:bg-amber-950/45 border-amber-300 dark:border-amber-700/70'
                  : 'bg-light-surface-container-low border-light-outline-variant'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`material-symbols-outlined text-xl shrink-0 ${
                    seatingPendingCod > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-success'
                  }`}
                  aria-hidden="true"
                >
                  {seatingPendingCod > 0 ? 'payments' : 'verified'}
                </span>
                <div className="min-w-0">
                  <p className="font-body text-sm font-semibold text-light-on-surface">
                    {seatingCount > 1
                      ? `${seatingCount} orders delivered to ${state.activeTable}`
                      : `Order #${activeTableOrder.id} delivered to ${state.activeTable}`}
                  </p>
                  <p className="font-body text-xs text-light-on-surface-variant">
                    {seatingPendingCod > 0
                      ? `₹${seatingPendingCod.toLocaleString('en-IN')} COD payment pending — your waiter will collect cash at the table.`
                      : `Served by ${activeTableOrder.waiter}. Still dining? Add drinks, starters, or another round below anytime!`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {tableParam && (
                  <button
                    type="button"
                    onClick={() => navigate(`/checkout?table=${tableParam}`)}
                    className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-body text-xs font-semibold text-light-on-surface transition-colors cursor-pointer"
                  >
                    View {seatingCount > 1 ? `All ${seatingCount} Orders` : 'Receipt'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDismissedDeliveredId(activeTableOrder.id)}
                  aria-label="Dismiss delivered notice"
                  className="p-1 rounded-full text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            </div>
          );
        })()}

        {/* Chef's Featured Pick */}
        {featuredDish && (
          <section aria-labelledby="featured-heading" className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2
                id="featured-heading"
                className="font-headline text-xl font-semibold text-light-on-surface"
              >
                Chef&apos;s Signature
              </h2>
              <span className="font-body text-xs text-light-on-surface-variant">
                Ready in ~{featuredDish.prepMin} min
              </span>
            </div>

            <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden shadow-sm grid grid-cols-1 md:grid-cols-12">
              <div className="relative md:col-span-5 h-48 md:h-auto min-h-[12rem] bg-light-surface-container">
                <DishImage src={featuredDish.image} alt={featuredDish.name} />
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-light-inverse-surface text-light-inverse-on-surface font-body text-xs font-medium">
                  House Signature
                </span>
              </div>
              <div className="md:col-span-7 p-4 md:p-5 flex flex-col justify-between gap-3">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <VegBadge veg={featuredDish.veg} />
                      <h3 className="font-body text-base md:text-lg font-semibold text-light-on-surface">
                        {featuredDish.name}
                      </h3>
                    </div>
                    <span className="font-mono text-sm font-semibold text-light-on-surface tabular-nums shrink-0">
                      ₹{featuredDish.price}
                    </span>
                  </div>
                  <p className="font-body text-sm text-light-on-surface-variant text-pretty">
                    {featuredDish.description}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant">
                  <span className="font-body text-xs text-light-on-surface-variant">
                    {featuredDish.meta}
                  </span>
                  {isViewOnly ? (
                    <span
                      className={`font-body text-xs font-semibold ${
                        featuredDish.inStock ? 'text-success' : 'text-light-primary'
                      }`}
                    >
                      {featuredDish.inStock ? 'Available Today' : 'Sold Out'}
                    </span>
                  ) : (
                    <QtyStepper
                      itemId={featuredDish.id}
                      itemName={featuredDish.name}
                      qty={state.cart[featuredDish.id] || 0}
                      inStock={featuredDish.inStock}
                      onAdjust={adjustCartItem}
                    />
                  )}
                </div>
              </div>
            </article>
          </section>
        )}

        {/* Full Menu List */}
        <section aria-labelledby="menu-heading" className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2
              id="menu-heading"
              className="font-headline text-xl font-semibold text-light-on-surface"
            >
              Menu
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  navigate(
                    !isViewOnly && tableParam ? `/explore?table=${tableParam}` : '/explore'
                  )
                }
                className="font-body text-xs font-semibold text-light-primary hover:underline cursor-pointer"
              >
                Advanced Filters
              </button>
              <span className="font-body text-xs text-light-on-surface-variant tabular-nums">
                {filteredMenu.length} {filteredMenu.length === 1 ? 'dish' : 'dishes'}
              </span>
            </div>
          </div>

          {filteredMenu.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-6 text-center flex flex-col items-center gap-2">
              <span
                className="material-symbols-outlined text-2xl text-light-on-surface-variant"
                aria-hidden="true"
              >
                restaurant_menu
              </span>
              <p className="font-body text-base font-semibold text-light-on-surface">
                No matching dishes
              </p>
              <p className="font-body text-xs text-light-on-surface-variant">
                Try clearing your search or switching category filters.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMenu.map((item) => (
                <article
                  key={item.id}
                  className={`rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex items-stretch gap-4 ${
                    !item.inStock ? 'opacity-75' : ''
                  }`}
                >
                  <div className="flex-1 flex flex-col justify-between gap-2 min-w-0">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-1.5">
                        <VegBadge veg={item.veg} />
                        <span className="font-body text-xs text-light-on-surface-variant">
                          {item.tag}
                        </span>
                      </div>
                      <h3
                        className={`font-body text-base font-semibold text-light-on-surface ${
                          !item.inStock ? 'line-through' : ''
                        }`}
                      >
                        {item.name}
                      </h3>
                      <p className="font-body text-xs text-light-on-surface-variant line-clamp-2 text-pretty">
                        {item.description}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
                        ₹{item.price}
                      </span>
                      {isViewOnly ? (
                        <span
                          className={`font-body text-xs font-medium ${
                            item.inStock
                              ? 'text-light-on-surface-variant'
                              : 'text-light-primary font-semibold'
                          }`}
                        >
                          {item.inStock ? `~${item.prepMin} min` : 'Sold Out'}
                        </span>
                      ) : (
                        <QtyStepper
                          itemId={item.id}
                          itemName={item.name}
                          qty={state.cart[item.id] || 0}
                          inStock={item.inStock}
                          onAdjust={adjustCartItem}
                        />
                      )}
                    </div>
                  </div>
                  <div className="w-24 h-24 rounded bg-light-surface-container overflow-hidden shrink-0 self-center">
                    <DishImage src={item.image} alt={item.name} />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Reception End-of-Menu Table Selector */}
        {isViewOnly && (
          <section
            id="select-table-section"
            aria-labelledby="select-table-heading"
            className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-5 flex flex-col gap-4 mt-2"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-light-surface-container border border-light-outline-variant flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-lg text-light-primary" aria-hidden="true">
                  table_restaurant
                </span>
              </div>
              <div className="min-w-0">
                <h2
                  id="select-table-heading"
                  className="font-headline text-xl font-bold text-light-on-surface leading-tight"
                >
                  Seated at a Table? Select Your Table to Order
                </h2>
                <p className="font-body text-xs text-light-on-surface-variant mt-0.5 text-pretty">
                  You&apos;re browsing the view-only reception menu. Pick an open table below (or
                  scan the QR code at your table) to order. Tables stay marked Occupied while guests
                  are seated or dining until staff clears the table.
                </p>
              </div>
            </div>

            {tables.length === 0 ? (
              <p className="font-body text-sm text-light-on-surface-variant text-center py-4">
                No dining tables are currently open. Please check with reception.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                {tables.map((tbl) => {
                  const session = tableSessionsById[tbl.id];
                  const occupancy = getTableOccupancy(tbl, session);
                  const isOutOfOrder = occupancy === 'out_of_order';
                  const isOccupied = occupancy !== 'open' && !isOutOfOrder;
                  const disabled = occupancy !== 'open';

                  const statusLabel =
                    occupancy === 'out_of_order'
                      ? 'Out of Order'
                      : occupancy === 'ready'
                        ? 'Occupied · Ready'
                        : occupancy === 'preparing'
                          ? 'Occupied · Preparing'
                          : occupancy === 'dining'
                            ? 'Occupied · Dining'
                            : occupancy === 'seated'
                              ? 'Occupied · Seated'
                              : 'Order Here';

                  return (
                    <button
                      key={tbl.id}
                      type="button"
                      disabled={disabled}
                      title={
                        isOutOfOrder
                          ? `${tbl.label} is temporarily out of order`
                          : isOccupied
                            ? `${tbl.label} is currently occupied — already seated? Scan the QR on ${tbl.label} to track or add items`
                            : `Start ordering at ${tbl.label}`
                      }
                      onClick={() => navigate(`/?table=${tbl.number}`)}
                      className={`rounded-md p-3 border text-left flex flex-col gap-1 transition-colors ${
                        isOutOfOrder
                          ? 'bg-light-surface-container-low border-light-outline-variant opacity-55 cursor-not-allowed'
                          : isOccupied
                            ? 'bg-amber-50/70 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700/60 cursor-not-allowed'
                            : 'bg-light-surface-container-low border-light-outline-variant hover:border-light-primary hover:bg-light-surface-container cursor-pointer'
                      }`}
                    >
                      <span className="font-mono text-sm font-semibold text-light-on-surface tabular-nums">
                        {tbl.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-body text-[11px] font-medium ${
                          isOutOfOrder
                            ? 'text-light-primary'
                            : isOccupied
                              ? 'text-amber-800 dark:text-amber-300'
                              : 'text-success'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            isOutOfOrder
                              ? 'bg-light-primary'
                              : isOccupied
                                ? 'bg-amber-500'
                                : 'bg-success'
                          }`}
                        />
                        <span className="truncate">{statusLabel}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Sticky Bottom Checkout Bar (Seated Active Tables Only) */}
      {!isViewOnly && tableParam && cartCount > 0 && (
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-30 px-4 pb-4 pt-2 bg-gradient-to-t from-light-surface via-light-surface to-transparent pointer-events-none">
          <div className="pointer-events-auto rounded-md bg-light-inverse-surface text-light-inverse-on-surface p-2.5 pl-4 shadow-lg flex items-center justify-between gap-2">
            <div className="flex flex-col">
              <span className="font-body text-xs text-light-inverse-on-surface opacity-90 tabular-nums">
                {hasActiveTableSession ? 'Add-On · ' : ''}
                {cartCount} {cartCount === 1 ? 'item' : 'items'} · {state.activeTable}
              </span>
              <span className="font-mono text-base font-semibold text-light-inverse-on-surface tabular-nums">
                ₹{cartTotal.toLocaleString('en-IN')}{' '}
                <span className="font-body text-[11px] font-normal opacity-80">incl. GST</span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate(`/checkout?table=${tableParam}`)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-100 cursor-pointer"
            >
              <span className="font-body text-sm font-semibold whitespace-nowrap">
                {hasActiveTableSession ? 'Pay Add-On' : 'Proceed to Pay'}
              </span>
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
