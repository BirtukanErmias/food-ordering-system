# Design Document: Payment & Comments Feature

## Overview

This document describes the technical design for two new features added to the Food Ordering and Delivery Management System (PHP + MySQL on XAMPP, vanilla JS ES modules):

1. **Balance-Based Wallet Payment** — Customers hold a Birr balance in their account. When placing an order they can choose "Wallet" as the payment method. A single MySQL transaction atomically deducts the order total from the customer's balance, credits the restaurant account, and creates the order with `payment_status = 'Paid'`. Admins can top-up any customer's balance from the Admin Dashboard.

2. **Comment & Admin Reply System** — Customers submit free-text comments from a new "Comments" tab on their dashboard. The admin sees all comments in a new "Comments" tab and can reply to each one. The customer's dashboard polls every 15 seconds and shows new replies with a notification badge.

Both features are built entirely within the existing stack: PHP + `mysqli` (no ORM), MySQL, vanilla JS ES modules, and the existing `index.html` single-page app. No new frameworks or build tools are introduced.

---

## Architecture

The system follows the existing layered pattern already present in the codebase:

```
Browser (index.html + JS ES modules)
        │
        │  fetch() JSON API calls
        ▼
PHP endpoint scripts (php/*.php)
        │
        │  mysqli prepared statements
        ▼
MySQL database (food_order_db)
```

### Key Architectural Decisions

- **Single-page app, tab-based navigation** — New "Comments" tabs are added to both the customer and admin dashboards using the existing `switchTab()` mechanism and the same `nav-tabs` / `tab-content` HTML pattern.
- **DB as single source of truth** — All wallet balances and comments live only in MySQL. The existing `localStorage` layer in `storage.js` is not extended for these features; balance and comments are always fetched fresh from the server.
- **MySQL transactions for payment atomicity** — `wallet_pay.php` uses `BEGIN` / `COMMIT` / `ROLLBACK` to guarantee that a wallet payment either fully succeeds or leaves the database unchanged.
- **Polling for comment replies** — The customer dashboard uses `setInterval` (15 s) to call `get_comments.php`, matching the existing notification-polling pattern already used in the admin panel.
- **Prepared statements everywhere** — All new PHP files use `$conn->prepare()` / `bind_param()` for every query that touches user-supplied data, consistent with the security posture of `create_order.php`.

---

## Components and Interfaces

### New PHP Endpoints

| File | Method | Purpose |
|---|---|---|
| `php/get_balance.php` | GET `?user_id=N` | Returns `{ status, balance }` for a customer |
| `php/wallet_topup.php` | POST `{ user_id, amount }` | Admin credits a customer's balance; logs to `wallet_transactions` |
| `php/wallet_pay.php` | POST `{ user_id, address, items }` | Atomic wallet payment + order creation |
| `php/submit_comment.php` | POST `{ user_id, message }` | Customer submits a comment |
| `php/get_comments.php` | GET `?user_id=N` or `?role=admin` | Returns comments (filtered by user or all for admin) |
| `php/reply_comment.php` | POST `{ comment_id, reply }` | Admin saves a reply to a comment |

### Modified JS Modules

| File | Changes |
|---|---|
| `js/customer.js` | Add `loadBalance()`, `renderBalance()`, wallet payment option in cart, `renderComments()`, `setupCommentsPolling()`, comment submission handler |
| `js/admin.js` | Add `renderAdminComments()`, reply submission handler, `renderAdminWallet()` (top-up UI and customer balance list) |

### Modified HTML (`index.html`)

- **Customer dashboard header**: Add a balance display element (`<span id="customer-balance">`).
- **Customer cart tab**: Add a "Wallet / Balance" radio option alongside CBE, Telebirr, Chapa.
- **Customer nav-tabs**: Add a "Comments" tab item.
- **Customer comments tab**: New `<div id="customer-comments-tab">` with textarea, send button, and comment history list.
- **Admin nav-tabs**: Add a "Comments" tab item and a "Wallet" tab item.
- **Admin comments tab**: New `<div id="admin-comments-tab">` with a table of all comments and per-row reply inputs.
- **Admin wallet tab**: New `<div id="admin-wallet-tab">` with customer list showing balances and a top-up form.

### Response Shapes

**`get_balance.php`**
```json
{ "status": "success", "balance": 250.00 }
```

**`wallet_pay.php` (success)**
```json
{ "status": "success", "order_id": 42, "new_balance": 150.00 }
```

**`wallet_pay.php` (insufficient funds)**
```json
{ "status": "error", "message": "Insufficient balance. Please top up your wallet." }
```

**`get_comments.php` (customer)**
```json
{
  "status": "success",
  "comments": [
    {
      "id": 7,
      "message": "Where is my order?",
      "reply": "It is on the way!",
      "status": "replied",
      "created_at": "2025-01-15 10:30:00",
      "replied_at": "2025-01-15 10:45:00"
    }
  ]
}
```

