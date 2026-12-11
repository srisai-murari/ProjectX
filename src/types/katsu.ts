export type AppScreen =
  | 'menu'
  | 'explore'
  | 'checkout'
  | 'kitchen'
  | 'waiter'
  | 'manager';

export type DishCategory = string;

export interface MenuCategory {
  id: string;
  label: string;
}

export type OrderStatus = 'new' | 'prep' | 'ready' | 'delivered';

export type PaymentMethod = 'upi-apps' | 'upi-id' | 'card' | 'cod';

export type PaymentStatus = 'paid' | 'pending';

export type UpiApp = 'GPay' | 'PhonePe' | 'Paytm';

export type StaffRole = 'waiter' | 'kitchen' | 'both';

export interface StaffAccount {
  staffId: string;
  name: string;
  role: StaffRole;
  createdAt: number;
  updatedAt: number;
}

export interface ActiveStaffSession {
  staffId: string;
  name: string;
  role: StaffRole;
}

export interface MenuItem {
  id: string;
  name: string;
  category: DishCategory;
  managerCategory: string;
  price: number;
  veg: boolean;
  prepMin: number;
  mild: boolean;
  popularity: number;
  tag: string;
  exploreTag: string;
  meta: string;
  image: string;
  description: string;
  inStock: boolean;
  featured?: boolean;
}

export interface OrderItem {
  itemId: string;
  name: string;
  qty: number;
  price: number;
}

export interface KitchenOrder {
  id: string;
  tableId: string;
  table: string;
  status: OrderStatus;
  dispatchedToWaiter: boolean;
  createdAt: number;
  updatedAt: number;
  elapsedLabel: string;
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
  orderIds?: string[];
}

export type TableStatus = 'active' | 'out_of_order';

export type TableOccupancyState =
  | 'open'
  | 'seated'
  | 'preparing'
  | 'ready'
  | 'dining'
  | 'out_of_order';

export interface RestaurantTable {
  id: string;
  number: string;
  label: string;
  status: TableStatus;
  assignedWaiter?: string;
  seated?: boolean;
}

export interface NewMenuItemInput {
  name: string;
  category: DishCategory;
  price: number;
  veg: boolean;
  prepMin: number;
  mild: boolean;
  tag: string;
  description: string;
  image: string;
}

export interface KatsuState {
  activeTable: string | null;
  cart: Record<string, number>;
  kitchenNote: string;
  menuItems: MenuItem[];
  orders: KitchenOrder[];
}
