import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DISH_PHOTO_PRESETS } from '../data/initialData';
import { useKatsuStore } from '../store/useKatsuStore';
import { DishCategory, StaffRole } from '../types/katsu';
import { KatsuLogo } from '../components/KatsuLogo';
import { DishImage } from '../components/DishImage';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import { compressImageFile } from '../utils/imageProcessor';

const ROLE_LABELS: Record<StaffRole, string> = {
  waiter: 'Waiter',
  kitchen: 'Kitchen',
  both: 'Kitchen & Waiter',
};

export const ManagerDashboardScreen: React.FC = () => {
  const {
    state,
    tables,
    categories,
    availableWaiters,
    removedDefaultDishCount,
    managerAuthed,
    loginManager,
    staffAccounts,
    createStaffAccount,
    resetStaffPassword,
    deleteStaffAccount,
    seedDefaultStaff,
    addMenuItem,
    removeMenuItem,
    restoreDefaultMenu,
    addCategory,
    removeCategory,
    addTable,
    toggleTableStatus,
    removeTable,
    assignTableWaiter,
    toggleWaiterTable,
    tableSessionsById,
    toggleDishStock,
    seedSampleOrders,
    clearShiftOrders,
  } = useKatsuStore();

  // Manager login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  // Add staff form state
  const [newStaffId, setNewStaffId] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<StaffRole>('waiter');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [staffFormBusy, setStaffFormBusy] = useState(false);
  const [staffFormFeedback, setStaffFormFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Inline password reset state
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  // Menu category management state
  const [newCategoryLabel, setNewCategoryLabel] = useState('');
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [categoryFeedback, setCategoryFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Add menu item form state
  const [showAddDish, setShowAddDish] = useState(false);
  const [dishName, setDishName] = useState('');
  const [dishCategory, setDishCategory] = useState<DishCategory>(categories[0]?.id ?? 'katsu');
  const [dishPrice, setDishPrice] = useState('');
  const [dishPrepMin, setDishPrepMin] = useState('10');
  const [dishVeg, setDishVeg] = useState(false);
  const [dishTag, setDishTag] = useState('');
  const [dishDesc, setDishDesc] = useState('');
  const [dishImage, setDishImage] = useState(DISH_PHOTO_PRESETS[0].image);
  const [dishFormBusy, setDishFormBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dishFeedback, setDishFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Keep selected dish category valid if categories change
  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.id === dishCategory)) {
      setDishCategory(categories[0].id);
    }
  }, [categories, dishCategory]);

  // Floor tables management state
  const [newTableNumber, setNewTableNumber] = useState('');
  const [tableFormBusy, setTableFormBusy] = useState(false);
  const [tableFeedback, setTableFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedTable, setCopiedTable] = useState<string | null>(null);

  const handleManagerLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (loginManager(username, password)) {
      setLoginError(null);
      setPassword('');
    } else {
      setLoginError('Invalid manager username or password.');
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffFormBusy(true);
    setStaffFormFeedback(null);
    const res = await createStaffAccount(
      newStaffId,
      newStaffName,
      newStaffRole,
      newStaffPassword
    );
    setStaffFormBusy(false);
    if (res.ok) {
      setStaffFormFeedback({
        type: 'success',
        text: `Added ${newStaffName.trim()} (@${newStaffId.trim().toLowerCase()}).`,
      });
      setNewStaffId('');
      setNewStaffName('');
      setNewStaffRole('waiter');
      setNewStaffPassword('');
    } else {
      setStaffFormFeedback({
        type: 'error',
        text: res.error || 'Could not add staff account.',
      });
    }
  };

  const handleSeedDefaultStaff = async () => {
    setStaffFormBusy(true);
    setStaffFormFeedback(null);
    const added = await seedDefaultStaff();
    setStaffFormBusy(false);
    if (added > 0) {
      setStaffFormFeedback({
        type: 'success',
        text: `Created ${added} default staff IDs (rohan, ananya, vikram, chef1) with starter password "katsu123".`,
      });
    } else {
      setStaffFormFeedback({
        type: 'success',
        text: 'Default staff IDs already exist.',
      });
    }
  };

  const handleConfirmResetPassword = async (staffId: string) => {
    setResetBusy(true);
    setResetNotice(null);
    const res = await resetStaffPassword(staffId, resetPasswordValue);
    setResetBusy(false);
    if (res.ok) {
      setResetTargetId(null);
      setResetPasswordValue('');
      setResetNotice(`Password updated for @${staffId}.`);
      setTimeout(() => setResetNotice(null), 3500);
    } else {
      setResetNotice(res.error || 'Could not reset password.');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCategoryBusy(true);
    setCategoryFeedback(null);
    const res = await addCategory(newCategoryLabel);
    setCategoryBusy(false);
    if (res.ok) {
      setCategoryFeedback({
        type: 'success',
        text: `Added "${newCategoryLabel.trim()}" category.`,
      });
      setNewCategoryLabel('');
    } else {
      setCategoryFeedback({
        type: 'error',
        text: res.error || 'Could not add category.',
      });
    }
  };

  const handleRemoveCategory = async (catId: string, label: string) => {
    setCategoryBusy(true);
    setCategoryFeedback(null);
    const res = await removeCategory(catId);
    setCategoryBusy(false);
    if (res.ok) {
      setCategoryFeedback({
        type: 'success',
        text: `Removed "${label}" category.`,
      });
    } else {
      setCategoryFeedback({
        type: 'error',
        text: res.error || `Could not remove "${label}".`,
      });
    }
  };

  const handleDevicePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    setDishFeedback(null);
    try {
      const compressed = await compressImageFile(file);
      setDishImage(compressed);
    } catch (err) {
      setDishFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not process image file.',
      });
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    setDishFormBusy(true);
    setDishFeedback(null);
    const res = await addMenuItem({
      name: dishName,
      category: dishCategory,
      price: Number(dishPrice),
      veg: dishVeg,
      prepMin: Number(dishPrepMin) || 10,
      mild: true,
      tag: dishTag,
      description: dishDesc,
      image: dishImage,
    });
    setDishFormBusy(false);
    if (res.ok) {
      setDishFeedback({
        type: 'success',
        text: `Added "${dishName.trim()}" to the live menu.`,
      });
      setDishName('');
      setDishPrice('');
      setDishTag('');
      setDishDesc('');
      const fallbackPreset =
        DISH_PHOTO_PRESETS.find((p) => p.category === dishCategory) ?? DISH_PHOTO_PRESETS[0];
      setDishImage(fallbackPreset.image);
      setShowAddDish(false);
    } else {
      setDishFeedback({
        type: 'error',
        text: res.error || 'Could not add dish.',
      });
    }
  };

  const suggestedNextTable = useMemo(() => {
    const used = new Set(tables.map((t) => parseInt(t.number, 10)));
    for (let i = 1; i <= 99; i += 1) {
      if (!used.has(i)) return i;
    }
    return 13;
  }, [tables]);

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setTableFormBusy(true);
    setTableFeedback(null);
    const targetNum = newTableNumber.trim()
      ? parseInt(newTableNumber.trim(), 10)
      : suggestedNextTable;
    const res = await addTable(targetNum);
    setTableFormBusy(false);
    if (res.ok) {
      setTableFeedback({
        type: 'success',
        text: `Added Table ${String(targetNum).padStart(2, '0')} to the floor.`,
      });
      setNewTableNumber('');
    } else {
      setTableFeedback({
        type: 'error',
        text: res.error || 'Could not add table.',
      });
    }
  };

  const handleRemoveTable = async (tableId: string, label: string) => {
    setTableFeedback(null);
    const res = await removeTable(tableId);
    if (res.ok) {
      setTableFeedback({
        type: 'success',
        text: `Removed ${label} from the floor.`,
      });
    } else {
      setTableFeedback({
        type: 'error',
        text: res.error || `Could not remove ${label}.`,
      });
    }
  };

  const handleCopyTableQr = async (tblLabel: string, tblNumber: string) => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?table=${tblNumber}`
        : `/?table=${tblNumber}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedTable(tblLabel);
      setTimeout(() => setCopiedTable((prev) => (prev === tblLabel ? null : prev)), 1800);
    } catch {
      setCopiedTable(null);
    }
  };

  const totalSales = useMemo(() => {
    return state.orders.reduce((sum, o) => sum + o.total, 0);
  }, [state.orders]);

  const totalPaidOrders = state.orders.length;

  const activeTables = useMemo(() => {
    const byTable = new Map<
      string,
      { table: string; ticket: string; status: string; tone: string; bill: number }
    >();
    state.orders.forEach((o) => {
      if (!byTable.has(o.table)) {
        const statusLabel =
          o.status === 'ready'
            ? 'Ready'
            : o.status === 'prep'
              ? 'Preparing'
              : o.status === 'new'
                ? 'New'
                : 'Served';
        byTable.set(o.table, {
          table: o.table,
          ticket: `#${o.id}`,
          status: statusLabel,
          tone: o.status,
          bill: o.total,
        });
      }
    });
    return Array.from(byTable.values());
  }, [state.orders]);

  const readyToServeCount = activeTables.filter((t) => t.tone === 'ready').length;
  const outOfStockCount = state.menuItems.filter((d) => !d.inStock).length;
  const activeFloorTableCount = tables.filter((t) => t.status === 'active').length;
  const outOfOrderTableCount = tables.filter((t) => t.status === 'out_of_order').length;
  const assignedActiveTablesCount = tables.filter(
    (t) => t.status === 'active' && Boolean(t.assignedWaiter?.trim())
  ).length;
  const unassignedActiveTablesCount = Math.max(0, activeFloorTableCount - assignedActiveTablesCount);
  const isCustomDishPhoto = dishImage.startsWith('data:image/');

  if (!managerAuthed) {
    return (
      <div className="min-h-[calc(100vh-3rem)] w-full bg-light-surface flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 shadow-sm flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <KatsuLogo className="w-10 h-10" />
            <div>
              <h1 className="font-headline text-2xl font-bold text-light-on-surface leading-tight tracking-tight">
                Manager Login
              </h1>
              <p className="font-body text-xs text-light-on-surface-variant">
                Restricted to restaurant management
              </p>
            </div>
          </div>

          <form onSubmit={handleManagerLogin} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="manager-username"
                className="font-body text-xs font-semibold text-light-on-surface"
              >
                Username
              </label>
              <input
                id="manager-username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (loginError) setLoginError(null);
                }}
                placeholder="Enter admin username"
                className="w-full px-3 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary focus:border-light-primary"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="manager-password"
                className="font-body text-xs font-semibold text-light-on-surface"
              >
                Password
              </label>
              <input
                id="manager-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (loginError) setLoginError(null);
                }}
                placeholder="Enter password"
                className="w-full px-3 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary focus:border-light-primary"
              />
            </div>

            {loginError && (
              <div
                role="alert"
                className="rounded bg-light-surface-container border border-light-primary px-3 py-2 flex items-center gap-2 text-light-primary"
              >
                <span className="material-symbols-outlined text-base shrink-0" aria-hidden="true">
                  error
                </span>
                <span className="font-body text-xs font-medium">{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-sm font-semibold transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                lock_open
              </span>
              <span>Access Manager Dashboard</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3rem)] w-full max-w-5xl mx-auto bg-light-surface flex flex-col">
      {/* Sticky Manager Header (Single Sign Out lives in TopNav) */}
      <header className="sticky top-0 z-20 bg-light-surface border-b border-light-outline-variant px-4 md:px-6 py-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <KatsuLogo className="w-9 h-9" />
          <div className="min-w-0">
            <h1 className="font-headline text-2xl font-bold text-light-on-surface leading-none tracking-tight">
              Manager
            </h1>
            <p className="font-body text-xs text-light-on-surface-variant">
              Floor Operations · Staff, Menu &amp; Tables Control
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void seedSampleOrders()}
            className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container font-body text-xs font-medium transition-colors cursor-pointer"
          >
            Load Samples
          </button>
          <button
            type="button"
            disabled={state.orders.length === 0}
            onClick={() => void clearShiftOrders()}
            className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            Clear Shift
          </button>
          <div className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface-container text-light-on-surface border border-light-outline-variant shrink-0">
            <span className="material-symbols-outlined text-sm text-success" aria-hidden="true">
              schedule
            </span>
            <span className="font-body text-xs whitespace-nowrap">Live Shift</span>
          </div>
        </div>
      </header>

      {/* Manager Main Content */}
      <main className="flex-1 px-4 md:px-6 pt-4 pb-12 flex flex-col gap-6">
        {/* KPI Summary Row */}
        <section aria-label="Daily overview" className="grid grid-cols-2 md:grid-cols-3 gap-3 items-stretch">
          <div className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col justify-between gap-1">
            <span className="font-body text-xs text-light-on-surface-variant">
              Shift Sales (Firestore)
            </span>
            <span className="font-mono text-2xl font-semibold text-light-on-surface tabular-nums">
              ₹{totalSales.toLocaleString('en-IN')}
            </span>
            <span className="font-body text-xs text-success tabular-nums">
              {totalPaidOrders} paid {totalPaidOrders === 1 ? 'order' : 'orders'}
            </span>
          </div>

          <div className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col justify-between gap-1">
            <span className="font-body text-xs text-light-on-surface-variant">
              Active Tables
            </span>
            <span className="font-mono text-2xl font-semibold text-light-on-surface tabular-nums">
              {activeTables.length} / {activeFloorTableCount}
            </span>
            <span className="font-body text-xs text-light-on-surface-variant tabular-nums">
              {readyToServeCount} ready · {outOfOrderTableCount} out of order
            </span>
          </div>

          <div className="col-span-2 md:col-span-1 h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col justify-between gap-1">
            <span className="font-body text-xs text-light-on-surface-variant">
              Active Staff IDs
            </span>
            <span className="font-mono text-2xl font-semibold text-light-on-surface tabular-nums">
              {staffAccounts.length}
            </span>
            <span className="font-body text-xs text-light-on-surface-variant tabular-nums">
              {staffAccounts.filter((s) => s.role === 'waiter' || s.role === 'both').length}{' '}
              waiters ·{' '}
              {staffAccounts.filter((s) => s.role === 'kitchen' || s.role === 'both').length}{' '}
              kitchen
            </span>
          </div>
        </section>

        {/* Staff Credentials Management (Waiters & Kitchen) */}
        <section
          aria-labelledby="staff-control-heading"
          className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4 md:p-5 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-outline-variant">
            <div>
              <h2
                id="staff-control-heading"
                className="font-headline text-xl font-semibold text-light-on-surface"
              >
                Staff Accounts (Waiters &amp; Kitchen)
              </h2>
              <p className="font-body text-xs text-light-on-surface-variant">
                Add or remove staff login IDs and reset passwords for /waiter and /kitchen.
              </p>
            </div>
            <button
              type="button"
              disabled={staffFormBusy}
              onClick={() => void handleSeedDefaultStaff()}
              className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-body text-xs font-semibold text-light-on-surface transition-colors cursor-pointer disabled:opacity-50"
            >
              Load Default Team
            </button>
          </div>

          {/* Add Staff Form */}
          <form
            onSubmit={(e) => void handleCreateStaff(e)}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end"
          >
            <div className="lg:col-span-3 flex flex-col gap-1">
              <label
                htmlFor="new-staff-name"
                className="font-body text-xs font-semibold text-light-on-surface"
              >
                Full Name
              </label>
              <input
                id="new-staff-name"
                type="text"
                required
                maxLength={64}
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="e.g. Rohan Kulkarni"
                className="w-full px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </div>

            <div className="lg:col-span-2 flex flex-col gap-1">
              <label
                htmlFor="new-staff-id"
                className="font-body text-xs font-semibold text-light-on-surface"
              >
                Staff ID
              </label>
              <input
                id="new-staff-id"
                type="text"
                required
                minLength={3}
                maxLength={32}
                value={newStaffId}
                onChange={(e) => setNewStaffId(e.target.value)}
                placeholder="e.g. rohan"
                className="w-full px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </div>

            <div className="lg:col-span-2 flex flex-col gap-1">
              <label
                htmlFor="new-staff-role"
                className="font-body text-xs font-semibold text-light-on-surface"
              >
                Role
              </label>
              <select
                id="new-staff-role"
                value={newStaffRole}
                onChange={(e) => setNewStaffRole(e.target.value as StaffRole)}
                className="w-full px-2.5 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
              >
                <option value="waiter">Waiter</option>
                <option value="kitchen">Kitchen</option>
                <option value="both">Kitchen &amp; Waiter</option>
              </select>
            </div>

            <div className="lg:col-span-3 flex flex-col gap-1">
              <label
                htmlFor="new-staff-pass"
                className="font-body text-xs font-semibold text-light-on-surface"
              >
                Password
              </label>
              <input
                id="new-staff-pass"
                type="password"
                required
                minLength={4}
                value={newStaffPassword}
                onChange={(e) => setNewStaffPassword(e.target.value)}
                placeholder="Min 4 characters"
                className="w-full px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
            </div>

            <div className="lg:col-span-2">
              <button
                type="submit"
                disabled={staffFormBusy}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  person_add
                </span>
                <span>Add ID</span>
              </button>
            </div>
          </form>

          {staffFormFeedback && (
            <div
              role="status"
              className={`rounded px-3 py-2 font-body text-xs font-medium border ${
                staffFormFeedback.type === 'error'
                  ? 'bg-light-surface-container border-light-primary text-light-primary'
                  : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface'
              }`}
            >
              {staffFormFeedback.text}
            </div>
          )}

          {resetNotice && (
            <div
              role="status"
              className="rounded px-3 py-2 font-body text-xs font-medium bg-light-surface-container-low border border-light-outline-variant text-success"
            >
              {resetNotice}
            </div>
          )}

          {/* Staff Accounts Directory */}
          {staffAccounts.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-5 text-center">
              <p className="font-body text-sm font-semibold text-light-on-surface">
                No staff IDs created yet
              </p>
              <p className="font-body text-xs text-light-on-surface-variant mt-1">
                Add a Waiter or Kitchen ID above—or click Load Default Team—so staff can sign in at{' '}
                <span className="font-mono">/waiter</span> and{' '}
                <span className="font-mono">/kitchen</span>.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {staffAccounts.map((staff) => {
                const isResetting = resetTargetId === staff.staffId;
                return (
                  <div
                    key={staff.staffId}
                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3.5 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-body text-sm font-semibold text-light-on-surface">
                            {staff.name}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-light-surface-container border border-light-outline-variant font-body text-[11px] font-semibold text-light-on-surface-variant">
                            {ROLE_LABELS[staff.role]}
                          </span>
                        </div>
                        <p className="font-mono text-xs text-light-on-surface-variant mt-0.5">
                          ID: {staff.staffId}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isResetting) {
                              setResetTargetId(null);
                              setResetPasswordValue('');
                            } else {
                              setResetTargetId(staff.staffId);
                              setResetPasswordValue('');
                            }
                          }}
                          className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-body text-xs font-medium text-light-on-surface transition-colors cursor-pointer"
                        >
                          {isResetting ? 'Cancel' : 'Reset Password'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteStaffAccount(staff.staffId)}
                          aria-label={`Remove ${staff.name}`}
                          className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-primary hover:text-light-on-primary font-body text-xs font-medium text-light-primary transition-colors cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    {isResetting && (
                      <div className="flex items-center gap-2 pt-2 border-t border-light-outline-variant">
                        <label htmlFor={`reset-${staff.staffId}`} className="sr-only">
                          New password for {staff.name}
                        </label>
                        <input
                          id={`reset-${staff.staffId}`}
                          type="password"
                          minLength={4}
                          value={resetPasswordValue}
                          onChange={(e) => setResetPasswordValue(e.target.value)}
                          placeholder="Enter new password (min 4 chars)"
                          className="flex-1 px-2.5 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-xs text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                        />
                        <button
                          type="button"
                          disabled={resetBusy || resetPasswordValue.length < 4}
                          onClick={() => void handleConfirmResetPassword(staff.staffId)}
                          className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {resetBusy ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Waiter Table Assignment Board */}
        <section
          aria-labelledby="waiter-assignments-heading"
          className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4 md:p-5 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-light-outline-variant">
            <div>
              <h2
                id="waiter-assignments-heading"
                className="font-headline text-xl font-semibold text-light-on-surface"
              >
                Waiter Table Assignments
              </h2>
              <p className="font-body text-xs text-light-on-surface-variant">
                Tap table numbers under each waiter to assign their section. Kitchen marks orders
                Ready and they route automatically to the assigned waiter&apos;s display.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-xs text-light-on-surface tabular-nums">
              <span>{assignedActiveTablesCount} assigned</span>
              <span className="text-light-outline-variant">·</span>
              <span
                className={
                  unassignedActiveTablesCount > 0 ? 'text-light-primary font-semibold' : 'text-success'
                }
              >
                {unassignedActiveTablesCount} unassigned
              </span>
            </div>
          </div>

          {availableWaiters.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-4 text-center">
              <p className="font-body text-xs text-light-on-surface-variant">
                Add at least one Waiter account above to assign floor tables.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {availableWaiters.map((waiterName) => {
                const waiterTables = tables.filter(
                  (t) => (t.assignedWaiter ?? '').toLowerCase() === waiterName.toLowerCase()
                );

                return (
                  <div
                    key={waiterName}
                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3.5 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="material-symbols-outlined text-base text-light-primary shrink-0"
                          aria-hidden="true"
                        >
                          room_service
                        </span>
                        <span className="font-body text-sm font-semibold text-light-on-surface truncate">
                          {waiterName}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-light-on-surface-variant tabular-nums shrink-0">
                        {waiterTables.length}{' '}
                        {waiterTables.length === 1 ? 'table' : 'tables'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {tables.map((tbl) => {
                        const assignedToThis =
                          (tbl.assignedWaiter ?? '').toLowerCase() === waiterName.toLowerCase();
                        const assignedToOther =
                          Boolean(tbl.assignedWaiter?.trim()) && !assignedToThis;
                        const isOut = tbl.status === 'out_of_order';

                        let chipClass =
                          'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:border-light-primary';
                        if (assignedToThis) {
                          chipClass =
                            'bg-light-primary text-light-on-primary border-light-primary shadow-xs';
                        } else if (assignedToOther) {
                          chipClass =
                            'bg-light-surface-container text-light-on-surface-variant border-light-outline-variant opacity-70 hover:opacity-100 hover:border-light-primary';
                        }

                        return (
                          <button
                            key={tbl.id}
                            type="button"
                            onClick={() => void toggleWaiterTable(waiterName, tbl.id)}
                            title={
                              assignedToThis
                                ? `Unassign ${tbl.label} from ${waiterName}`
                                : assignedToOther
                                  ? `${tbl.label} is assigned to ${tbl.assignedWaiter} — click to move to ${waiterName}`
                                  : `Assign ${tbl.label} to ${waiterName}`
                            }
                            aria-pressed={assignedToThis}
                            className={`px-2.5 py-1 rounded border font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${chipClass} ${
                              isOut ? 'line-through' : ''
                            }`}
                          >
                            {tbl.number}
                          </button>
                        );
                      })}
                    </div>

                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      {waiterTables.length > 0
                        ? `Covering: ${waiterTables.map((t) => t.label).join(', ')}`
                        : 'No tables assigned yet — tap table numbers above.'}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Active Tables Grid */}
          <section
            aria-labelledby="active-tables-heading"
            className="lg:col-span-5 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between">
              <h2
                id="active-tables-heading"
                className="font-headline text-xl font-semibold text-light-on-surface"
              >
                Active Tickets
              </h2>
              <span className="font-body text-xs text-light-on-surface-variant">
                Live floor status
              </span>
            </div>

            {activeTables.length === 0 ? (
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-6 text-center">
                <p className="font-body text-sm text-light-on-surface-variant">
                  No active table tickets yet. Orders placed from table QR links appear here live.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 items-stretch">
                {activeTables.map((tbl) => {
                  let badgeClass =
                    'bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant';
                  if (tbl.tone === 'ready') {
                    badgeClass = 'bg-success text-on-success';
                  } else if (tbl.tone === 'prep') {
                    badgeClass =
                      'bg-light-surface-container text-light-on-surface border border-light-outline-variant';
                  } else if (tbl.tone === 'new') {
                    badgeClass = 'bg-light-primary text-light-on-primary';
                  }

                  return (
                    <article
                      key={tbl.table}
                      className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-4 flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums whitespace-nowrap">
                          {tbl.table}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full ${badgeClass} font-body text-[11px] font-semibold whitespace-nowrap`}
                        >
                          {tbl.status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-light-outline-variant">
                        <span className="font-mono text-xs text-light-on-surface-variant tabular-nums">
                          {tbl.ticket}
                        </span>
                        <span className="font-mono text-[13px] font-semibold text-light-on-surface tabular-nums">
                          ₹{tbl.bill.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Menu Items & Availability Control */}
          <section
            aria-labelledby="stock-heading"
            className="lg:col-span-7 flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  id="stock-heading"
                  className="font-headline text-xl font-semibold text-light-on-surface"
                >
                  Menu Management
                </h2>
                <span className="font-body text-xs text-light-on-surface-variant tabular-nums">
                  {state.menuItems.length} dishes · {outOfStockCount} out of stock
                </span>
              </div>
              <div className="flex items-center gap-2">
                {removedDefaultDishCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void restoreDefaultMenu()}
                    className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-body text-xs font-medium text-light-on-surface transition-colors cursor-pointer"
                  >
                    Restore Defaults ({removedDefaultDishCount})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowAddDish((v) => !v);
                    setDishFeedback(null);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    {showAddDish ? 'close' : 'add'}
                  </span>
                  <span>{showAddDish ? 'Cancel' : 'Add Dish'}</span>
                </button>
              </div>
            </div>

            {/* Categories Manager */}
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3.5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-body text-xs font-semibold uppercase tracking-wide text-light-on-surface">
                    Menu Categories ({categories.length})
                  </h3>
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    Add or remove menu sections. Empty categories can be removed anytime.
                  </p>
                </div>
                <form
                  onSubmit={(e) => void handleAddCategory(e)}
                  className="flex items-center gap-1.5"
                >
                  <label htmlFor="new-category-label" className="sr-only">
                    New category name
                  </label>
                  <input
                    id="new-category-label"
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={newCategoryLabel}
                    onChange={(e) => setNewCategoryLabel(e.target.value)}
                    placeholder="e.g. Desserts"
                    className="w-36 px-2.5 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-xs text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
                  <button
                    type="submit"
                    disabled={categoryBusy || newCategoryLabel.trim().length < 2}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      add
                    </span>
                    <span>Add</span>
                  </button>
                </form>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => {
                  const dishCount = state.menuItems.filter((d) => d.category === cat.id).length;
                  return (
                    <span
                      key={cat.id}
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-xs text-light-on-surface"
                    >
                      <span className="font-medium">{cat.label}</span>
                      <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                        ({dishCount})
                      </span>
                      <button
                        type="button"
                        disabled={categoryBusy || categories.length <= 1}
                        onClick={() => void handleRemoveCategory(cat.id, cat.label)}
                        aria-label={`Remove ${cat.label} category`}
                        title={
                          dishCount > 0
                            ? `Remove ${dishCount} dish(es) in ${cat.label} first`
                            : `Remove ${cat.label}`
                        }
                        className="w-5 h-5 inline-flex items-center justify-center rounded hover:bg-light-primary hover:text-light-on-primary text-light-on-surface-variant transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <span className="material-symbols-outlined text-xs" aria-hidden="true">
                          close
                        </span>
                      </button>
                    </span>
                  );
                })}
              </div>

              {categoryFeedback && (
                <div
                  role="status"
                  className={`rounded px-2.5 py-1.5 font-body text-xs font-medium border ${
                    categoryFeedback.type === 'error'
                      ? 'bg-light-surface-container border-light-primary text-light-primary'
                      : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface'
                  }`}
                >
                  {categoryFeedback.text}
                </div>
              )}
            </div>

            {showAddDish && (
              <form
                onSubmit={(e) => void handleAddDish(e)}
                className="rounded-md bg-light-surface-container-lowest border border-light-primary p-4 flex flex-col gap-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="dish-name"
                      className="font-body text-xs font-semibold text-light-on-surface"
                    >
                      Dish Name
                    </label>
                    <input
                      id="dish-name"
                      type="text"
                      required
                      maxLength={80}
                      value={dishName}
                      onChange={(e) => setDishName(e.target.value)}
                      placeholder="e.g. Spicy Chicken Karaage"
                      className="w-full px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="dish-category"
                      className="font-body text-xs font-semibold text-light-on-surface"
                    >
                      Category
                    </label>
                    <select
                      id="dish-category"
                      value={dishCategory}
                      onChange={(e) => {
                        const cat = e.target.value as DishCategory;
                        setDishCategory(cat);
                        if (!isCustomDishPhoto) {
                          const match = DISH_PHOTO_PRESETS.find((p) => p.category === cat);
                          if (match) setDishImage(match.image);
                        }
                      }}
                      className="w-full px-2.5 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                    >
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="dish-price"
                      className="font-body text-xs font-semibold text-light-on-surface"
                    >
                      Price (₹)
                    </label>
                    <input
                      id="dish-price"
                      type="number"
                      required
                      min={1}
                      max={20000}
                      value={dishPrice}
                      onChange={(e) => setDishPrice(e.target.value)}
                      placeholder="360"
                      className="w-full px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="dish-prep"
                      className="font-body text-xs font-semibold text-light-on-surface"
                    >
                      Prep (min)
                    </label>
                    <input
                      id="dish-prep"
                      type="number"
                      required
                      min={1}
                      max={120}
                      value={dishPrepMin}
                      onChange={(e) => setDishPrepMin(e.target.value)}
                      className="w-full px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1 flex flex-col gap-1">
                    <label
                      htmlFor="dish-tag"
                      className="font-body text-xs font-semibold text-light-on-surface"
                    >
                      Badge Tag
                    </label>
                    <input
                      id="dish-tag"
                      type="text"
                      maxLength={40}
                      value={dishTag}
                      onChange={(e) => setDishTag(e.target.value)}
                      placeholder="Chef Special"
                      className="w-full px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="dish-desc"
                    className="font-body text-xs font-semibold text-light-on-surface"
                  >
                    Description
                  </label>
                  <input
                    id="dish-desc"
                    type="text"
                    required
                    maxLength={240}
                    value={dishDesc}
                    onChange={(e) => setDishDesc(e.target.value)}
                    placeholder="Crispy ginger-soy marinated bites served with yuzu mayo."
                    className="w-full px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                  />
                </div>

                {/* Dish Photo Upload, Camera Capture, or Preset */}
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3 flex flex-col gap-2.5">
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-20 rounded-md overflow-hidden border border-light-outline-variant bg-light-surface-container shrink-0">
                      <DishImage
                        src={dishImage}
                        alt={dishName || 'Dish photo preview'}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-body text-xs font-semibold text-light-on-surface">
                          Dish Photo
                        </span>
                        {isCustomDishPhoto && (
                          <button
                            type="button"
                            onClick={() => setDishImage(DISH_PHOTO_PRESETS[0].image)}
                            className="font-body text-[11px] font-medium text-light-primary hover:underline cursor-pointer"
                          >
                            Reset to preset
                          </button>
                        )}
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleDevicePhotoChange(e)}
                        className="sr-only"
                        aria-label="Upload dish photo from device"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={photoBusy}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-body text-xs font-semibold text-light-on-surface transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-sm" aria-hidden="true">
                            upload_file
                          </span>
                          <span>{photoBusy ? 'Processing...' : 'Upload Photo'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={photoBusy}
                          onClick={() => setCameraOpen(true)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-body text-xs font-semibold text-light-on-surface transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-sm text-light-primary" aria-hidden="true">
                            photo_camera
                          </span>
                          <span>Take Photo</span>
                        </button>
                      </div>

                      {isCustomDishPhoto ? (
                        <p className="font-body text-[11px] text-success font-medium">
                          Custom photo ready — will sync to Firestore when saved.
                        </p>
                      ) : (
                        <div className="flex items-center gap-2">
                          <label
                            htmlFor="dish-photo"
                            className="font-body text-[11px] text-light-on-surface-variant shrink-0"
                          >
                            Or preset:
                          </label>
                          <select
                            id="dish-photo"
                            value={dishImage}
                            onChange={(e) => setDishImage(e.target.value)}
                            className="flex-1 min-w-0 px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-xs text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                          >
                            {DISH_PHOTO_PRESETS.map((preset) => (
                              <option key={preset.label} value={preset.image}>
                                {preset.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 font-body text-xs font-semibold text-light-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dishVeg}
                      onChange={(e) => setDishVeg(e.target.checked)}
                      className="w-4 h-4 accent-success"
                    />
                    <span>Vegetarian</span>
                  </label>
                  <button
                    type="submit"
                    disabled={dishFormBusy || photoBusy}
                    className="px-4 py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {dishFormBusy ? 'Saving...' : 'Save to Menu'}
                  </button>
                </div>
              </form>
            )}

            {dishFeedback && (
              <div
                role="status"
                className={`rounded px-3 py-2 font-body text-xs font-medium border ${
                  dishFeedback.type === 'error'
                    ? 'bg-light-surface-container border-light-primary text-light-primary'
                    : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface'
                }`}
              >
                {dishFeedback.text}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {state.menuItems.map((dish) => {
                const toggleBg = dish.inStock
                  ? 'bg-success'
                  : 'bg-light-surface-container-highest border border-light-outline';
                const knobPos = dish.inStock
                  ? 'translate-x-5 bg-on-success'
                  : 'translate-x-0.5 bg-light-on-surface-variant';

                return (
                  <div
                    key={dish.id}
                    className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <div className="w-12 h-12 rounded overflow-hidden border border-light-outline-variant bg-light-surface-container-low shrink-0">
                        <DishImage
                          src={dish.image}
                          alt={dish.name}
                          className={`w-full h-full object-cover ${dish.inStock ? '' : 'opacity-50 grayscale'}`}
                        />
                      </div>
                      <div className="min-w-0 flex flex-col gap-0.5">
                        <p
                          className={`font-body text-base font-semibold text-light-on-surface truncate ${
                            dish.inStock ? '' : 'line-through opacity-75'
                          }`}
                        >
                          {dish.name}
                        </p>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-body text-xs text-light-on-surface-variant">
                            {dish.managerCategory} · ₹{dish.price}
                          </span>
                          <span
                            className={`font-body text-[11px] font-semibold ${
                              dish.inStock ? 'text-success' : 'text-light-primary'
                            }`}
                          >
                            {dish.inStock ? 'In Stock' : 'Out of Stock'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={dish.inStock}
                        aria-label={`Toggle stock for ${dish.name}`}
                        onClick={() => void toggleDishStock(dish.id)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full ${toggleBg} transition-colors duration-100 cursor-pointer`}
                      >
                        <span
                          className={`inline-block h-5 w-5 rounded-full ${knobPos} transition-transform duration-100`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeMenuItem(dish.id)}
                        aria-label={`Remove ${dish.name} from menu`}
                        className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-primary hover:text-light-on-primary font-body text-xs font-medium text-light-primary transition-colors cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Floor Tables & QR Code Management */}
        <section
          aria-labelledby="table-qrs-heading"
          className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-4 md:p-5 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-light-outline-variant">
            <div>
              <h2
                id="table-qrs-heading"
                className="font-headline text-xl font-semibold text-light-on-surface"
              >
                Floor Tables &amp; QR Links
              </h2>
              <p className="font-body text-xs text-light-on-surface-variant">
                Add new tables, remove unused tables, or mark tables Out of Order (immediately
                disabled on the reception selector and table QR link).
              </p>
            </div>

            <form onSubmit={(e) => void handleAddTable(e)} className="flex items-center gap-2">
              <label htmlFor="new-table-number" className="sr-only">
                Table number
              </label>
              <input
                id="new-table-number"
                type="number"
                min={1}
                max={99}
                value={newTableNumber}
                onChange={(e) => setNewTableNumber(e.target.value)}
                placeholder={`Table #${String(suggestedNextTable).padStart(2, '0')}`}
                className="w-28 px-2.5 py-1.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-xs text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
              />
              <button
                type="submit"
                disabled={tableFormBusy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-body text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  add
                </span>
                <span>Add Table</span>
              </button>
            </form>
          </div>

          {tableFeedback && (
            <div
              role="status"
              className={`rounded px-3 py-2 font-body text-xs font-medium border ${
                tableFeedback.type === 'error'
                  ? 'bg-light-surface-container border-light-primary text-light-primary'
                  : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface'
              }`}
            >
              {tableFeedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {tables.map((tbl) => {
              const session = tableSessionsById[tbl.id];
              const occupied = Boolean(session && session.status !== 'delivered');
              const isOutOfOrder = tbl.status === 'out_of_order';
              const isCopied = copiedTable === tbl.label;

              return (
                <div
                  key={tbl.id}
                  className={`rounded-md border p-3 flex flex-col justify-between gap-2.5 ${
                    isOutOfOrder
                      ? 'bg-light-surface-container-low border-light-outline-variant opacity-80'
                      : 'bg-light-surface-container-lowest border-light-outline-variant'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-sm font-semibold text-light-on-surface tabular-nums">
                      {tbl.label}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-body text-[11px] font-semibold ${
                        isOutOfOrder
                          ? 'bg-light-surface-container-highest text-light-primary'
                          : occupied
                            ? 'bg-light-primary text-light-on-primary'
                            : 'bg-light-surface-container text-success'
                      }`}
                    >
                      {isOutOfOrder ? 'Out of Order' : occupied ? session.status : 'Open'}
                    </span>
                  </div>

                  <div className="font-mono text-[11px] text-light-on-surface-variant truncate">
                    /?table={tbl.number}
                  </div>

                  {/* Assigned Waiter Selector */}
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor={`waiter-assign-${tbl.id}`}
                      className="font-body text-[11px] text-light-on-surface-variant shrink-0"
                    >
                      Waiter:
                    </label>
                    <select
                      id={`waiter-assign-${tbl.id}`}
                      value={tbl.assignedWaiter ?? ''}
                      onChange={(e) => void assignTableWaiter(tbl.id, e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-body text-[11px] font-medium text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary"
                    >
                      <option value="">Unassigned</option>
                      {availableWaiters.map((w) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                      {tbl.assignedWaiter &&
                        !availableWaiters.some(
                          (w) => w.toLowerCase() === tbl.assignedWaiter?.toLowerCase()
                        ) && <option value={tbl.assignedWaiter}>{tbl.assignedWaiter}</option>}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {!isOutOfOrder && (
                      <button
                        type="button"
                        onClick={() => void handleCopyTableQr(tbl.label, tbl.number)}
                        className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-body text-xs font-semibold text-light-on-surface transition-colors cursor-pointer"
                      >
                        <span
                          className="material-symbols-outlined text-sm text-light-primary"
                          aria-hidden="true"
                        >
                          {isCopied ? 'check' : 'qr_code_2'}
                        </span>
                        <span>{isCopied ? 'Copied!' : 'Copy QR URL'}</span>
                      </button>
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void toggleTableStatus(tbl.id)}
                        className="flex-1 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container font-body text-[11px] font-medium text-light-on-surface transition-colors cursor-pointer"
                      >
                        {isOutOfOrder ? 'Mark Active' : 'Out of Order'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemoveTable(tbl.id, tbl.label)}
                        aria-label={`Remove ${tbl.label}`}
                        className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-primary hover:text-light-on-primary font-body text-[11px] font-medium text-light-primary transition-colors cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {cameraOpen && (
        <CameraCaptureModal
          onCapture={(dataUrl) => {
            setDishImage(dataUrl);
            setCameraOpen(false);
          }}
          onClose={() => setCameraOpen(false)}
          onFallbackFilePick={() => {
            setCameraOpen(false);
            fileInputRef.current?.click();
          }}
        />
      )}
    </div>
  );
};