**`get_comments.php` (admin)**
```json
{
  "status": "success",
  "comments": [
    {
      "id": 7,
      "user_id": 3,
      "username": "customer",
      "message": "Where is my order?",
      "reply": null,
      "status": "pending",
      "created_at": "2025-01-15 10:30:00",
      "replied_at": null
    }
  ]
}
```

---

## Data Models

### Schema Changes to Existing Tables

**`users` table** — add one column:
```sql
ALTER TABLE users
  ADD COLUMN balance DECIMAL(12,2) NOT NULL DEFAULT 0.00;
```
Application-level guard in `wallet_pay.php` ensures balance never goes below zero (the `SELECT ... FOR UPDATE` + balance check inside the transaction acts as the guard; a `CHECK` constraint is also added for defense in depth):
```sql
ALTER TABLE users
  ADD CONSTRAINT chk_balance_non_negative CHECK (balance >= 0);
```

### New Tables

**`wallet_transactions`** — audit log for every balance change:
```sql
CREATE TABLE IF NOT EXISTS wallet_transactions (
    id          INT PRIMARY KEY AUTO_INCREMENT,
    user_id     INT NOT NULL,
    type        ENUM('topup','payment') NOT NULL,
    amount      DECIMAL(12,2) NOT NULL,
    balance_after DECIMAL(12,2) NOT NULL,
    order_id    INT DEFAULT NULL,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)  REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
);
```

