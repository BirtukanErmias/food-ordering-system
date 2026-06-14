# Requirements Document

## Introduction

This document covers two new features for the Food Ordering and Delivery Management System (PHP + MySQL + vanilla JS on XAMPP):

1. **Balance-Based Payment Execution** — When a customer places an order using the wallet/balance payment method, the system atomically deducts the order amount from the customer's balance and credits the same amount to the restaurant/hotel account. A MySQL transaction guarantees that either both sides succeed or neither does, preventing any money loss on network or server failure.

2. **Comment & Admin Reply System** — Customers can submit comments, questions, or complaints from their dashboard. The admin sees all submitted comments and can reply to each one individually. The customer is notified when a reply arrives and can read the reply on their own dashboard.

---

## Glossary

- **Payment_System**: The PHP + MySQL subsystem responsible for executing balance-based payment transactions.
- **Comment_System**: The PHP + MySQL + JS subsystem that handles customer comment submission, admin reply, and reply delivery.
- **Wallet**: A numeric balance (in Birr) stored in the `users` table for each customer account.
- **Restaurant_Account**: The admin-owned wallet balance stored in the `users` table for the admin user.
- **Transaction**: A MySQL database transaction (`BEGIN` / `COMMIT` / `ROLLBACK`) that groups multiple SQL statements into a single atomic unit.
- **Comment**: A text message submitted by a customer to the admin, stored in the `comments` table.
- **Reply**: A text response written by the admin to a specific comment, stored in the `comments` table alongside the original comment.
- **Customer_Dashboard**: The HTML/JS view shown to users with `role = 'customer'` after login.
- **Admin_Dashboard**: The HTML/JS view shown to the user with `role = 'admin'` after login.
- **Notification**: An entry in the `notifications` table used to alert the admin or customer of a new event.

---

## Requirements

### Requirement 1: Wallet Balance Storage

**User Story:** As a customer, I want my account to have a wallet balance, so that I can pay for orders directly from my balance without using an external payment gateway.

#### Acceptance Criteria

1. THE Payment_System SHALL store a `balance` column of type `DECIMAL(12,2)` with a default of `0.00` in the `users` table for every user.
2. WHEN a new customer account is created, THE Payment_System SHALL initialise the customer's balance to `0.00` Birr.
3. THE Payment_System SHALL ensure the `balance` column value is never negative by enforcing a `CHECK (balance >= 0)` constraint or equivalent application-level guard.

---

### Requirement 2: Balance Top-Up (Seed / Admin Grant)

**User Story:** As an admin, I want to credit a customer's wallet balance, so that customers have funds available to pay for orders.

#### Acceptance Criteria

1. WHEN an admin submits a top-up request for a customer with a valid positive amount, THE Payment_System SHALL add the specified amount to that customer's `balance` and record the transaction in a `wallet_transactions` log table.
2. IF the top-up amount is zero or negative, THEN THE Payment_System SHALL reject the request and return a descriptive error message.
3. THE Payment_System SHALL display the current balance of each customer in the Admin_Dashboard customer list.

---

### Requirement 3: Atomic Balance-Based Payment on Order Placement

**User Story:** As a customer, I want my wallet balance to be deducted when I place an order, so that payment is instant and I do not need to transfer money manually.

#### Acceptance Criteria

1. WHEN a customer selects "Wallet / Balance" as the payment method and places an order, THE Payment_System SHALL verify that the customer's current `balance` is greater than or equal to the order's `total_price` before proceeding.
2. IF the customer's balance is insufficient, THEN THE Payment_System SHALL reject the order placement and return the message "Insufficient balance. Please top up your wallet."
3. WHEN the balance check passes, THE Payment_System SHALL execute a single MySQL transaction that:
   a. Deducts `total_price` from the customer's `balance`.
   b. Credits `total_price` to the Restaurant_Account's `balance`.
   c. Inserts the new order row into the `orders` table with `payment_status = 'Paid'` and `payment_method = 'Wallet'`.
   d. Inserts all order detail rows into the `order_details` table.
4. IF any step within the transaction fails (e.g., a database error or connection interruption), THEN THE Payment_System SHALL roll back the entire transaction so that no balance is deducted and no order is created.
5. WHEN the transaction commits successfully, THE Payment_System SHALL return the new `order_id` and the customer's updated balance to the frontend.
6. WHEN the transaction commits successfully, THE Payment_System SHALL insert a notification entry for the admin indicating a new paid order has been placed.

