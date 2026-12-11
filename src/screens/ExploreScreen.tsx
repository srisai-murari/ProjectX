import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { tableLabelToNumber, useKatsuStore } from '../store/useKatsuStore';
import { DishCategory } from '../types/katsu';
import { DishImage } from '../components/DishImage';
import { KatsuLogo } from '../components/KatsuLogo';
import { QtyStepper } from '../components/QtyStepper';
import { VegBadge } from '../components/VegBadge';
import { TableNotFoundView } from '../components/TableNotFoundView';

type QuickFilter = 'veg' | 'under400' | 'quick' | 'mild';

const POPULAR_TERMS = [
  { label: 'Rosu Katsu', term: 'Rosu', trending: true },
  { label: 'Curry Bowl', term: 'Curry', trending: true },
  { label: 'Tofu Katsu', term: 'Tofu', trending: false },
  { label: 'Iced Matcha', term: 'Matcha', trending: false },
];

export const ExploreScreen: React.FC = () => {
  const {
    state,
    hasTableAssigned,
    tablesLoaded,
    categories,
    isTableNotFound,
    isActiveTableUnavailable,
    requestedTableLabel,
    adjustCartItem,
    cartCount,
    cartTotal,
    activeTableOrder,
    hasActiveTableSession,
    isTableOrderPending,
  } = useKatsuStore();
  const navigate = useNavigate();
  const isViewOnly = !hasTableAssigned || isActiveTableUnavailable;
  const tableParam = state.activeTable ? tableLabelToNumber(state.activeTable) : null;

  const [search, setSearch] = useState('');
  const [collection, setCollection] = useState<DishCategory | null>(null);
  const [filters, setFilters] = useState<Set<QuickFilter>>(new Set());
  const [sort, setSort] = useState<'popular' | 'price-asc'>('popular');

  const toggleFilter = (key: QuickFilter) => {
    setFilters((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const resetAll = () => {
    setSearch('');
    setCollection(null);
    setFilters(new Set());
  };

  const collections = useMemo(() => {
    const fallbacks = [
      '/src/assets/images/rosu_katsu_1796934167103.jpg',
      '/src/assets/images/katsu_curry_1796934167047.jpg',
      '/src/assets/images/pork_gyoza_1796934169021.jpg',
      '/src/assets/images/matcha_yuzu_1796934169306.jpg',
    ];
    return categories.map((cat, idx) => {
      const itemsInCat = state.menuItems.filter((item) => item.category === cat.id);
      return {
        id: cat.id,
        label: cat.label,
        image: itemsInCat[0]?.image ?? fallbacks[idx % fallbacks.length],
        count: itemsInCat.length,
      };
    });
  }, [categories, state.menuItems]);

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = state.menuItems.filter((item) => {
      if (collection && item.category !== collection) return false;
      if (filters.has('veg') && !item.veg) return false;
      if (filters.has('under400') && item.price >= 400) return false;
      if (filters.has('quick') && item.prepMin > 10) return false;
      if (filters.has('mild') && !item.mild) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.category.includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sort === 'price-asc') {
      return [...filtered].sort((a, b) => a.price - b.price);
    }
    return [...filtered].sort((a, b) => a.popularity - b.popularity);
  }, [state.menuItems, search, collection, filters, sort]);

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

  return (
    <div className="min-h-[calc(100vh-3rem)] w-full max-w-5xl mx-auto bg-light-surface flex flex-col relative">
      {/* Sticky Header */}
      <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-4 md:px-6 pt-4 pb-2 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <KatsuLogo className="w-9 h-9" />
            <div>
              <h1 className="font-headline text-2xl font-bold text-light-on-surface leading-none tracking-tight">
                Explore
              </h1>
              <p className="font-body text-xs text-light-on-surface-variant">
                {isViewOnly
                  ? 'Reception Menu · Search & filter dishes'
                  : 'Search & filter Katsu dishes'}
              </p>
            </div>
          </div>

          {!hasTableAssigned && (
            <button
              type="button"
              onClick={() => navigate('/#select-table-section')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container text-light-on-surface hover:bg-light-surface-container-high border border-light-outline-variant shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm text-light-primary" aria-hidden="true">
                table_restaurant
              </span>
              <span className="font-body text-xs font-semibold whitespace-nowrap">
                Select Table
              </span>
            </button>
          )}
        </div>

        {/* Search Bar */}
        <div className="flex items-center gap-2">
          <label className="relative flex-1">
            <span className="sr-only">Search dishes, ingredients, or tags</span>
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
              placeholder="Search katsu, curry, tofu, matcha..."
              className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary focus:border-light-primary"
            />
          </label>
          <button
            type="button"
            onClick={resetAll}
            className="px-3 py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container-low transition-colors duration-100 shrink-0 cursor-pointer"
          >
            <span className="font-body text-sm font-semibold whitespace-nowrap">Reset</span>
          </button>
        </div>

        {/* Dietary & Quick Filters */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            aria-pressed={filters.has('veg')}
            onClick={() => toggleFilter('veg')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full transition-colors duration-100 shrink-0 cursor-pointer ${
              filters.has('veg')
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <VegBadge veg size="sm" />
            <span className="font-body text-sm font-semibold whitespace-nowrap">Veg Only</span>
          </button>

          <button
            type="button"
            aria-pressed={filters.has('under400')}
            onClick={() => toggleFilter('under400')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full transition-colors duration-100 shrink-0 cursor-pointer ${
              filters.has('under400')
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span className="font-body text-sm font-semibold whitespace-nowrap">Under ₹400</span>
          </button>

          <button
            type="button"
            aria-pressed={filters.has('quick')}
            onClick={() => toggleFilter('quick')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full transition-colors duration-100 shrink-0 cursor-pointer ${
              filters.has('quick')
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span className="material-symbols-outlined text-sm" aria-hidden="true">
              schedule
            </span>
            <span className="font-body text-sm font-semibold whitespace-nowrap">
              Under 10 min
            </span>
          </button>

          <button
            type="button"
            aria-pressed={filters.has('mild')}
            onClick={() => toggleFilter('mild')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full transition-colors duration-100 shrink-0 cursor-pointer ${
              filters.has('mild')
                ? 'bg-light-primary text-light-on-primary'
                : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
            }`}
          >
            <span className="font-body text-sm font-semibold whitespace-nowrap">Mild Spice</span>
          </button>
        </div>
      </header>

      {/* Main Explore Feed */}
      <main className="flex-1 px-4 md:px-6 pt-4 pb-32 flex flex-col gap-6">
        {isTableOrderPending && activeTableOrder && (
          <div className="rounded-lg bg-light-surface-container-low border border-light-primary px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="material-symbols-outlined text-lg text-light-primary shrink-0" aria-hidden="true">
                bolt
              </span>
              <div className="min-w-0">
                <p className="font-body text-sm font-semibold text-light-on-surface">
                  {state.activeTable} has an active order (#{activeTableOrder.id})
                </p>
                <p className="font-body text-xs text-light-on-surface-variant">
                  Forgot a drink or starter? Add items below and pay — they fire right away as an
                  Express Add-On.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/?table=${tableParam}`)}
              className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-xs font-semibold transition-colors shrink-0 cursor-pointer"
            >
              View Live Order
            </button>
          </div>
        )}

        {/* Popular Searches */}
        <section aria-labelledby="popular-searches-heading" className="flex flex-col gap-2">
          <h2
            id="popular-searches-heading"
            className="font-headline text-xl font-semibold text-light-on-surface"
          >
            Popular at {state.activeTable ?? 'Katsu'}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {POPULAR_TERMS.map((item) => (
              <button
                key={item.term}
                type="button"
                onClick={() => setSearch(item.term)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container transition-colors duration-100 cursor-pointer"
              >
                {item.trending && (
                  <span
                    className="material-symbols-outlined text-sm text-light-primary"
                    aria-hidden="true"
                  >
                    trending_up
                  </span>
                )}
                <span className="font-body text-xs font-medium">{item.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Explore by Category Grid */}
        <section aria-labelledby="collections-heading" className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2
              id="collections-heading"
              className="font-headline text-xl font-semibold text-light-on-surface"
            >
              Browse Collections
            </h2>
            <span className="font-body text-xs text-light-on-surface-variant">Tap to filter</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 items-stretch">
            {collections.map((col) => {
              const selected = collection === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setCollection((prev) => (prev === col.id ? null : col.id))}
                  className={`h-full rounded-md p-2.5 flex items-center gap-2.5 text-left transition-colors duration-100 cursor-pointer ${
                    selected
                      ? 'bg-light-surface-container border-2 border-light-primary'
                      : 'bg-light-surface-container-lowest border border-light-outline-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <div className="w-12 h-12 rounded overflow-hidden shrink-0 bg-light-surface-container">
                    <DishImage src={col.image} alt={col.label} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-body text-sm font-semibold text-light-on-surface">
                      {col.label}
                    </div>
                    <div className="font-body text-xs text-light-on-surface-variant tabular-nums">
                      {col.count}{' '}
                      {col.id === 'drinks'
                        ? col.count === 1
                          ? 'drink'
                          : 'drinks'
                        : col.count === 1
                          ? 'dish'
                          : 'dishes'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Filtered Results + Sort */}
        <section aria-labelledby="results-heading" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2
                id="results-heading"
                className="font-headline text-xl font-semibold text-light-on-surface"
              >
                Dishes
              </h2>
              <span className="font-body text-xs text-light-on-surface-variant tabular-nums">
                {results.length} matching
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSort((s) => (s === 'popular' ? 'price-asc' : 'popular'))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-100 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm text-light-primary" aria-hidden="true">
                swap_vert
              </span>
              <span className="font-body text-xs font-medium whitespace-nowrap">
                {sort === 'popular' ? 'Sort: Popular' : 'Sort: Price Low'}
              </span>
            </button>
          </div>

          {results.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-6 text-center flex flex-col items-center gap-2">
              <span
                className="material-symbols-outlined text-2xl text-light-on-surface-variant"
                aria-hidden="true"
              >
                search_off
              </span>
              <p className="font-body text-base font-semibold text-light-on-surface">
                No dishes match those filters
              </p>
              <p className="font-body text-xs text-light-on-surface-variant">
                Tap Reset above to browse the full {state.activeTable ?? 'Katsu'} menu.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {results.map((item) => (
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
                          {item.exploreTag}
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
                        <span className="font-body text-xs font-medium text-light-on-surface-variant">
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
      </main>

      {/* Sticky Bottom Cart Bar */}
      {!isViewOnly && tableParam && cartCount > 0 && (
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-30 px-4 pb-4 pt-2 bg-gradient-to-t from-light-surface via-light-surface to-transparent pointer-events-none">
          <div className="pointer-events-auto rounded-md bg-light-inverse-surface text-light-inverse-on-surface p-2 pl-4 shadow-lg flex items-center justify-between gap-2">
            <div className="flex flex-col">
              <span className="font-body text-xs text-light-inverse-on-surface opacity-90 tabular-nums">
                {hasActiveTableSession ? 'Add-On · ' : ''}
                {cartCount} {cartCount === 1 ? 'item' : 'items'} · {state.activeTable}
              </span>
              <span className="font-mono text-base font-semibold text-light-inverse-on-surface tabular-nums">
                ₹{cartTotal.toLocaleString('en-IN')}
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate(`/checkout?table=${tableParam}`)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-100 cursor-pointer"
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
