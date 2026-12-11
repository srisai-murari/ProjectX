import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_TABLES,
  DISH_PHOTO_PRESETS,
  INITIAL_CART,
  INITIAL_MENU_ITEMS,
  WAITERS,
} from '../data/initialData';
import {
  ActiveStaffSession,
  KatsuState,
  KitchenOrder,
  MenuCategory,
  MenuItem,
  NewMenuItemInput,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  RestaurantTable,
  StaffAccount,
  StaffRole,
  TableOccupancyState,
} from '../types/katsu';
import {
  constantTimeHexEqual,
  generateSaltHex,
  hashStaffPassword,
  normalizeStaffId,
} from '../utils/passwordHash';
import {
  FIRESTORE_PHOTO_PREFIX,
  primeDishPhotoCache,
} from '../components/DishImage';

const STAFF_PATHS = ['/kitchen', '/waiter', '/manager'];
const KITCHEN_STORAGE_KEY = 'katsu_kitchen_staff_session';
const WAITER_STORAGE_KEY = 'katsu_waiter_staff_session';

function readStoredStaffSession(key: string): ActiveStaffSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveStaffSession>;
    if (
      typeof parsed.staffId === 'string' &&
      typeof parsed.name === 'string' &&
      (parsed.role === 'kitchen' || parsed.role === 'waiter' || parsed.role === 'both')
    ) {
      return { staffId: parsed.staffId, name: parsed.name, role: parsed.role };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredStaffSession(key: string, session: ActiveStaffSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (session) {
      window.sessionStorage.setItem(key, JSON.stringify(session));
    } else {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export interface ParsedTableQuery {
  label: string | null;
  invalid: boolean;
  rawLabel: string | null;
}

export function parseTableQueryParam(
  raw: string | null | undefined
): ParsedTableQuery {
  if (!raw || !raw.trim()) {
    return { label: null, invalid: false, rawLabel: null };
  }
  const trimmed = raw.trim();
  const match = trimmed.match(/^(?:table[\s\-_]*)?(\d{1,2})$/i);
  if (!match) {
    return { label: null, invalid: true, rawLabel: trimmed };
  }
  const num = parseInt(match[1], 10);
  if (num < 1 || num > 99) {
    return { label: null, invalid: true, rawLabel: trimmed };
  }
  const label = `Table ${String(num).padStart(2, '0')}`;
  return { label, invalid: false, rawLabel: label };
}

export function normalizeTableLabel(raw: string | null | undefined): string {
  const parsed = parseTableQueryParam(raw);
  return parsed.label ?? 'Table 07';
}

export function tableLabelToNumber(tableLabel: string | null | undefined): string {
  if (!tableLabel) return '01';
  const match = tableLabel.match(/(\d{1,2})/);
  if (!match) return '01';
  return String(parseInt(match[1], 10)).padStart(2, '0');
}

export function tableLabelToId(tableLabel: string | null | undefined): string {
  return `table-${tableLabelToNumber(tableLabel)}`;
}

function formatElapsed(ms: number, status: OrderStatus): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60_000));
  if (status === 'delivered') {
    return diffMin === 0 ? 'Delivered just now' : `Delivered ${diffMin}m ago`;
  }
  if (status === 'ready') {
    return diffMin === 0 ? 'Ready now' : `Ready ${diffMin}m ago`;
  }
  if (diffMin === 0) return 'Just now';
  return `${diffMin}m ago`;
}

export function getTableOccupancy(
  table: RestaurantTable,
  session?: KitchenOrder | null,
  tableOrders?: KitchenOrder[]
): TableOccupancyState {
  if (table.status === 'out_of_order') return 'out_of_order';

  const pendingOrders = (tableOrders ?? []).filter(
    (o) => o.tableId === table.id && o.status !== 'delivered'
  );
  if (pendingOrders.some((o) => o.status === 'ready') || session?.status === 'ready') {
    return 'ready';
  }
  if (
    pendingOrders.some((o) => o.status === 'new' || o.status === 'prep') ||
    session?.status === 'new' ||
    session?.status === 'prep'
  ) {
    return 'preparing';
  }
  if (session) {
    return 'dining';
  }
  if (table.seated) {
    return 'seated';
  }
  return 'open';
}

interface FirestoreOrderDoc {
  id: string;
  tableId: string;
  table: string;
  status: OrderStatus;
  dispatchedToWaiter: boolean;
  waiter: string;
  note: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  total: number;
  payLabel: string;
  paymentStatus?: PaymentStatus;
  paymentCollectedBy?: string;
  isAddOn?: boolean;
  parentOrderId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

interface FirestoreTableSessionDoc {
  tableId: string;
  table: string;
  activeOrderId: string;
  orderIds?: string[];
  status: OrderStatus;
  dispatchedToWaiter: boolean;
  waiter: string;
  note: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  total: number;
  payLabel: string;
  paymentStatus?: PaymentStatus;
  paymentCollectedBy?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

interface FirestoreMenuCatalogDoc {
  outOfStockIds: string[];
  updatedAt?: Timestamp | null;
}

interface FirestoreMenuItemsDoc {
  customItems: MenuItem[];
  removedIds: string[];
  updatedAt?: Timestamp | null;
}

interface FirestoreTablesDoc {
  tables: RestaurantTable[];
  updatedAt?: Timestamp | null;
}

interface FirestoreCategoriesDoc {
  categories: MenuCategory[];
  updatedAt?: Timestamp | null;
}

interface FirestoreStaffAccountDoc {
  staffId: string;
  name: string;
  role: StaffRole;
  salt: string;
  passwordHash: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
}

interface KatsuContextValue {
  state: KatsuState;
  hasTableAssigned: boolean;
  tables: RestaurantTable[];
  tablesLoaded: boolean;
  categories: MenuCategory[];
  activeTableConfig: RestaurantTable | null;
  isTableNotFound: boolean;
  isActiveTableOutOfOrder: boolean;
  isActiveTableUnavailable: boolean;
  requestedTableLabel: string | null;
  removedDefaultDishCount: number;
  managerAuthed: boolean;
  managerUsername: string | null;
  managerAuthMode: 'loading' | 'env' | 'claimed' | 'unconfigured' | 'locked';
  managerAuthBusy: boolean;
  kitchenStaff: ActiveStaffSession | null;
  kitchenAuthBusy: boolean;
  kitchenAuthError: string | null;
  waiterStaff: ActiveStaffSession | null;
  waiterAuthBusy: boolean;
  waiterAuthError: string | null;
  staffAccounts: StaffAccount[];
  availableWaiters: string[];
  firestoreLoading: boolean;
  tableSessionLoading: boolean;
  submittingOrder: boolean;
  orderError: string | null;
  loginManager: (username: string, password: string) => Promise<ActionResult>;
  setupManager: (username: string, password: string) => Promise<ActionResult>;
  logoutManager: () => void;
  loginKitchenStaff: (staffId: string, password: string) => Promise<boolean>;
  logoutKitchenStaff: () => void;
  clearKitchenAuthError: () => void;
  loginWaiterStaff: (staffId: string, password: string) => Promise<boolean>;
  logoutWaiterStaff: () => void;
  clearWaiterAuthError: () => void;
  createStaffAccount: (
    staffId: string,
    name: string,
    role: StaffRole,
    password: string
  ) => Promise<ActionResult>;
  resetStaffPassword: (
    staffId: string,
    newPassword: string
  ) => Promise<ActionResult>;
  deleteStaffAccount: (staffId: string) => Promise<void>;
  seedDefaultStaff: () => Promise<number>;
  addCategory: (label: string) => Promise<ActionResult>;
  removeCategory: (categoryId: string) => Promise<ActionResult>;
  addMenuItem: (input: NewMenuItemInput) => Promise<ActionResult>;
  removeMenuItem: (itemId: string) => Promise<void>;
  restoreDefaultMenu: () => Promise<void>;
  addTable: (tableNum: number) => Promise<ActionResult>;
  toggleTableStatus: (tableId: string) => Promise<void>;
  assignTableWaiter: (tableId: string, waiterName: string) => Promise<void>;
  toggleWaiterTable: (waiterName: string, tableId: string) => Promise<void>;
  markTableSeated: (tableId: string) => Promise<void>;
  clearTableOccupancy: (tableId: string) => Promise<ActionResult>;
  removeTable: (tableId: string) => Promise<ActionResult>;
  setActiveTable: (table: string | null, invalidRaw?: string | null) => void;
  adjustCartItem: (itemId: string, delta: number) => void;
  setKitchenNote: (note: string) => void;
  placeOrder: (
    payLabel: string,
    paymentStatus?: PaymentStatus
  ) => Promise<KitchenOrder | null>;
  advanceOrderStatus: (orderId: string) => Promise<void>;
  markOrderDelivered: (orderId: string) => Promise<void>;
  markOrderPaid: (
    orderId: string,
    collectedByOverride?: string
  ) => Promise<ActionResult>;
  toggleDishStock: (itemId: string) => Promise<void>;
  seedSampleOrders: () => Promise<void>;
  clearShiftOrders: () => Promise<void>;
  cartCount: number;
  cartSubtotal: number;
  cartCgst: number;
  cartSgst: number;
  cartTotal: number;
  activeTableOrder: KitchenOrder | null;
  activeTableOrders: KitchenOrder[];
  hasActiveTableSession: boolean;
  canAddToActiveOrder: boolean;
  isTableOrderPending: boolean;
  tableSessionsById: Record<string, KitchenOrder>;
}

const KatsuContext = createContext<KatsuContextValue | null>(null);

function mapOrderDoc(docId: string, data: FirestoreOrderDoc): KitchenOrder {
  const createdMs =
    data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
  const updatedMs =
    data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : createdMs;
  return {
    id: data.id || docId,
    tableId: data.tableId || tableLabelToId(data.table),
    table: data.table,
    status: data.status,
    dispatchedToWaiter: Boolean(data.dispatchedToWaiter),
    createdAt: createdMs,
    updatedAt: updatedMs,
    elapsedLabel: formatElapsed(createdMs, data.status),
    waiter: data.waiter,
    note: data.note || '',
    items: Array.isArray(data.items) ? data.items : [],
    subtotal: Number(data.subtotal) || 0,
    tax: Number(data.tax) || 0,
    total: Number(data.total) || 0,
    payLabel: data.payLabel || 'UPI',
    paymentStatus: data.paymentStatus === 'pending' ? 'pending' : 'paid',
    paymentCollectedBy:
      data.paymentStatus !== 'pending' && typeof data.paymentCollectedBy === 'string'
        ? data.paymentCollectedBy
        : undefined,
    isAddOn: Boolean(data.isAddOn),
    parentOrderId: typeof data.parentOrderId === 'string' ? data.parentOrderId : undefined,
  };
}

function mapSessionToOrder(
  docId: string,
  data: FirestoreTableSessionDoc
): KitchenOrder {
  const createdMs =
    data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
  const updatedMs =
    data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : createdMs;
  const orderIds =
    Array.isArray(data.orderIds) && data.orderIds.length > 0
      ? data.orderIds.filter((id): id is string => typeof id === 'string' && id.length >= 3)
      : [data.activeOrderId];
  return {
    id: data.activeOrderId,
    tableId: data.tableId || docId,
    table: data.table,
    status: data.status,
    dispatchedToWaiter: Boolean(data.dispatchedToWaiter),
    createdAt: createdMs,
    updatedAt: updatedMs,
    elapsedLabel: formatElapsed(createdMs, data.status),
    waiter: data.waiter,
    note: data.note || '',
    items: Array.isArray(data.items) ? data.items : [],
    subtotal: Number(data.subtotal) || 0,
    tax: Number(data.tax) || 0,
    total: Number(data.total) || 0,
    payLabel: data.payLabel || 'UPI',
    paymentStatus: data.paymentStatus === 'pending' ? 'pending' : 'paid',
    paymentCollectedBy:
      data.paymentStatus !== 'pending' && typeof data.paymentCollectedBy === 'string'
        ? data.paymentCollectedBy
        : undefined,
    orderIds,
  };
}

function sanitizeDishSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const stamp = String(Date.now()).slice(-4);
  return `${slug || 'dish'}-${stamp}`;
}

export const KatsuProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const location = useLocation();
  const isStaffRoute = STAFF_PATHS.includes(location.pathname);