**`comments`** — stores customer comments and admin replies:
```sql
CREATE TABLE IF NOT EXISTS comments (
    id          INT PRIMARY KEY AUTO_INCREMENT,
    user_id     INT NOT NULL,
    username    VARCHAR(50) NOT NULL,
    message     TEXT NOT NULL,
    reply       TEXT DEFAULT NULL,
    status      ENUM('pending','replied') NOT NULL DEFAULT 'pending',
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    replied_at  TIMESTAMP NULL DEFAULT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

Both new tables are created inside `db.php` using the same `CREATE TABLE IF NOT EXISTS` pattern already used for all other tables, so they are auto-provisioned on first request.

### `notifications` table — new event types

The existing `notifications` table is reused. Two new `event` values are introduced:

| event | recipient | Triggered by |
|---|---|---|
| `new_comment` | `'admin'` | `submit_comment.php` on success |
| `comment_reply` | `user_id` (as string) | `reply_comment.php` on success |

The `recipient` column already stores `'admin'` for order events; for comment replies it will store the customer's `user_id` cast to a string (e.g., `'3'`), matching the pattern used by `get_notifications.php`.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: New account balance is zero

*For any* valid new customer username registered through `register.php`, the `balance` field returned by `get_balance.php` for that user SHALL equal `0.00`.

**Validates: Requirements 1.2**

---

### Property 2: Balance non-negativity invariant

*For any* customer with a known balance B and any wallet payment attempt for an amount A where A > B, the payment SHALL be rejected and the customer's balance SHALL remain equal to B (i.e., balance never goes below zero).

**Validates: Requirements 1.3, 3.1, 3.2**

---

### Property 3: Top-up arithmetic correctness

*For any* customer with balance B and any valid positive top-up amount A, after a successful call to `wallet_topup.php`, the customer's balance SHALL equal B + A.

**Validates: Requirements 2.1**

---

### Property 4: Invalid top-up rejection

*For any* top-up amount A where A ≤ 0, the request to `wallet_topup.php` SHALL be rejected with an error response and the customer's balance SHALL remain unchanged.

**Validates: Requirements 2.2**

---

### Property 5: Wallet payment atomicity and balance conservation

*For any* customer with balance B and a valid order with total T where B ≥ T, after a successful call to `wallet_pay.php`:
- The customer's balance SHALL equal B − T.
- The restaurant (admin) account's balance SHALL have increased by T.
- An order row SHALL exist with `payment_status = 'Paid'` and `payment_method = 'Wallet'`.
- The sum (customer_balance_change + restaurant_balance_change) SHALL equal zero (conservation).

**Validates: Requirements 3.3, 3.5**

---

### Property 6: Wallet payment notification

*For any* successful wallet payment, a row SHALL exist in the `notifications` table with `recipient = 'admin'` and `event = 'new_order'` (or `'new_paid_order'`) referencing the created order.

**Validates: Requirements 3.6**

---

### Property 7: Comment submission persistence

*For any* non-empty comment message string (after trimming), after a successful call to `submit_comment.php`, a row SHALL exist in the `comments` table with the correct `user_id`, the original message text, and `status = 'pending'`.

**Validates: Requirements 5.2**

---

### Property 8: Whitespace comment rejection

*For any* string composed entirely of whitespace characters (spaces, tabs, newlines), a call to `submit_comment.php` with that string as the message SHALL be rejected with an error response and no row SHALL be inserted into the `comments` table.

**Validates: Requirements 5.3**

---

### Property 9: Comment submission triggers admin notification

*For any* successfully saved comment, a row SHALL exist in the `notifications` table with `event = 'new_comment'` and `recipient = 'admin'`.

**Validates: Requirements 5.4**

---

### Property 10: Reply persistence and status update

*For any* non-empty reply string, after a successful call to `reply_comment.php` for a given comment, the `comments` row SHALL have `reply` equal to the submitted text and `status = 'replied'`.

**Validates: Requirements 6.3**

---

### Property 11: Whitespace reply rejection

*For any* string composed entirely of whitespace characters, a call to `reply_comment.php` with that string as the reply SHALL be rejected with an error response and the comment's `status` SHALL remain `'pending'`.

**Validates: Requirements 6.4**

---

### Property 12: Reply triggers customer notification

*For any* successfully saved reply to a comment by customer with `user_id = U`, a row SHALL exist in the `notifications` table with `event = 'comment_reply'` and `recipient` matching U.

**Validates: Requirements 6.5**

---

### Property 13: Comment rendering includes all required fields

*For any* comment object returned by `get_comments.php` (admin view), the rendered HTML row SHALL contain the customer's username, the message text, the submission timestamp, and the current status.

**Validates: Requirements 6.2**

---

### Property 14: Replied comment display

*For any* comment with `status = 'replied'`, the customer-side rendered comment card SHALL display the reply text and the `replied_at` timestamp, and SHALL show the status label "Replied" rather than "Awaiting reply."

**Validates: Requirements 7.1, 7.2**

---

**Property Reflection (redundancy check):**

- Properties 7 and 9 are distinct: Property 7 checks the comment row itself; Property 9 checks the notification side-effect. Both are kept.
- Properties 10 and 12 are distinct: Property 10 checks the comment row; Property 12 checks the notification. Both are kept.
- Properties 2 and 4 (top-up rejection) are distinct from Property 2 (balance non-negativity during payment). All three are kept because they test different code paths (top-up vs. payment).
- Properties 8 and 11 are parallel but test different endpoints (`submit_comment.php` vs. `reply_comment.php`). Both are kept.
- No redundancies found that warrant consolidation.

---

## Error Handling

### Wallet Payment Errors

| Condition | PHP response | JS handling |
|---|---|---|
| Balance < order total | HTTP 400, `{ "status": "error", "message": "Insufficient balance. Please top up your wallet." }` | `showToast(message, 'error')` |
| DB connection failure | HTTP 500, `{ "status": "error", "message": "Payment failed. Please try again." }` | `showToast(message, 'error')` |
| Transaction rollback (mid-flight DB error) | HTTP 500, `{ "status": "error", "message": "Payment failed. Please try again." }` | `showToast(message, 'error')` |
| Invalid / missing fields | HTTP 400, descriptive message | `showToast(message, 'error')` |

The `wallet_pay.php` transaction block wraps all four SQL operations in a `try/catch`. On any exception, `$conn->rollback()` is called before returning HTTP 500. This guarantees no partial state.

### Top-Up Errors

| Condition | PHP response |
|---|---|
| Amount ≤ 0 | HTTP 400, `{ "status": "error", "message": "Top-up amount must be greater than zero." }` |
| User not found | HTTP 404, `{ "status": "error", "message": "User not found." }` |
| DB error | HTTP 500, `{ "status": "error", "message": "Top-up failed. Please try again." }` |

### Comment / Reply Errors

| Condition | PHP response |
|---|---|
| Empty / whitespace message | HTTP 400, `{ "status": "error", "message": "Comment cannot be empty." }` |
| Empty / whitespace reply | HTTP 400, `{ "status": "error", "message": "Reply cannot be empty." }` |
| DB error on save | HTTP 500, `{ "status": "error", "message": "Failed to save. Please try again." }` |

All error responses from any new endpoint are caught in the JS `fetch()` `.then()` chain and displayed via the existing `showToast(message, 'error')` function from `js/toast.js`.

### Frontend Defensive Patterns

- The "Wallet" payment option in the cart is only enabled after `get_balance.php` returns successfully. If the fetch fails, the option is shown but the balance displays "—" and the user is warned.
- The comment send button is disabled while a submission is in flight to prevent double-posting.
- The reply send button per comment is disabled while a reply is in flight.
- Polling errors (network down) are silently swallowed — the UI simply does not update until the next poll succeeds.

---

## Testing Strategy

### Unit Tests (example-based)

These cover specific scenarios, UI structure, and error conditions that are not suited to property-based testing:

1. **Balance display on login** — Mock `get_balance.php` returning `{ balance: 250.00 }` and verify the `#customer-balance` element shows "250.00 Birr".
2. **Insufficient balance toast** — Mock `wallet_pay.php` returning the insufficient-balance error and verify `showToast` is called with the correct message.
3. **Comment tab DOM structure** — Verify the customer dashboard contains a `<textarea>` and a send button inside `#customer-comments-tab`.
4. **Polling interval** — Verify `setupCommentsPolling()` calls `setInterval` with a value ≤ 15 000 ms.
5. **Admin top-up form validation** — Verify that submitting 0 or a negative value in the top-up form shows an error toast without calling `wallet_topup.php`.
6. **HTTP 500 handling** — Mock any new endpoint returning HTTP 500 and verify `showToast` is called with the error message.
7. **Transaction rollback** — Use a test DB with a trigger that forces a failure on the second INSERT and verify no balance change and no order row exist after the call.

