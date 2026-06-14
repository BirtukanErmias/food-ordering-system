# Tasks: Payment & Comments Feature

## Task List

- [x] 1. DB schema changes in php/db.php
  - [x] 1.1 Add `balance` column to users table (ALTER TABLE IF NOT EXISTS pattern)
  - [x] 1.2 Create `wallet_transactions` table
  - [x] 1.3 Create `comments` table

- [x] 2. New PHP endpoints — Wallet
  - [x] 2.1 Create php/get_balance.php
  - [x] 2.2 Create php/wallet_topup.php
  - [x] 2.3 Create php/wallet_pay.php

- [x] 3. New PHP endpoints — Comments
  - [x] 3.1 Create php/submit_comment.php
  - [x] 3.2 Create php/get_comments.php
  - [x] 3.3 Create php/reply_comment.php

- [x] 4. index.html changes
  - [x] 4.1 Customer dashboard header: balance display
  - [x] 4.2 Customer cart: Wallet payment radio option
  - [x] 4.3 Customer nav-tabs: Comments tab
  - [x] 4.4 Customer comments tab HTML
  - [x] 4.5 Admin nav-tabs: Comments and Wallet tabs
  - [x] 4.6 Admin comments tab HTML
  - [x] 4.7 Admin wallet tab HTML

- [x] 5. js/customer.js additions
  - [x] 5.1 loadBalance() function
  - [x] 5.2 Wallet payment handling in placeOrder()
  - [x] 5.3 renderComments() function
  - [x] 5.4 setupCommentsPolling() function
  - [x] 5.5 Comment submit handler
  - [x] 5.6 Export new functions

- [x] 6. js/admin.js additions
  - [x] 6.1 renderAdminComments() function
  - [x] 6.2 Reply submit handler
  - [x] 6.3 renderAdminWallet() function
  - [x] 6.4 Top-up submit handler
  - [x] 6.5 Export new functions

- [x] 7. index.html main module script updates
  - [x] 7.1 Import new functions from customer.js and admin.js
  - [x] 7.2 Call loadBalance and setupCommentsPolling on customer login
  - [x] 7.3 Add switchTab handlers for new admin tabs