---

### Requirement 4: Balance Display on Customer Dashboard

**User Story:** As a customer, I want to see my current wallet balance on my dashboard, so that I know how much I can spend before placing an order.

#### Acceptance Criteria

1. WHEN a customer logs in and the Customer_Dashboard loads, THE Payment_System SHALL fetch and display the customer's current `balance` in Birr.
2. WHEN a customer successfully completes a wallet payment, THE Payment_System SHALL update the displayed balance on the Customer_Dashboard without requiring a full page reload.
3. WHILE the balance fetch is in progress, THE Payment_System SHALL display a loading indicator in the balance display area.

---

### Requirement 5: Comment Submission by Customer

**User Story:** As a customer, I want to submit comments, questions, or complaints from my dashboard, so that I can communicate with the restaurant admin.

#### Acceptance Criteria

1. THE Comment_System SHALL provide a comment input area on the Customer_Dashboard containing a multi-line text field and a "Send" button.
2. WHEN a customer submits a comment with a non-empty message (after trimming whitespace), THE Comment_System SHALL save the comment to the `comments` table with the customer's `user_id`, the message text, a `status` of `'pending'`, and the submission timestamp.
3. IF a customer attempts to submit a comment with an empty or whitespace-only message, THEN THE Comment_System SHALL prevent submission and display the error "Comment cannot be empty."
4. WHEN a comment is saved successfully, THE Comment_System SHALL insert a notification entry for the admin with event type `'new_comment'`.
5. WHEN a comment is saved successfully, THE Comment_System SHALL display the submitted comment in the customer's comment history list immediately, with status "Awaiting reply."

---

### Requirement 6: Admin Comment Management

**User Story:** As an admin, I want to see all customer comments and reply to each one, so that I can address customer concerns promptly.

#### Acceptance Criteria

1. THE Comment_System SHALL add a "Comments" tab to the Admin_Dashboard that displays all comments from all customers in reverse-chronological order.
2. WHEN the admin opens the Comments tab, THE Comment_System SHALL fetch all comments from the `comments` table and display each comment's customer username, message text, submission timestamp, and current status (`pending` or `replied`).
3. WHEN an admin types a reply in the reply input field next to a comment and clicks "Send Reply", THE Comment_System SHALL save the reply text to the `reply` column of that comment row and update the comment's `status` to `'replied'`.
4. IF an admin attempts to send an empty or whitespace-only reply, THEN THE Comment_System SHALL prevent submission and display the error "Reply cannot be empty."
5. WHEN a reply is saved successfully, THE Comment_System SHALL insert a notification entry for the specific customer with event type `'comment_reply'` and the reply text.

---

### Requirement 7: Reply Delivery to Customer

**User Story:** As a customer, I want to see the admin's reply to my comment on my dashboard, so that I know my concern has been addressed.

#### Acceptance Criteria

1. WHEN a customer views their comment history on the Customer_Dashboard, THE Comment_System SHALL display each comment alongside its reply text (if a reply exists) and the reply timestamp.
2. WHEN a comment has been replied to, THE Comment_System SHALL display the comment status as "Replied" with a visual distinction (e.g., a green badge) instead of "Awaiting reply."
3. WHEN a customer's dashboard is active and a new reply arrives, THE Comment_System SHALL refresh the comment list within 15 seconds to show the new reply (via polling).
4. WHEN a customer has unread replies, THE Comment_System SHALL display a notification badge on the Comments section of the Customer_Dashboard.

---

### Requirement 8: Data Integrity and Error Handling

**User Story:** As a system operator, I want all payment and comment operations to handle errors gracefully, so that data remains consistent even when failures occur.

#### Acceptance Criteria

1. IF a database connection error occurs during a wallet payment transaction, THEN THE Payment_System SHALL return HTTP 500 with the message "Payment failed. Please try again." and ensure no partial data is written.
2. IF a database error occurs while saving a comment or reply, THEN THE Comment_System SHALL return HTTP 500 with a descriptive error message and not save partial data.
3. THE Payment_System SHALL use prepared statements for all SQL queries that include user-supplied data to prevent SQL injection.
4. THE Comment_System SHALL use prepared statements for all SQL queries that include user-supplied data to prevent SQL injection.
5. WHEN the frontend receives an error response from the Payment_System or Comment_System, THE Customer_Dashboard SHALL display the error message using the existing `showToast` notification system.
