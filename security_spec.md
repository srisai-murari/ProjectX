# Katsu No-OAuth Local Operations Security Specification (Phase 0)

## 1. Data Invariants & Trade-off Notice
> **Temporary No-OAuth Mode**: Per explicit user request ("no oauth creds for now"), Google Sign-In has been removed from `/kitchen`, `/waiter`, and `/manager`. Because Firestore Security Rules cannot authenticate custom client-side passwords without Firebase Auth, rules enforce **strict schema blueprints, bounded sizes, regex ID hardening, server-side timestamps, atomic batch consistency, forward-only order transitions, and salted SHA-256 password hashes** — while deferring database-level identity enforcement until Firebase Email/Password or Google OAuth is enabled later.

1. **Zero-Login Table QR Isolation**: Customers scanning `/?table=07` only `get` `/tableSessions/table-07` and `/menuCatalog/availability`.
2. **Atomic Order + Table Session Binding**: Creating an `/orders/{orderId}` document MUST atomically pair with `/tableSessions/{tableId}` (`activeOrderId == orderId`, `status == 'new'`).
3. **Strict Forward-Only Order Lifecycle**: Order updates must pass `isValidOrder(incoming())`, keep immutable fields (`id`, `tableId`, `table`, `createdAt`), use server `request.time`, and only allow explicit state transitions (`new -> prep -> ready -> delivered`) or waiter reassignment.
4. **Staff Account Integrity**: `/staffAccounts/{staffId}` enforces lowercase regex IDs (`^[a-z0-9_\-]+$`), valid roles (`waiter | kitchen | both`), 64-char hex SHA-256 `passwordHash`, random hex `salt`, and server timestamps.
5. **Strict Schema & Zero Shadow Fields**: Every collection validates exact key allowlists (`hasAll` + `hasOnly`), bounded string/number/array limits, and regex IDs.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Order Create**: Payload adds `isFree: true` -> `PERMISSION_DENIED`.
2. **Status Shortcutting on Order Create**: Initial `status: 'ready'` -> `PERMISSION_DENIED`.
3. **State Shortcutting on Order Update**: Transitioning `new` directly to `delivered` -> `PERMISSION_DENIED`.
4. **Post-Delivery Order Tampering**: Updating an order whose `existing().status == 'delivered'` -> `PERMISSION_DENIED`.
5. **Orphaned Order Without Atomic TableSession**: Creating `/orders/KT-999` without updating `/tableSessions/table-07` in the same batch -> `PERMISSION_DENIED`.
6. **Mismatched Table Label vs Table ID**: `tableId: 'table-07'` with `table: 'Table 09'` -> `PERMISSION_DENIED`.
7. **Client Timestamp Forgery**: `createdAt` or `updatedAt` not equal to `request.time` -> `PERMISSION_DENIED`.
8. **Invalid Table ID Path Poisoning**: Writing `/tableSessions/table-999-evil` -> `PERMISSION_DENIED`.
9. **Plaintext / Short Password Hash on StaffAccount**: `passwordHash: '1234'` (not 64-char hex) -> `PERMISSION_DENIED`.
10. **Invalid Staff Role Injection**: Creating `/staffAccounts/bob` with `role: 'superadmin'` -> `PERMISSION_DENIED`.
11. **Oversized Order Items Array**: Creating order with 50 items (> 10 max) -> `PERMISSION_DENIED`.
12. **Unknown Collection Write**: Writing to `/secret/doc` -> `PERMISSION_DENIED` (default deny catch-all).