  const [managerToken, setManagerToken] = useState<string | null>(null);
  const [managerUsername, setManagerUsername] = useState<string | null>(null);
  const [managerAuthMode, setManagerAuthMode] = useState<
    'loading' | 'env' | 'claimed' | 'unconfigured' | 'locked'
  >('loading');
  const [managerAuthBusy, setManagerAuthBusy] = useState(false);
  const managerAuthed = Boolean(managerToken);
  const [kitchenStaff, setKitchenStaff] = useState<ActiveStaffSession | null>(() =>
    readStoredStaffSession(KITCHEN_STORAGE_KEY)
  );
  const [kitchenAuthBusy, setKitchenAuthBusy] = useState(false);
  const [kitchenAuthError, setKitchenAuthError] = useState<string | null>(null);

  const [waiterStaff, setWaiterStaff] = useState<ActiveStaffSession | null>(() =>
    readStoredStaffSession(WAITER_STORAGE_KEY)
  );
  const [waiterAuthBusy, setWaiterAuthBusy] = useState(false);
  const [waiterAuthError, setWaiterAuthError] = useState<string | null>(null);

  const [firestoreLoading, setFirestoreLoading] = useState(false);
  const [tableSessionLoading, setTableSessionLoading] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const initialTableQuery = useMemo(() => {
    if (typeof window === 'undefined') {
      return { label: null, invalid: false, rawLabel: null } as ParsedTableQuery;
    }
    return parseTableQueryParam(new URLSearchParams(window.location.search).get('table'));
  }, []);

  const [activeTable, setActiveTableState] = useState<string | null>(
    initialTableQuery.label
  );
  const [invalidTableParam, setInvalidTableParam] = useState<string | null>(
    initialTableQuery.invalid ? initialTableQuery.rawLabel : null
  );

