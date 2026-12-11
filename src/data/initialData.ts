import { MenuCategory, MenuItem, RestaurantTable } from '../types/katsu';

export const WAITERS = ['Rohan Kulkarni', 'Ananya Sharma', 'Vikram Nair'];

export const DEFAULT_CATEGORIES: MenuCategory[] = [
  { id: 'katsu', label: 'Cutlets' },
  { id: 'curry', label: 'Curry Bowls' },
  { id: 'sides', label: 'Sandos & Sides' },
  { id: 'drinks', label: 'Drinks' },
];

export const DEFAULT_TABLES: RestaurantTable[] = Array.from({ length: 12 }, (_, idx) => {
  const num = String(idx + 1).padStart(2, '0');
  return {
    id: `table-${num}`,
    number: num,
    label: `Table ${num}`,
    status: 'active',
    assignedWaiter: '',
    seated: false,
  };
});

export const TABLES = DEFAULT_TABLES.map((t) => t.label);

export const DISH_PHOTO_PRESETS: { label: string; category: MenuItem['category']; image: string }[] = [
  {
    label: 'Crispy Cutlet',
    category: 'katsu',
    image: '/src/assets/images/rosu_katsu_1796934167103.jpg',
  },
  {
    label: 'Golden Curry',
    category: 'curry',
    image: '/src/assets/images/katsu_curry_1796934167047.jpg',
  },
  {
    label: 'Veg Tofu Katsu',
    category: 'katsu',
    image: '/src/assets/images/tofu_katsu_1796934167159.jpg',
  },
  {
    label: 'Katsu Sando',
    category: 'sides',
    image: '/src/assets/images/katsu_sando_1796934169406.jpg',
  },
  {
    label: 'Crispy Gyoza',
    category: 'sides',
    image: '/src/assets/images/pork_gyoza_1796934169021.jpg',
  },
  {
    label: 'Matcha Spritz',
    category: 'drinks',
    image: '/src/assets/images/matcha_yuzu_1796934169306.jpg',
  },
];

export const INITIAL_MENU_ITEMS: MenuItem[] = [
  {
    id: 'rosu-katsu',
    name: 'Signature Rosu Katsu',
    category: 'katsu',
    managerCategory: 'Mains',
    price: 480,
    veg: false,
    prepMin: 12,
    mild: true,
    popularity: 1,
    tag: 'Bestseller',
    exploreTag: 'Bestseller · 12 min',
    meta: 'Includes steamed rice & miso',
    image: '/src/assets/images/rosu_katsu_1796934167103.jpg',
    description:
      '24-hour brined chicken loin in coarse Japanese panko with shredded cabbage and house tonkatsu glaze.',
    inStock: true,
    featured: true,
  },
  {
    id: 'katsu-curry',
    name: 'Golden Katsu Curry Bowl',
    category: 'curry',
    managerCategory: 'Mains',
    price: 520,
    veg: false,
    prepMin: 14,
    mild: false,
    popularity: 2,
    tag: 'Chef Pick',
    exploreTag: 'Chef Pick · 14 min',
    meta: 'Slow-simmered amber curry',
    image: '/src/assets/images/katsu_curry_1796934167047.jpg',
    description:
      'Crispy chicken katsu over steamed koshihikari rice with slow-simmered amber Japanese curry.',
    inStock: true,
  },
  {
    id: 'tofu-katsu',
    name: 'Sesame Miso Tofu Katsu',
    category: 'katsu',
    managerCategory: 'Veg Mains',
    price: 410,
    veg: true,
    prepMin: 10,
    mild: true,
    popularity: 3,
    tag: 'Plant-Based',
    exploreTag: 'Plant-Based · 10 min',
    meta: 'Roasted sesame miso glaze',
    image: '/src/assets/images/tofu_katsu_1796934167159.jpg',
    description:
      'Silken-firm tofu crusted in crisp panko, finished with roasted sesame miso glaze and pickled radish.',
    inStock: true,
  },
  {
    id: 'katsu-sando',
    name: 'Shokupan Katsu Sando',
    category: 'sides',
    managerCategory: 'Handhelds',
    price: 390,
    veg: false,
    prepMin: 8,
    mild: true,
    popularity: 4,
    tag: 'Table Share',
    exploreTag: 'Quick · 8 min',
    meta: 'Karashi mustard mayo',
    image: '/src/assets/images/katsu_sando_1796934169406.jpg',
    description:
      'Toasted Japanese milk bread stuffed with thick-cut katsu, karashi mustard mayo, and fine cabbage.',
    inStock: true,
  },
  {
    id: 'gyoza-sides',
    name: 'Crispy Pork & Chive Gyoza',
    category: 'sides',
    managerCategory: 'Sides',
    price: 320,
    veg: false,
    prepMin: 7,
    mild: false,
    popularity: 5,
    tag: '6 Pieces',
    exploreTag: '6 Pieces · 7 min',
    meta: 'House chili-oil soy dip',
    image: '/src/assets/images/pork_gyoza_1796934169021.jpg',
    description:
      'Pan-seared dumplings with a lacy crisp base, served with house chili-oil soy dip.',
    inStock: true,
  },
  {
    id: 'matcha-yuzu',
    name: 'Iced Matcha Yuzu Spritz',
    category: 'drinks',
    managerCategory: 'Drinks',
    price: 220,
    veg: true,
    prepMin: 4,
    mild: true,
    popularity: 6,
    tag: 'Refreshing',
    exploreTag: 'Chilled · 4 min',
    meta: 'Chilled ceremonial Uji matcha',
    image: '/src/assets/images/matcha_yuzu_1796934169306.jpg',
    description:
      'Ceremonial Uji matcha layered over sparkling yuzu citrus and crystal ice.',
    inStock: true,
  },
];

export const INITIAL_CART: Record<string, number> = {};