### Property-Based Tests

Property-based testing is applicable here because the core logic — balance arithmetic, comment validation, and notification side-effects — involves pure or near-pure functions whose correctness must hold across a wide range of inputs (arbitrary amounts, arbitrary message strings, arbitrary user IDs).

**Library**: [fast-check](https://github.com/dubzzz/fast-check) (JavaScript, runs in Node.js against the PHP API via `fetch` or against extracted pure JS logic).

For PHP-side properties, a thin JS test harness calls the PHP endpoints over `http://localhost` (XAMPP running) and asserts on the JSON responses. Each property test runs a minimum of **100 iterations**.

**Tag format**: `// Feature: payment-and-comments, Property N: <property_text>`

#### Property Test Stubs

```js
// Feature: payment-and-comments, Property 1: New account balance is zero
fc.assert(fc.asyncProperty(
  fc.string({ minLength: 3, maxLength: 20 }).filter(isValidUsername),
  async (username) => {
    await registerUser(username);
    const { balance } = await getBalance(username);
    return balance === 0.00;
  }
), { numRuns: 100 });

// Feature: payment-and-comments, Property 2: Balance non-negativity invariant
fc.assert(fc.asyncProperty(
  fc.float({ min: 0.01, max: 10000 }),   // balance B
  fc.float({ min: 0.01, max: 10000 }),   // payment attempt A
  async (B, A) => {
    fc.pre(A > B); // only test insufficient-balance case
    const userId = await seedUserWithBalance(B);
    const result = await walletPay(userId, A);
    const { balance } = await getBalance(userId);
    return result.status === 'error' && balance === B;
  }
), { numRuns: 100 });

// Feature: payment-and-comments, Property 3: Top-up arithmetic correctness
fc.assert(fc.asyncProperty(
  fc.float({ min: 0.01, max: 10000 }),   // initial balance B
  fc.float({ min: 0.01, max: 10000 }),   // top-up amount A
  async (B, A) => {
    const userId = await seedUserWithBalance(B);
    await walletTopup(userId, A);
    const { balance } = await getBalance(userId);
    return Math.abs(balance - (B + A)) < 0.001; // float tolerance
  }
), { numRuns: 100 });

// Feature: payment-and-comments, Property 7: Comment submission persistence
fc.assert(fc.asyncProperty(
  fc.string({ minLength: 1, maxLength: 500 }).filter(s => s.trim().length > 0),
  async (message) => {
    const result = await submitComment(testUserId, message);
    return result.status === 'success';
  }
), { numRuns: 100 });

// Feature: payment-and-comments, Property 8: Whitespace comment rejection
fc.assert(fc.asyncProperty(
  fc.stringOf(fc.constantFrom(' ', '\t', '\n', '\r')),
  async (whitespaceMessage) => {
    const result = await submitComment(testUserId, whitespaceMessage);
    return result.status === 'error';
  }
), { numRuns: 100 });
```

### Integration Tests

These verify end-to-end behavior with a real XAMPP MySQL instance:

1. **Full wallet payment flow** — Register customer, top-up 500 Birr, place a 200 Birr wallet order, verify: customer balance = 300, restaurant balance increased by 200, order exists with `payment_status = 'Paid'`, notification exists for admin.
2. **Comment → reply → notification flow** — Customer submits comment, admin replies, verify: comment `status = 'replied'`, `reply` column populated, notification exists for customer.
3. **Concurrent top-up safety** — Two simultaneous top-up requests for the same user; verify final balance equals initial + sum of both amounts (no lost update).

### Smoke Tests

1. Verify `balance` column exists in `users` table with `DECIMAL(12,2)` type and `DEFAULT 0.00`.
2. Verify `wallet_transactions` table exists with correct schema.
3. Verify `comments` table exists with correct schema.
4. Verify all new PHP files use `$conn->prepare()` (no raw string interpolation with user data).
