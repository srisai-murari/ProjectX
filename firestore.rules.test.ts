/**
 * Security Rules Specification Verification Suite (Dirty Dozen)
 * Covers schema blueprints, atomic order/tableSession writes, forward-only status machine,
 * and strict StaffAccount validation in No-OAuth mode.
 */

export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Shadow field injection on order create',
    operation: 'create /orders/KT-999-13',
    payload: { id: 'KT-999-13', isFree: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Status shortcutting on order create (initial status: ready)',
    operation: 'create /orders/KT-999-14',
    payload: { id: 'KT-999-14', status: 'ready' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. State shortcutting on order update (new -> delivered)',
    operation: 'update /orders/KT-999-14',
    payload: { status: 'delivered', dispatchedToWaiter: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Post-delivery order tampering',
    operation: 'update /orders/KT-999-delivered',
    payload: { status: 'prep' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Orphaned order created without atomic tableSession write',
    operation: 'create /orders/KT-999-12',
    payload: { id: 'KT-999-12', tableId: 'table-07', table: 'Table 07', status: 'new' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Mismatched tableId and table label (table-07 vs Table 09)',
    operation: 'create /orders/KT-999-15',
    payload: { id: 'KT-999-15', tableId: 'table-07', table: 'Table 09', status: 'new' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Client forged createdAt timestamp',
    operation: 'create /orders/KT-999-16',
    payload: { id: 'KT-999-16', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Invalid tableId path poisoning',
    operation: 'create /tableSessions/table-999-evil',
    payload: { tableId: 'table-999-evil' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Plaintext or invalid length passwordHash on staffAccounts',
    operation: 'create /staffAccounts/rohan',
    payload: { staffId: 'rohan', passwordHash: 'plaintext123' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Invalid role injection on staffAccounts',
    operation: 'create /staffAccounts/bob',
    payload: { staffId: 'bob', role: 'superadmin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Oversized items list (> 10) on order create',
    operation: 'create /orders/KT-999-17',
    payload: { id: 'KT-999-17', itemsCount: 15 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Write to undeclared collection rejected by default deny',
    operation: 'create /secret/doc',
    payload: { flag: true },
    expected: 'PERMISSION_DENIED',
  },
];