  const [cart, setCart] = useState<Record<string, number>>(() => ({ ...INITIAL_CART }));
  const [kitchenNote, setKitchenNote] = useState<string>('');
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);
  const [tableSessionOrder, setTableSessionOrder] = useState<KitchenOrder | null>(null);
  const [sessionOrdersById, setSessionOrdersById] = useState<Record<string, KitchenOrder>>({});
  const [tableSessionsById, setTableSessionsById] = useState<Record<string, KitchenOrder>>({});

  // Menu, Categories & Tables live config docs
  const [outOfStockIds, setOutOfStockIds] = useState<string[] | null>(null);
  const [catalogDocExists, setCatalogDocExists] = useState(false);

  const [customMenuItems, setCustomMenuItems] = useState<MenuItem[]>([]);
  const [removedMenuIds, setRemovedMenuIds] = useState<string[]>([]);
  const [menuItemsDocExists, setMenuItemsDocExists] = useState(false);

  const [tables, setTables] = useState<RestaurantTable[]>(DEFAULT_TABLES);
  const [tablesDocExists, setTablesDocExists] = useState(false);
  const [tablesLoaded, setTablesLoaded] = useState(false);

  const [categories, setCategories] = useState<MenuCategory[]>(DEFAULT_CATEGORIES);
  const [categoriesDocExists, setCategoriesDocExists] = useState(false);

  if (fatalError) {
    throw fatalError;
  }

  // 1. Public Single-Document Listeners (Availability, Custom Menu Items, Floor Tables)
  useEffect(() => {
    const unsubAvailability = onSnapshot(
      doc(db, 'menuCatalog', 'availability'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as FirestoreMenuCatalogDoc;
          setOutOfStockIds(Array.isArray(data.outOfStockIds) ? data.outOfStockIds : []);
          setCatalogDocExists(true);
        } else {
          setOutOfStockIds(null);
          setCatalogDocExists(false);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, 'menuCatalog/availability');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const unsubMenuItems = onSnapshot(
      doc(db, 'menuCatalog', 'menuItems'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as FirestoreMenuItemsDoc;
          setCustomMenuItems(Array.isArray(data.customItems) ? data.customItems : []);
          setRemovedMenuIds(Array.isArray(data.removedIds) ? data.removedIds : []);
          setMenuItemsDocExists(true);
        } else {
          setCustomMenuItems([]);
          setRemovedMenuIds([]);
          setMenuItemsDocExists(false);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, 'menuCatalog/menuItems');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const unsubTables = onSnapshot(
      doc(db, 'menuCatalog', 'tables'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as FirestoreTablesDoc;
          if (Array.isArray(data.tables)) {
            const sorted = [...data.tables]
              .map((t) => ({
                ...t,
                assignedWaiter: typeof t.assignedWaiter === 'string' ? t.assignedWaiter : '',
                seated: Boolean(t.seated),
              }))
              .sort((a, b) => a.number.localeCompare(b.number));
            setTables(sorted);
          } else {
            setTables(DEFAULT_TABLES);
          }
          setTablesDocExists(true);
        } else {
          setTables(DEFAULT_TABLES);
          setTablesDocExists(false);
        }
        setTablesLoaded(true);
      },
      (error) => {
        setTablesLoaded(true);
        try {
          handleFirestoreError(error, OperationType.GET, 'menuCatalog/tables');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const unsubCategories = onSnapshot(
      doc(db, 'menuCatalog', 'categories'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as FirestoreCategoriesDoc;
          if (Array.isArray(data.categories) && data.categories.length > 0) {
            setCategories(data.categories);
          } else {
            setCategories(DEFAULT_CATEGORIES);
          }
          setCategoriesDocExists(true);
        } else {
          setCategories(DEFAULT_CATEGORIES);
          setCategoriesDocExists(false);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, 'menuCatalog/categories');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return () => {
      unsubAvailability();
      unsubMenuItems();
      unsubTables();
      unsubCategories();
    };
  }, []);

  // 2. Single-Document QR Table Session Listener (ONLY when a table QR is active)
  const activeTableId = activeTable ? tableLabelToId(activeTable) : null;
  useEffect(() => {
    if (!activeTableId) {
      setTableSessionOrder(null);
      setTableSessionLoading(false);
      return;
    }

    setTableSessionLoading(true);
    const sessionPath = `tableSessions/${activeTableId}`;
    const unsubTable = onSnapshot(
      doc(db, 'tableSessions', activeTableId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as FirestoreTableSessionDoc;
          setTableSessionOrder(mapSessionToOrder(snap.id, data));
        } else {
          setTableSessionOrder(null);
        }
        setTableSessionLoading(false);
      },
      (error) => {
        setTableSessionLoading(false);
        try {
          handleFirestoreError(error, OperationType.GET, sessionPath);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return () => {
      unsubTable();
    };
  }, [activeTableId]);

  // 2b. Single-Document Order Listeners for ALL orders in the active table's current seating session
  // (Main order + any paid express add-ons; bounded <= 10 docs, zero cross-table list queries)
  const sessionOrderIdsKey = useMemo(() => {
    if (!activeTableId || !tableSessionOrder) return '';
    const ids =
      tableSessionOrder.orderIds && tableSessionOrder.orderIds.length > 0
        ? tableSessionOrder.orderIds
        : [tableSessionOrder.id];
    return Array.from(new Set(ids)).slice(0, 10).join(',');
  }, [activeTableId, tableSessionOrder]);

  useEffect(() => {
    if (!sessionOrderIdsKey) {
      setSessionOrdersById({});
      return;
    }

    const ids = sessionOrderIdsKey.split(',').filter(Boolean);
    setSessionOrdersById((prev) => {
      const next: Record<string, KitchenOrder> = {};
      ids.forEach((id) => {
        if (prev[id]) next[id] = prev[id];
      });
      return next;
    });

    const unsubs = ids.map((orderId) =>
      onSnapshot(
        doc(db, 'orders', orderId),
        (snap) => {
          if (snap.exists()) {
            const mapped = mapOrderDoc(snap.id, snap.data() as FirestoreOrderDoc);
            setSessionOrdersById((prev) => ({ ...prev, [orderId]: mapped }));
          } else {
            setSessionOrdersById((prev) => {
              if (!(orderId in prev)) return prev;
              const next = { ...prev };
              delete next[orderId];
              return next;
            });
          }
        },
        (error) => {
          try {
            handleFirestoreError(error, OperationType.GET, `orders/${orderId}`);
          } catch (wrapped) {
            setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [sessionOrderIdsKey]);

  // 3. Staff & Manager Console Live Listeners (route-scoped so Kitchen & Waiter never collide)
  const hasConsoleAccess =
    (location.pathname === '/manager' && managerAuthed) ||
    (location.pathname === '/kitchen' && kitchenStaff !== null) ||
    (location.pathname === '/waiter' && waiterStaff !== null);
  useEffect(() => {
    if (!isStaffRoute || !hasConsoleAccess) {
      setOrders([]);
      setStaffAccounts([]);
      setFirestoreLoading(false);
      return;
    }

    setFirestoreLoading(true);

    const ordersPath = 'orders';
    const ordersQuery = query(
      collection(db, ordersPath),
      where('status', 'in', ['new', 'prep', 'ready', 'delivered']),
      limit(50)
    );

    const unsubOrders = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const nextOrders: KitchenOrder[] = snapshot.docs.map((snap) =>
          mapOrderDoc(snap.id, snap.data() as FirestoreOrderDoc)
        );

        nextOrders.sort((a, b) => b.createdAt - a.createdAt);
        setOrders(nextOrders);
        setFirestoreLoading(false);
      },
      (error) => {
        setFirestoreLoading(false);
        try {
          handleFirestoreError(error, OperationType.LIST, ordersPath);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    const staffPath = 'staffAccounts';
    const staffQuery = query(
      collection(db, staffPath),
      where('role', 'in', ['waiter', 'kitchen', 'both']),
      limit(50)
    );
    const unsubStaff = onSnapshot(
      staffQuery,
      (snapshot) => {
        const list: StaffAccount[] = snapshot.docs.map((snap) => {
          const data = snap.data() as FirestoreStaffAccountDoc;
          const createdMs =
            data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
          const updatedMs =
            data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : createdMs;
          return {
            staffId: data.staffId || snap.id,
            name: data.name,
            role: data.role,
            createdAt: createdMs,
            updatedAt: updatedMs,
          };
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        setStaffAccounts(list);

        setKitchenStaff((current) => {
          if (!current) return null;
          const stillExists = list.find(
            (s) => s.staffId === current.staffId && (s.role === 'kitchen' || s.role === 'both')
          );
          if (!stillExists) {
            writeStoredStaffSession(KITCHEN_STORAGE_KEY, null);
            return null;
          }
          const refreshed: ActiveStaffSession = {
            staffId: stillExists.staffId,
            name: stillExists.name,
            role: stillExists.role,
          };
          writeStoredStaffSession(KITCHEN_STORAGE_KEY, refreshed);
          return refreshed;
        });

        setWaiterStaff((current) => {
          if (!current) return null;
          const stillExists = list.find(
            (s) => s.staffId === current.staffId && (s.role === 'waiter' || s.role === 'both')
          );
          if (!stillExists) {
            writeStoredStaffSession(WAITER_STORAGE_KEY, null);
            return null;
          }
          const refreshed: ActiveStaffSession = {
            staffId: stillExists.staffId,
            name: stillExists.name,
            role: stillExists.role,
          };
          writeStoredStaffSession(WAITER_STORAGE_KEY, refreshed);
          return refreshed;
        });
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, staffPath);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return () => {
      unsubOrders();
      unsubStaff();
    };
  }, [isStaffRoute, hasConsoleAccess]);

  const activeTableConfig = useMemo(() => {
    if (!activeTable) return null;
    return tables.find((t) => t.label === activeTable) ?? null;
  }, [activeTable, tables]);

  const hasTableAssigned = Boolean(activeTable || invalidTableParam);
  const isTableNotFound = Boolean(
    invalidTableParam || (tablesLoaded && activeTable && !activeTableConfig)
  );
  const isActiveTableOutOfOrder = Boolean(
    tablesLoaded && activeTableConfig && activeTableConfig.status === 'out_of_order'
  );
  const isActiveTableUnavailable = isTableNotFound || isActiveTableOutOfOrder;
  const requestedTableLabel =
    activeTable ?? (invalidTableParam ? `Table ${invalidTableParam}` : null);

  // 4. Live Table Sessions Map (Staff Consoles + Reception Table Selector)
  const shouldSyncTableSessions =
    (isStaffRoute && hasConsoleAccess) ||
    (!isStaffRoute && (!hasTableAssigned || isActiveTableOutOfOrder));

  useEffect(() => {
    if (!shouldSyncTableSessions) {
      setTableSessionsById({});
      return;
    }

    const sessionsPath = 'tableSessions';
    const sessionsQuery = query(
      collection(db, sessionsPath),
      where('status', 'in', ['new', 'prep', 'ready', 'delivered']),
      limit(40)
    );
    const unsubSessions = onSnapshot(
      sessionsQuery,
      (snapshot) => {
        const map: Record<string, KitchenOrder> = {};
        snapshot.docs.forEach((snap) => {
          const data = snap.data() as FirestoreTableSessionDoc;
          map[snap.id] = mapSessionToOrder(snap.id, data);
        });
        setTableSessionsById(map);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, sessionsPath);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return () => {
      unsubSessions();
    };
  }, [shouldSyncTableSessions]);

  const availableWaiters = useMemo(() => {
    const dynamicWaiters = staffAccounts
      .filter((s) => s.role === 'waiter' || s.role === 'both')
      .map((s) => s.name);
    return dynamicWaiters.length > 0 ? dynamicWaiters : WAITERS;
  }, [staffAccounts]);

  const menuItems: MenuItem[] = useMemo(() => {
    const removedSet = new Set(removedMenuIds);
    const outSet = new Set(outOfStockIds ?? []);
    const baseItems = INITIAL_MENU_ITEMS.filter((item) => !removedSet.has(item.id));
    const merged = [...baseItems, ...customMenuItems];
    return merged.map((item) => ({
      ...item,
      inStock: !outSet.has(item.id),
    }));
  }, [customMenuItems, removedMenuIds, outOfStockIds]);

  const removedDefaultDishCount = useMemo(() => {
    const defaultIds = new Set(INITIAL_MENU_ITEMS.map((d) => d.id));
    return removedMenuIds.filter((id) => defaultIds.has(id)).length;
  }, [removedMenuIds]);

  // Prune cart whenever items are marked out of stock or removed from the menu
  useEffect(() => {
    const validInStockIds = new Set(
      menuItems.filter((item) => item.inStock).map((item) => item.id)
    );
    setCart((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const dishId of Object.keys(next)) {
        if (!validInStockIds.has(dishId)) {
          delete next[dishId];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [menuItems]);

  // --- Manager & Staff Auth ---
  const refreshManagerAuthStatus = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (managerToken) {
        headers.Authorization = `Bearer ${managerToken}`;
      }
      const res = await fetch('/api/manager/status', {
        method: 'GET',
        headers,
        cache: 'no-store',
      });
      if (!res.ok) {
        setManagerAuthMode('locked');
        return;
      }
      const data = (await res.json()) as {
        mode?: 'env' | 'claimed' | 'unconfigured' | 'locked';
        authenticated?: boolean;
        username?: string | null;
      };
      setManagerAuthMode(data.mode ?? 'locked');
      if (managerToken && !data.authenticated) {
        setManagerToken(null);
        setManagerUsername(null);
      } else if (data.authenticated && data.username) {
        setManagerUsername(data.username);
      }
    } catch {
      setManagerAuthMode('locked');
    }
  }, [managerToken]);

  useEffect(() => {
    if (location.pathname === '/manager') {
      void refreshManagerAuthStatus();
    }
  }, [location.pathname, refreshManagerAuthStatus]);

  const loginManager = useCallback(
    async (username: string, password: string): Promise<ActionResult> => {
      setManagerAuthBusy(true);
      try {
        const res = await fetch('/api/manager/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: username.trim(), password }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          token?: string;
          username?: string;
          mode?: 'env' | 'claimed';
          code?: string;
          error?: string;
        };
        if (res.status === 503 && data.code === 'not_configured') {
          setManagerAuthMode('locked');
          return {
            ok: false,
            error: data.error || 'Manager login is locked until secrets are configured.',
          };
        }
        if (res.status === 409 && data.code === 'setup_required') {
          setManagerAuthMode('unconfigured');
          return {
            ok: false,
            error: data.error || 'Please set up manager credentials first.',
          };
        }
        if (!res.ok || !data.token) {
          return {
            ok: false,
            error: data.error || 'Invalid manager username or password.',
          };
        }
        setManagerToken(data.token);
        setManagerUsername(data.username ?? username.trim());
        if (data.mode) setManagerAuthMode(data.mode);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach server. Please try again.' };
      } finally {
        setManagerAuthBusy(false);
      }
    },
    []
  );

  const setupManager = useCallback(
    async (username: string, password: string): Promise<ActionResult> => {
      setManagerAuthBusy(true);
      try {
        const res = await fetch('/api/manager/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: username.trim(), password }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          token?: string;
          username?: string;
          mode?: 'claimed';
          error?: string;
        };
        if (res.status === 409) {
          await refreshManagerAuthStatus();
          return {
            ok: false,
            error: data.error || 'Manager credentials are already configured.',
          };
        }
        if (!res.ok || !data.token) {
          return {
            ok: false,
            error: data.error || 'Could not configure manager credentials.',
          };
        }
        setManagerToken(data.token);
        setManagerUsername(data.username ?? username.trim());
        setManagerAuthMode('claimed');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Unable to reach server. Please try again.' };
      } finally {
        setManagerAuthBusy(false);
      }
    },
    [refreshManagerAuthStatus]
  );

  const logoutManager = useCallback(() => {
    const prevToken = managerToken;
    setManagerToken(null);
    setManagerUsername(null);
    if (prevToken) {
      void fetch('/api/manager/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${prevToken}` },
      }).catch(() => undefined);
    }
  }, [managerToken]);

  const authenticateStaffRole = useCallback(
    async (
      rawStaffId: string,
      password: string,
      requiredRole: 'kitchen' | 'waiter'
    ): Promise<boolean> => {
      const setBusy = requiredRole === 'kitchen' ? setKitchenAuthBusy : setWaiterAuthBusy;
      const setErr = requiredRole === 'kitchen' ? setKitchenAuthError : setWaiterAuthError;
      const setSession = requiredRole === 'kitchen' ? setKitchenStaff : setWaiterStaff;
      const storageKey = requiredRole === 'kitchen' ? KITCHEN_STORAGE_KEY : WAITER_STORAGE_KEY;

      const normalized = normalizeStaffId(rawStaffId);
      if (normalized.length < 3 || !password) {
        setErr('Enter a valid Staff ID and password.');
        return false;
      }

      setBusy(true);
      setErr(null);
      const path = `staffAccounts/${normalized}`;

      try {
        const snap = await getDoc(doc(db, 'staffAccounts', normalized));
        if (!snap.exists()) {
          setErr('Invalid Staff ID or password.');
          return false;
        }

        const data = snap.data() as FirestoreStaffAccountDoc;
        const computedHash = await hashStaffPassword(data.salt, password);
        if (!constantTimeHexEqual(computedHash, data.passwordHash)) {
          setErr('Invalid Staff ID or password.');
          return false;
        }

        if (data.role !== 'both' && data.role !== requiredRole) {
          const consoleName = requiredRole === 'kitchen' ? 'Kitchen Display' : 'Waiter Display';
          setErr(`This Staff ID is not assigned to ${consoleName}.`);
          return false;
        }

        const nextSession: ActiveStaffSession = {
          staffId: data.staffId,
          name: data.name,
          role: data.role,
        };
        setSession(nextSession);
        writeStoredStaffSession(storageKey, nextSession);
        return true;
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
        return false;
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const loginKitchenStaff = useCallback(
    (staffId: string, password: string) => authenticateStaffRole(staffId, password, 'kitchen'),
    [authenticateStaffRole]
  );

  const logoutKitchenStaff = useCallback(() => {
    setKitchenStaff(null);
    setKitchenAuthError(null);
    writeStoredStaffSession(KITCHEN_STORAGE_KEY, null);
  }, []);

  const clearKitchenAuthError = useCallback(() => {
    setKitchenAuthError(null);
  }, []);

  const loginWaiterStaff = useCallback(
    (staffId: string, password: string) => authenticateStaffRole(staffId, password, 'waiter'),
    [authenticateStaffRole]
  );

  const logoutWaiterStaff = useCallback(() => {
    setWaiterStaff(null);
    setWaiterAuthError(null);
    writeStoredStaffSession(WAITER_STORAGE_KEY, null);
  }, []);

  const clearWaiterAuthError = useCallback(() => {
    setWaiterAuthError(null);
  }, []);

  // --- Manager Staff CRUD ---
  const createStaffAccount = useCallback(
    async (
      rawStaffId: string,
      rawName: string,
      role: StaffRole,
      password: string
    ): Promise<ActionResult> => {
      if (!managerAuthed) return { ok: false, error: 'Manager access required.' };

      const staffId = normalizeStaffId(rawStaffId);
      const name = rawName.trim().slice(0, 64);
      if (staffId.length < 3) {
        return {
          ok: false,
          error: 'Staff ID must be at least 3 characters (letters, numbers, - or _).',
        };
      }
      if (!name) {
        return { ok: false, error: 'Enter the staff member name.' };
      }
      if (password.length < 4) {
        return { ok: false, error: 'Password must be at least 4 characters.' };
      }
      if (staffAccounts.some((s) => s.staffId === staffId)) {
        return { ok: false, error: `Staff ID "${staffId}" already exists.` };
      }

      const salt = generateSaltHex();
      const passwordHash = await hashStaffPassword(salt, password);
      const path = `staffAccounts/${staffId}`;

      try {
        await setDoc(doc(db, 'staffAccounts', staffId), {
          staffId,
          name,
          role,
          salt,
          passwordHash,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
        return { ok: false, error: 'Could not save staff ID.' };
      }
    },
    [managerAuthed, staffAccounts]
  );

  const resetStaffPassword = useCallback(
    async (staffId: string, newPassword: string): Promise<ActionResult> => {
      if (!managerAuthed) return { ok: false, error: 'Manager access required.' };
      if (newPassword.length < 4) {
        return { ok: false, error: 'New password must be at least 4 characters.' };
      }

      const salt = generateSaltHex();
      const passwordHash = await hashStaffPassword(salt, newPassword);
      const path = `staffAccounts/${staffId}`;

      try {
        await updateDoc(doc(db, 'staffAccounts', staffId), {
          salt,
          passwordHash,
          updatedAt: serverTimestamp(),
        });
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
        return { ok: false, error: 'Could not reset password.' };
      }
    },
    [managerAuthed]
  );

  const deleteStaffAccount = useCallback(
    async (staffId: string) => {
      if (!managerAuthed) return;
      const path = `staffAccounts/${staffId}`;
      try {
        await deleteDoc(doc(db, 'staffAccounts', staffId));
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.DELETE, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    },
    [managerAuthed]
  );

  const seedDefaultStaff = useCallback(async (): Promise<number> => {
    if (!managerAuthed) return 0;

    const existingIds = new Set(staffAccounts.map((s) => s.staffId));
    const starterTeam: { staffId: string; name: string; role: StaffRole }[] = [
      { staffId: 'rohan', name: 'Rohan Kulkarni', role: 'waiter' },
      { staffId: 'ananya', name: 'Ananya Sharma', role: 'waiter' },
      { staffId: 'vikram', name: 'Vikram Nair', role: 'waiter' },
      { staffId: 'chef1', name: 'Kenji Sato (Kitchen)', role: 'kitchen' },
    ];
    const defaults = starterTeam.filter((d) => !existingIds.has(d.staffId));

    if (defaults.length === 0) return 0;

    const batch = writeBatch(db);
    try {
      for (const account of defaults) {
        const salt = generateSaltHex();
        const passwordHash = await hashStaffPassword(salt, 'katsu123');
        batch.set(doc(db, 'staffAccounts', account.staffId), {
          staffId: account.staffId,
          name: account.name,
          role: account.role,
          salt,
          passwordHash,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return defaults.length;
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'staffAccounts');
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
      return 0;
    }
  }, [managerAuthed, staffAccounts]);

  // --- Manager Menu CRUD ---
  const persistMenuConfig = useCallback(
    async (nextCustom: MenuItem[], nextRemoved: string[]) => {
      const path = 'menuCatalog/menuItems';
      const sanitizedCustom = nextCustom.slice(0, 40).map((item) => ({
        id: item.id,
        name: item.name,
        category: item.category,
        managerCategory: item.managerCategory,
        price: item.price,
        veg: item.veg,
        prepMin: item.prepMin,
        mild: item.mild,
        popularity: item.popularity,
        tag: item.tag,
        exploreTag: item.exploreTag,
        meta: item.meta,
        image: item.image,
        description: item.description,
        inStock: true,
      }));
      const sanitizedRemoved = nextRemoved.slice(0, 40);

      if (menuItemsDocExists) {
        await updateDoc(doc(db, 'menuCatalog', 'menuItems'), {
          customItems: sanitizedCustom,
          removedIds: sanitizedRemoved,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'menuCatalog', 'menuItems'), {
          customItems: sanitizedCustom,
          removedIds: sanitizedRemoved,
          updatedAt: serverTimestamp(),
        });
      }
      return path;
    },
    [menuItemsDocExists]
  );

  // --- Manager Categories CRUD ---
  const persistCategoriesConfig = useCallback(
    async (nextCategories: MenuCategory[]) => {
      const sanitized = nextCategories.slice(0, 25).map((cat) => ({
        id: cat.id,
        label: cat.label,
      }));
      if (categoriesDocExists) {
        await updateDoc(doc(db, 'menuCatalog', 'categories'), {
          categories: sanitized,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'menuCatalog', 'categories'), {
          categories: sanitized,
          updatedAt: serverTimestamp(),
        });
      }
    },
    [categoriesDocExists]
  );

  const addCategory = useCallback(
    async (rawLabel: string): Promise<ActionResult> => {
      if (!managerAuthed) return { ok: false, error: 'Manager access required.' };
      const label = rawLabel.trim().slice(0, 40);
      if (!label) return { ok: false, error: 'Enter a category name.' };
      if (categories.length >= 25) {
        return { ok: false, error: 'Maximum of 25 menu categories reached.' };
      }
      const slug = label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32);
      if (slug.length < 2) {
        return { ok: false, error: 'Category name must contain at least 2 letters or digits.' };
      }
      if (
        categories.some(
          (c) => c.id === slug || c.label.toLowerCase() === label.toLowerCase()
        )
      ) {
        return { ok: false, error: `Category "${label}" already exists.` };
      }

      try {
        await persistCategoriesConfig([...categories, { id: slug, label }]);
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, 'menuCatalog/categories');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
        return { ok: false, error: 'Could not add category.' };
      }
    },
    [categories, managerAuthed, persistCategoriesConfig]
  );

  const removeCategory = useCallback(
    async (categoryId: string): Promise<ActionResult> => {
      if (!managerAuthed) return { ok: false, error: 'Manager access required.' };
      if (categories.length <= 1) {
        return { ok: false, error: 'Keep at least one category on the menu.' };
      }
      const target = categories.find((c) => c.id === categoryId);
      if (!target) return { ok: false, error: 'Category not found.' };

      const assignedCount = menuItems.filter((item) => item.category === categoryId).length;
      if (assignedCount > 0) {
        return {
          ok: false,
          error: `Cannot remove "${target.label}" while ${assignedCount} ${assignedCount === 1 ? 'dish belongs' : 'dishes belong'} to it. Remove those dishes first.`,
        };
      }

      try {
        await persistCategoriesConfig(categories.filter((c) => c.id !== categoryId));
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, 'menuCatalog/categories');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
        return { ok: false, error: 'Could not remove category.' };
      }
    },
    [categories, managerAuthed, menuItems, persistCategoriesConfig]
  );

  const addMenuItem = useCallback(
    async (input: NewMenuItemInput): Promise<ActionResult> => {
      if (!managerAuthed) return { ok: false, error: 'Manager access required.' };

      const name = input.name.trim().slice(0, 80);
      const description = input.description.trim().slice(0, 240);
      const price = Math.round(Number(input.price));
      const prepMin = Math.max(1, Math.min(120, Math.round(Number(input.prepMin) || 10)));
      const tag = (input.tag.trim() || (input.veg ? 'Veg Special' : 'House Special')).slice(0, 40);
      const categoryObj = categories.find((c) => c.id === input.category) ?? categories[0];
      if (!categoryObj) {
        return { ok: false, error: 'Select a valid menu category.' };
      }

      if (!name) return { ok: false, error: 'Enter a dish name.' };
      if (!description) return { ok: false, error: 'Enter a short description for the dish.' };
      if (!Number.isFinite(price) || price < 1 || price > 20000) {
        return { ok: false, error: 'Enter a valid price between ₹1 and ₹20,000.' };
      }
      if (customMenuItems.length >= 40) {
        return { ok: false, error: 'Maximum of 40 custom menu items reached.' };
      }

      const fallbackPreset =
        DISH_PHOTO_PRESETS.find((p) => p.category === categoryObj.id)?.image ??
        DISH_PHOTO_PRESETS[0].image;
      let resolvedImage = (input.image.trim() || fallbackPreset).slice(0, 300);

      if (input.image.startsWith('data:image/')) {
        if (input.image.length > 65_000) {
          return {
            ok: false,
            error: 'Dish photo is too large. Please try another photo.',
          };
        }
        const photoId = `photo-${Date.now()}-${Math.floor(1000 + Math.random() * 8999)}`;
        try {
          await setDoc(doc(db, 'dishPhotos', photoId), {
            id: photoId,
            dataUrl: input.image,
            createdAt: serverTimestamp(),
          });
          primeDishPhotoCache(photoId, input.image);
          resolvedImage = `${FIRESTORE_PHOTO_PREFIX}${photoId}`;
        } catch (error) {
          try {
            handleFirestoreError(error, OperationType.CREATE, `dishPhotos/${photoId}`);
          } catch (wrapped) {
            setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
          return { ok: false, error: 'Could not save uploaded dish photo.' };
        }
      }

      const newItem: MenuItem = {
        id: sanitizeDishSlug(name),
        name,
        category: categoryObj.id,
        managerCategory: categoryObj.label.slice(0, 40),
        price,
        veg: input.veg,
        prepMin,
        mild: input.mild,
        popularity: Math.min(200, menuItems.length + 1),
        tag,
        exploreTag: `${tag} · ${prepMin} min`.slice(0, 60),
        meta: `Freshly prepared · ~${prepMin} min`.slice(0, 80),
        image: resolvedImage,
        description,
        inStock: true,
      };

      try {
        await persistMenuConfig([...customMenuItems, newItem], removedMenuIds);
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, 'menuCatalog/menuItems');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
        return { ok: false, error: 'Could not add menu item.' };
      }
    },
    [categories, customMenuItems, managerAuthed, menuItems.length, persistMenuConfig, removedMenuIds]
  );

  const removeMenuItem = useCallback(
    async (itemId: string) => {
      if (!managerAuthed) return;
      const isDefault = INITIAL_MENU_ITEMS.some((d) => d.id === itemId);
      const removedCustom = customMenuItems.find((d) => d.id === itemId);
      const nextCustom = customMenuItems.filter((d) => d.id !== itemId);
      const nextRemoved = isDefault
        ? Array.from(new Set([...removedMenuIds, itemId]))
        : removedMenuIds;

      try {
        await persistMenuConfig(nextCustom, nextRemoved);
        if (removedCustom && removedCustom.image.startsWith(FIRESTORE_PHOTO_PREFIX)) {
          const photoId = removedCustom.image.slice(FIRESTORE_PHOTO_PREFIX.length);
          if (photoId) {
            await deleteDoc(doc(db, 'dishPhotos', photoId)).catch(() => {});
          }
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, 'menuCatalog/menuItems');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    },
    [customMenuItems, managerAuthed, persistMenuConfig, removedMenuIds]
  );

  const restoreDefaultMenu = useCallback(async () => {
    if (!managerAuthed) return;
    try {
      await persistMenuConfig(customMenuItems, []);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'menuCatalog/menuItems');
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  }, [customMenuItems, managerAuthed, persistMenuConfig]);

  // --- Manager Floor Tables CRUD ---
  const persistTablesConfig = useCallback(
    async (nextTables: RestaurantTable[]) => {
      const sorted = [...nextTables]
        .slice(0, 40)
        .sort((a, b) => a.number.localeCompare(b.number))
        .map((t) => ({
          id: t.id,
          number: t.number,
          label: t.label,
          status: t.status,
          assignedWaiter: (t.assignedWaiter ?? '').trim().slice(0, 64),
          seated: Boolean(t.seated),
        }));

      if (tablesDocExists) {
        await updateDoc(doc(db, 'menuCatalog', 'tables'), {
          tables: sorted,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'menuCatalog', 'tables'), {
          tables: sorted,
          updatedAt: serverTimestamp(),
        });
      }
    },
    [tablesDocExists]
  );

  const addTable = useCallback(
    async (rawTableNum: number): Promise<ActionResult> => {
      if (!managerAuthed) return { ok: false, error: 'Manager access required.' };
      const numInt = Math.round(rawTableNum);
      if (!Number.isFinite(numInt) || numInt < 1 || numInt > 99) {
        return { ok: false, error: 'Enter a table number between 1 and 99.' };
      }
      if (tables.length >= 40) {
        return { ok: false, error: 'Maximum of 40 tables reached.' };
      }
      const numStr = String(numInt).padStart(2, '0');
      const id = `table-${numStr}`;
      if (tables.some((t) => t.id === id)) {
        return { ok: false, error: `Table ${numStr} already exists.` };
      }

      const nextTable: RestaurantTable = {
        id,
        number: numStr,
        label: `Table ${numStr}`,
        status: 'active',
        assignedWaiter: '',
        seated: false,
      };

      try {
        await persistTablesConfig([...tables, nextTable]);
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, 'menuCatalog/tables');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
        return { ok: false, error: 'Could not add table.' };
      }
    },
    [managerAuthed, persistTablesConfig, tables]
  );

  const toggleTableStatus = useCallback(
    async (tableId: string) => {
      if (!managerAuthed) return;
      const nextTables: RestaurantTable[] = tables.map((t) =>
        t.id === tableId
          ? { ...t, status: t.status === 'active' ? 'out_of_order' : 'active' }
          : t
      );
      try {
        await persistTablesConfig(nextTables);
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, 'menuCatalog/tables');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    },
    [managerAuthed, persistTablesConfig, tables]
  );

  const assignTableWaiter = useCallback(
    async (tableId: string, rawWaiterName: string) => {
      if (!managerAuthed) return;
      const safeWaiter = rawWaiterName.trim().slice(0, 64);
      const nextTables: RestaurantTable[] = tables.map((t) =>
        t.id === tableId ? { ...t, assignedWaiter: safeWaiter } : t
      );
      try {
        await persistTablesConfig(nextTables);

        // If this table currently has active undelivered order(s), re-route them to the newly assigned waiter
        const pendingForTable = orders.filter(
          (o) => o.tableId === tableId && o.status !== 'delivered'
        );
        const activeSession = tableSessionsById[tableId];
        if (safeWaiter && (pendingForTable.length > 0 || (activeSession && activeSession.status !== 'delivered'))) {
          const batch = writeBatch(db);
          const updatedOrderIds = new Set<string>();
          pendingForTable.forEach((ord) => {
            updatedOrderIds.add(ord.id);
            batch.update(doc(db, 'orders', ord.id), {
              waiter: safeWaiter,
              updatedAt: serverTimestamp(),
            });
          });
          if (activeSession && activeSession.status !== 'delivered' && !updatedOrderIds.has(activeSession.id)) {
            batch.update(doc(db, 'orders', activeSession.id), {
              waiter: safeWaiter,
              updatedAt: serverTimestamp(),
            });
          }
          if (activeSession) {
            batch.update(doc(db, 'tableSessions', tableId), {
              waiter: safeWaiter,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, 'menuCatalog/tables');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    },
    [managerAuthed, orders, persistTablesConfig, tableSessionsById, tables]
  );

  const toggleWaiterTable = useCallback(
    async (waiterName: string, tableId: string) => {
      if (!managerAuthed) return;
      const target = tables.find((t) => t.id === tableId);
      if (!target) return;
      const nextWaiter = target.assignedWaiter === waiterName ? '' : waiterName;
      await assignTableWaiter(tableId, nextWaiter);
    },
    [assignTableWaiter, managerAuthed, tables]
  );

  const markTableSeated = useCallback(
    async (tableId: string) => {
      if (!waiterStaff && !managerAuthed) return;
      const target = tables.find((t) => t.id === tableId);
      if (!target || target.status === 'out_of_order' || target.seated) return;
      const nextTables: RestaurantTable[] = tables.map((t) =>
        t.id === tableId ? { ...t, seated: true } : t
      );
      try {
        await persistTablesConfig(nextTables);
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, 'menuCatalog/tables');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    },
    [managerAuthed, persistTablesConfig, tables, waiterStaff]
  );

  const clearTableOccupancy = useCallback(
    async (tableId: string): Promise<ActionResult> => {
      if (!waiterStaff && !managerAuthed) {
        return { ok: false, error: 'Staff access required.' };
      }
      const target = tables.find((t) => t.id === tableId);
      const tableLabel = target?.label ?? tableId;
      const pendingOrders = orders.filter(
        (o) => o.tableId === tableId && o.status !== 'delivered'
      );
      const activeSession = tableSessionsById[tableId];
      if (
        pendingOrders.length > 0 ||
        (activeSession && activeSession.status !== 'delivered')
      ) {
        return {
          ok: false,
          error: `${tableLabel} still has active order(s) in kitchen or at pass. Mark them delivered first.`,
        };
      }

      const unpaidCodOrders = orders.filter(
        (o) => o.tableId === tableId && o.paymentStatus === 'pending'
      );
      if (unpaidCodOrders.length > 0) {
        const unpaidTotal = unpaidCodOrders.reduce((sum, o) => sum + o.total, 0);
        return {
          ok: false,
          error: `${tableLabel} has ₹${unpaidTotal.toLocaleString('en-IN')} unpaid COD (${unpaidCodOrders.length} ${unpaidCodOrders.length === 1 ? 'order' : 'orders'}). Mark cash collected before clearing the table.`,
        };
      }

      try {
        if (activeSession) {
          await deleteDoc(doc(db, 'tableSessions', tableId));
        }
        if (target?.seated) {
          const nextTables: RestaurantTable[] = tables.map((t) =>
            t.id === tableId ? { ...t, seated: false } : t
          );
          await persistTablesConfig(nextTables);
        }
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.DELETE, `tableSessions/${tableId}`);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
        return { ok: false, error: `Could not clear ${tableLabel}.` };
      }
    },
    [managerAuthed, orders, persistTablesConfig, tableSessionsById, tables, waiterStaff]
  );

  const removeTable = useCallback(
    async (tableId: string): Promise<ActionResult> => {
      if (!managerAuthed) return { ok: false, error: 'Manager access required.' };
      const activeSession = tableSessionsById[tableId];
      const target = tables.find((t) => t.id === tableId);
      if (activeSession || target?.seated) {
        return {
          ok: false,
          error: `${target?.label ?? tableId} is currently occupied. Clear the table before removing it.`,
        };
      }
      const nextTables = tables.filter((t) => t.id !== tableId);
      try {
        await persistTablesConfig(nextTables);
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, 'menuCatalog/tables');
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
        return { ok: false, error: 'Could not remove table.' };
      }
    },
    [managerAuthed, persistTablesConfig, tableSessionsById, tables]
  );

  // --- Customer Cart & Ordering ---
  const setActiveTable = useCallback(
    (table: string | null, invalidRaw?: string | null) => {
      if (invalidRaw) {
        setActiveTableState(null);
        setInvalidTableParam(invalidRaw);
      } else {
        setActiveTableState(table ? normalizeTableLabel(table) : null);
        setInvalidTableParam(null);
      }
      setOrderError(null);
    },
    []
  );

  const adjustCartItem = useCallback(
    (itemId: string, delta: number) => {
      if (!activeTable || isActiveTableUnavailable) return;
      const dish = menuItems.find((m) => m.id === itemId);
      if (!dish) return;
      if (delta > 0 && !dish.inStock) return;
      setCart((prev) => {
        const current = prev[itemId] || 0;
        const nextQty = Math.max(0, Math.min(20, current + delta));
        const nextCart = { ...prev };
        if (nextQty === 0) {
          delete nextCart[itemId];
        } else {
          nextCart[itemId] = nextQty;
        }
        return nextCart;
      });
    },
    [activeTable, isActiveTableUnavailable, menuItems]
  );

  const cartStats = useMemo(() => {
    let count = 0;
    let subtotal = 0;
    Object.entries(cart).forEach(([id, qty]) => {
      if (qty > 0) {
        const item = menuItems.find((m) => m.id === id);
        if (item) {
          count += qty;
          subtotal += item.price * qty;
        }
      }
    });
    const cgst = Math.floor(subtotal * 0.025);
    const sgst = Math.ceil(subtotal * 0.025);
    const total = subtotal + cgst + sgst;
    return { count, subtotal, cgst, sgst, total };
  }, [cart, menuItems]);

  const activeTableOrders = useMemo(() => {
    if (!activeTable || !tableSessionOrder) return [];
    const ids =
      tableSessionOrder.orderIds && tableSessionOrder.orderIds.length > 0
        ? tableSessionOrder.orderIds
        : [tableSessionOrder.id];
    const resolved: KitchenOrder[] = [];
    ids.forEach((id) => {
      if (sessionOrdersById[id]) {
        resolved.push(sessionOrdersById[id]);
      } else if (id === tableSessionOrder.id) {
        resolved.push(tableSessionOrder);
      }
    });
    return resolved;
  }, [activeTable, sessionOrdersById, tableSessionOrder]);

  const activeTableOrder = useMemo(() => {
    if (!activeTable || !tableSessionOrder) return null;
    const pending = activeTableOrders.find((o) => o.status !== 'delivered');
    if (pending) return pending;
    return activeTableOrders[activeTableOrders.length - 1] ?? tableSessionOrder;
  }, [activeTable, activeTableOrders, tableSessionOrder]);

  const isTableOrderPending = Boolean(
    activeTable &&
      (activeTableOrders.length > 0
        ? activeTableOrders.some((o) => o.status !== 'delivered')
        : tableSessionOrder && tableSessionOrder.status !== 'delivered')
  );

  const hasActiveTableSession = Boolean(activeTable && tableSessionOrder);
  const canAddToActiveOrder = Boolean(
    activeTable &&
      !isActiveTableUnavailable &&
      tableSessionOrder &&
      (tableSessionOrder.orderIds?.length ?? 1) < 10
  );

  const placeOrder = useCallback(
    async (
      payLabel: string,
      paymentStatus: PaymentStatus = 'paid'
    ): Promise<KitchenOrder | null> => {
      setOrderError(null);

      if (!activeTable) {
        setOrderError('Select your table or scan a table QR code before ordering.');
        return null;
      }

      if (isActiveTableUnavailable) {
        setOrderError(`${activeTable} is currently out of order. Please choose another table.`);
        return null;
      }

      const existingSession = tableSessionOrder;
      const existingOrderIds = existingSession
        ? existingSession.orderIds && existingSession.orderIds.length > 0
          ? existingSession.orderIds
          : [existingSession.id]
        : [];

      if (existingOrderIds.length >= 10) {
        setOrderError(
          'Maximum of 10 orders per seating reached. Ask your waiter to clear the table.'
        );
        return null;
      }

      const activeItems: OrderItem[] = [];
      let subtotal = 0;
      Object.entries(cart).forEach(([id, qty]) => {
        if (qty > 0 && activeItems.length < 10) {
          const dish = menuItems.find((m) => m.id === id);
          if (dish) {
            const safeQty = Math.max(1, Math.min(20, Math.round(qty)));
            activeItems.push({
              itemId: dish.id,
              name: dish.name.slice(0, 100),
              qty: safeQty,
              price: dish.price,
            });
            subtotal += dish.price * safeQty;
          }
        }
      });

      if (activeItems.length === 0) return null;

      const isAddOn = Boolean(existingSession);
      const parentOrderId = existingOrderIds[0];
      const tax = Math.floor(subtotal * 0.025) + Math.ceil(subtotal * 0.025);
      const total = subtotal + tax;
      const suffix = String(Math.floor(400 + (Date.now() % 599)));
      const ticketId = `KT-${suffix}-${String(Math.floor(10 + Math.random() * 89))}`;
      const safeTable = normalizeTableLabel(activeTable);
      const safeTableId = tableLabelToId(safeTable);
      const tableNumInt = parseInt(tableLabelToNumber(safeTable), 10);
      const tableRecord = tables.find((t) => t.id === safeTableId);
      const waiterPool = availableWaiters.length > 0 ? availableWaiters : WAITERS;
      const assignedWaiter =
        (tableRecord?.assignedWaiter && tableRecord.assignedWaiter.trim()) ||
        (existingSession?.waiter && existingSession.waiter.trim()) ||
        waiterPool[tableNumInt % waiterPool.length] ||
        'Rohan Kulkarni';
      const safeNote = kitchenNote.trim().slice(0, 200);
      const safePayLabel = (payLabel.trim() || 'UPI').slice(0, 40);
      const safePaymentStatus: PaymentStatus =
        paymentStatus === 'pending' ? 'pending' : 'paid';
      const nextOrderIds = [...existingOrderIds, ticketId].slice(0, 10);

      setSubmittingOrder(true);
      const path = `orders/${ticketId} + tableSessions/${safeTableId}`;
      try {
        const batch = writeBatch(db);
        const orderPayload: Record<string, unknown> = {
          id: ticketId,
          tableId: safeTableId,
          table: safeTable,
          status: 'new',
          dispatchedToWaiter: false,
          waiter: assignedWaiter,
          note: safeNote,
          items: activeItems,
          subtotal,
          tax,
          total,
          payLabel: safePayLabel,
          paymentStatus: safePaymentStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (isAddOn && parentOrderId) {
          orderPayload.isAddOn = true;
          orderPayload.parentOrderId = parentOrderId;
        }
        batch.set(doc(db, 'orders', ticketId), orderPayload);

        if (!existingSession) {
          batch.set(doc(db, 'tableSessions', safeTableId), {
            tableId: safeTableId,
            table: safeTable,
            activeOrderId: ticketId,
            orderIds: [ticketId],
            status: 'new',
            dispatchedToWaiter: false,
            waiter: assignedWaiter,
            note: safeNote,
            items: activeItems,
            subtotal,
            tax,
            total,
            payLabel: safePayLabel,
            paymentStatus: safePaymentStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (existingSession.status === 'delivered') {
          batch.update(doc(db, 'tableSessions', safeTableId), {
            activeOrderId: ticketId,
            orderIds: nextOrderIds,
            status: 'new',
            dispatchedToWaiter: false,
            waiter: assignedWaiter,
            note: safeNote,
            items: activeItems,
            subtotal,
            tax,
            total,
            payLabel: safePayLabel,
            paymentStatus: safePaymentStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          // Primary order is still cooking/ready — link this express add-on cleanly
          batch.update(doc(db, 'tableSessions', safeTableId), {
            orderIds: nextOrderIds,
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();

        setCart({});
        setKitchenNote('');

        const nowMs = Date.now();
        return {
          id: ticketId,
          tableId: safeTableId,
          table: safeTable,
          status: 'new',
          dispatchedToWaiter: false,
          createdAt: nowMs,
          updatedAt: nowMs,
          elapsedLabel: 'Just now',
          waiter: assignedWaiter,
          note: safeNote,
          items: activeItems,
          subtotal,
          tax,
          total,
          payLabel: safePayLabel,
          paymentStatus: safePaymentStatus,
          isAddOn,
          parentOrderId,
        };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
        return null;
      } finally {
        setSubmittingOrder(false);
      }
    },
    [
      activeTable,
      availableWaiters,
      cart,
      isActiveTableUnavailable,
      kitchenNote,
      menuItems,
      tableSessionOrder,
      tables,
    ]
  );

  // --- Staff Order Actions ---
  const advanceOrderStatus = useCallback(
    async (orderId: string) => {
      if (!kitchenStaff && !managerAuthed) return;
      const order = orders.find((o) => o.id === orderId);
      if (!order) return;
      const nextStatus: OrderStatus | null =
        order.status === 'new' ? 'prep' : order.status === 'prep' ? 'ready' : null;
      if (!nextStatus) return;

      const path = `orders/${orderId}`;
      try {
        const batch = writeBatch(db);
        const orderUpdate =
          nextStatus === 'ready'
            ? {
                status: 'ready' as const,
                dispatchedToWaiter: true,
                updatedAt: serverTimestamp(),
              }
            : {
                status: 'prep' as const,
                updatedAt: serverTimestamp(),
              };

        batch.update(doc(db, 'orders', orderId), orderUpdate);

        const matchingSession = tableSessionsById[order.tableId];
        if (matchingSession) {
          if (matchingSession.id === orderId) {
            batch.update(doc(db, 'tableSessions', order.tableId), orderUpdate);
          } else if (nextStatus === 'ready' && matchingSession.status !== 'ready') {
            // Promote newly ready express add-on so table floor status highlights Ready!
            const promotedPayload: Record<string, unknown> = {
              activeOrderId: order.id,
              status: 'ready',
              dispatchedToWaiter: true,
              waiter: order.waiter,
              note: order.note,
              items: order.items,
              subtotal: order.subtotal,
              tax: order.tax,
              total: order.total,
              payLabel: order.payLabel,
              paymentStatus: order.paymentStatus ?? 'paid',
              updatedAt: serverTimestamp(),
            };
            if (order.paymentCollectedBy) {
              promotedPayload.paymentCollectedBy = order.paymentCollectedBy;
            }
            batch.update(doc(db, 'tableSessions', order.tableId), promotedPayload);
          }
        }

        await batch.commit();
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    },
    [kitchenStaff, managerAuthed, orders, tableSessionsById]
  );

  const markOrderDelivered = useCallback(
    async (orderId: string) => {
      if (!waiterStaff && !managerAuthed) return;
      const order = orders.find((o) => o.id === orderId);
      if (!order || order.status !== 'ready') return;
      const path = `orders/${orderId}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'orders', orderId), {
          status: 'delivered',
          dispatchedToWaiter: true,
          updatedAt: serverTimestamp(),
        });

        const matchingSession = tableSessionsById[order.tableId];
        if (matchingSession && matchingSession.id === orderId) {
          // If this table still has another pending order (e.g. main course still cooking after add-on delivered),
          // promote that remaining pending order on the tableSession; otherwise keep session as 'delivered' (Dining).
          const remainingPending = orders
            .filter((o) => o.tableId === order.tableId && o.id !== orderId && o.status !== 'delivered')
            .sort((a, b) => {
              const rank = { ready: 0, prep: 1, new: 2, delivered: 3 };
              return rank[a.status] - rank[b.status];
            });
          const nextActive = remainingPending[0];

          if (nextActive) {
            const nextPayload: Record<string, unknown> = {
              activeOrderId: nextActive.id,
              status: nextActive.status,
              dispatchedToWaiter: nextActive.dispatchedToWaiter,
              waiter: nextActive.waiter,
              note: nextActive.note,
              items: nextActive.items,
              subtotal: nextActive.subtotal,
              tax: nextActive.tax,
              total: nextActive.total,
              payLabel: nextActive.payLabel,
              paymentStatus: nextActive.paymentStatus ?? 'paid',
              updatedAt: serverTimestamp(),
            };
            if (nextActive.paymentCollectedBy) {
              nextPayload.paymentCollectedBy = nextActive.paymentCollectedBy;
            }
            batch.update(doc(db, 'tableSessions', order.tableId), nextPayload);
          } else {
            batch.update(doc(db, 'tableSessions', order.tableId), {
              status: 'delivered',
              dispatchedToWaiter: true,
              updatedAt: serverTimestamp(),
            });
          }
        }

        await batch.commit();
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    },
    [managerAuthed, orders, tableSessionsById, waiterStaff]
  );

  const markOrderPaid = useCallback(
    async (
      orderId: string,
      collectedByOverride?: string
    ): Promise<ActionResult> => {
      if (!waiterStaff && !managerAuthed) {
        return { ok: false, error: 'Waiter or Manager sign-in required.' };
      }
      const order = orders.find((o) => o.id === orderId);
      if (!order) {
        return { ok: false, error: 'Order not found.' };
      }
      if (order.paymentStatus !== 'pending') {
        return { ok: true };
      }

      const collector = (
        collectedByOverride ||
        waiterStaff?.name ||
        managerUsername ||
        'Manager'
      )
        .trim()
        .slice(0, 64);
      const paidUpdate = {
        paymentStatus: 'paid' as const,
        paymentCollectedBy: collector || 'Staff',
        payLabel: 'COD · Paid (Cash)',
        updatedAt: serverTimestamp(),
      };
      const path = `orders/${orderId}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'orders', orderId), paidUpdate);

        const matchingSession = tableSessionsById[order.tableId];
        if (
          matchingSession &&
          matchingSession.id === orderId &&
          matchingSession.paymentStatus === 'pending'
        ) {
          batch.update(doc(db, 'tableSessions', order.tableId), paidUpdate);
        }

        await batch.commit();
        return { ok: true };
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.UPDATE, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
        return { ok: false, error: 'Could not update payment status.' };
      }
    },
    [managerAuthed, managerUsername, orders, tableSessionsById, waiterStaff]
  );

  const toggleDishStock = useCallback(
    async (dishId: string) => {
      if (!managerAuthed) return;
      const dish = menuItems.find((m) => m.id === dishId);
      if (!dish) return;

      const currentOut = new Set(
        menuItems.filter((m) => !m.inStock).map((m) => m.id)
      );
      if (dish.inStock) {
        currentOut.add(dishId);
      } else {
        currentOut.delete(dishId);
      }
      const nextOutIds = Array.from(currentOut).slice(0, 40);
      const path = 'menuCatalog/availability';

      try {
        if (catalogDocExists) {
          await updateDoc(doc(db, 'menuCatalog', 'availability'), {
            outOfStockIds: nextOutIds,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'menuCatalog', 'availability'), {
            outOfStockIds: nextOutIds,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.WRITE, path);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    },
    [catalogDocExists, managerAuthed, menuItems]
  );

  const seedSampleOrders = useCallback(async () => {
    if (!managerAuthed && !kitchenStaff) return;

    const stamp = String(Date.now()).slice(-3);
    const w0 = availableWaiters[0] || 'Rohan Kulkarni';
    const w1 = availableWaiters[1] || availableWaiters[0] || 'Ananya Sharma';
    const w2 = availableWaiters[2] || availableWaiters[0] || 'Vikram Nair';

    const activeFloorTables = tables.filter((t) => t.status === 'active');
    const tA = activeFloorTables[2] ?? activeFloorTables[0];
    const tB = activeFloorTables[7] ?? activeFloorTables[1];
    const tC = activeFloorTables[10] ?? activeFloorTables[2];

    const candidates = [
      tA && {
        id: `KT-${stamp}1`,
        tableId: tA.id,
        table: tA.label,
        waiter: (tA.assignedWaiter && tA.assignedWaiter.trim()) || w1,
        note: '',
        items: [
          { itemId: 'katsu-curry', qty: 2, name: 'Golden Katsu Curry Bowl', price: 520 },
          { itemId: 'gyoza-sides', qty: 1, name: 'Crispy Pork & Chive Gyoza', price: 320 },
        ],
        subtotal: 1360,
        tax: 68,
        total: 1428,
        payLabel: 'PhonePe UPI',
      },
      tB && {
        id: `KT-${stamp}2`,
        tableId: tB.id,
        table: tB.label,
        waiter: (tB.assignedWaiter && tB.assignedWaiter.trim()) || w0,
        note: 'Extra tonkatsu sauce on the side',
        items: [
          { itemId: 'rosu-katsu', qty: 1, name: 'Signature Rosu Katsu', price: 480 },
          { itemId: 'katsu-sando', qty: 1, name: 'Shokupan Katsu Sando', price: 390 },
          { itemId: 'matcha-yuzu', qty: 1, name: 'Iced Matcha Yuzu Spritz', price: 220 },
        ],
        subtotal: 1090,
        tax: 55,
        total: 1145,
        payLabel: 'GPay UPI',
      },
      tC && {
        id: `KT-${stamp}3`,
        tableId: tC.id,
        table: tC.label,
        waiter: (tC.assignedWaiter && tC.assignedWaiter.trim()) || w2,
        note: 'No spice on tofu',
        items: [
          { itemId: 'tofu-katsu', qty: 1, name: 'Sesame Miso Tofu Katsu', price: 410 },
          { itemId: 'matcha-yuzu', qty: 2, name: 'Iced Matcha Yuzu Spritz', price: 220 },
        ],
        subtotal: 850,
        tax: 43,
        total: 893,
        payLabel: 'Visa •8910',
      },
    ].filter((s): s is NonNullable<typeof s> => Boolean(s));

    const seenTableIds = new Set<string>();
    const samples = candidates.filter((sample) => {
      if (seenTableIds.has(sample.tableId)) return false;
      seenTableIds.add(sample.tableId);
      const existingSession = tableSessionsById[sample.tableId];
      return !existingSession || existingSession.status === 'delivered';
    });

    if (samples.length === 0) return;

    const batch = writeBatch(db);
    try {
      samples.forEach((sample) => {
        batch.set(doc(db, 'orders', sample.id), {
          ...sample,
          status: 'new',
          dispatchedToWaiter: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'tableSessions', sample.tableId), {
          tableId: sample.tableId,
          table: sample.table,
          activeOrderId: sample.id,
          orderIds: [sample.id],
          status: 'new',
          dispatchedToWaiter: false,
          waiter: sample.waiter,
          note: sample.note,
          items: sample.items,
          subtotal: sample.subtotal,
          tax: sample.tax,
          total: sample.total,
          payLabel: sample.payLabel,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'orders');
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  }, [availableWaiters, kitchenStaff, managerAuthed, tableSessionsById, tables]);

  const clearShiftOrders = useCallback(async () => {
    if (!managerAuthed) return;
    const sessionIds = Object.keys(tableSessionsById);
    if (orders.length === 0 && sessionIds.length === 0 && !catalogDocExists) return;

    const batch = writeBatch(db);
    try {
      orders.forEach((o) => {
        batch.delete(doc(db, 'orders', o.id));
      });
      sessionIds.forEach((tableId) => {
        batch.delete(doc(db, 'tableSessions', tableId));
      });
      if (catalogDocExists) {
        batch.delete(doc(db, 'menuCatalog', 'availability'));
      }
      await batch.commit();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, 'orders');
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  }, [catalogDocExists, managerAuthed, orders, tableSessionsById]);

  const state: KatsuState = useMemo(
    () => ({
      activeTable,
      cart,
      kitchenNote,
      menuItems,
      orders,
    }),
    [activeTable, cart, kitchenNote, menuItems, orders]
  );

  const value: KatsuContextValue = {
    state,
    hasTableAssigned,
    tables,
    tablesLoaded,
    categories,
    activeTableConfig,
    isTableNotFound,
    isActiveTableOutOfOrder,
    isActiveTableUnavailable,
    requestedTableLabel,
    removedDefaultDishCount,
    managerAuthed,
    managerUsername,
    managerAuthMode,
    managerAuthBusy,
    kitchenStaff,
    kitchenAuthBusy,
    kitchenAuthError,
    waiterStaff,
    waiterAuthBusy,
    waiterAuthError,
    staffAccounts,
    availableWaiters,
    firestoreLoading,
    tableSessionLoading,
    submittingOrder,
    orderError,
    loginManager,
    setupManager,
    logoutManager,
    loginKitchenStaff,
    logoutKitchenStaff,
    clearKitchenAuthError,
    loginWaiterStaff,
    logoutWaiterStaff,
    clearWaiterAuthError,
    createStaffAccount,
    resetStaffPassword,
    deleteStaffAccount,
    seedDefaultStaff,
    addCategory,
    removeCategory,
    addMenuItem,
    removeMenuItem,
    restoreDefaultMenu,
    addTable,
    toggleTableStatus,
    assignTableWaiter,
    toggleWaiterTable,
    markTableSeated,
    clearTableOccupancy,
    removeTable,
    setActiveTable,
    adjustCartItem,
    setKitchenNote,
    placeOrder,
    advanceOrderStatus,
    markOrderDelivered,
    markOrderPaid,
    toggleDishStock,
    seedSampleOrders,
    clearShiftOrders,
    cartCount: cartStats.count,
    cartSubtotal: cartStats.subtotal,
    cartCgst: cartStats.cgst,
    cartSgst: cartStats.sgst,
    cartTotal: cartStats.total,
    activeTableOrder,
    activeTableOrders,
    hasActiveTableSession,
    canAddToActiveOrder,
    isTableOrderPending,
    tableSessionsById,
  };

  return <KatsuContext.Provider value={value}>{children}</KatsuContext.Provider>;
};

export function useKatsuStore(): KatsuContextValue {
  const ctx = useContext(KatsuContext);
  if (!ctx) {
    throw new Error('useKatsuStore must be used inside KatsuProvider');
  }
  return ctx;
}
