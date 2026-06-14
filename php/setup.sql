-- ============================================================
-- Database: food_order_db
-- ============================================================

CREATE DATABASE IF NOT EXISTS food_order_db2
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE food_order_db2;

-- Table 1: users
CREATE TABLE IF NOT EXISTS users (
    id          INT PRIMARY KEY AUTO_INCREMENT,
    username    VARCHAR(50) UNIQUE NOT NULL,
    password    VARCHAR(255) NOT NULL,
    role        ENUM('admin','customer','delivery') NOT NULL DEFAULT 'customer',
    phone       VARCHAR(20),
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_username (username)
);

-- Table 2: menu_items
CREATE TABLE IF NOT EXISTS menu_items (
    id          INT PRIMARY KEY AUTO_INCREMENT,
    name        VARCHAR(100) NOT NULL,
    description TEXT,
    price       DECIMAL(10,2) NOT NULL,
    category    VARCHAR(50),
    image_url   VARCHAR(500),
    available   TINYINT(1) DEFAULT 1
);

-- Table 3: orders
CREATE TABLE IF NOT EXISTS orders (
    id                 INT PRIMARY KEY AUTO_INCREMENT,
    user_id            INT NOT NULL,
    total_price        DECIMAL(10,2) NOT NULL,
    status             ENUM('Pending','Preparing','On the way','Delivered','Cancelled') DEFAULT 'Pending',
    payment_status     ENUM('Pending','Paid','Failed') DEFAULT 'Pending',
    payment_method     VARCHAR(50) DEFAULT 'Cash',
    address            TEXT NOT NULL,
    delivery_person_id INT NULL,
    order_date         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (delivery_person_id) REFERENCES users(id) ON DELETE SET NULL
);

-- Table 4: order_details
CREATE TABLE IF NOT EXISTS order_details (
    id             INT PRIMARY KEY AUTO_INCREMENT,
    order_id       INT NOT NULL,
    item_id        INT,
    item_name      VARCHAR(100) NOT NULL,
    quantity       INT NOT NULL,
    price_at_order DECIMAL(10,2) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id)  REFERENCES menu_items(id) ON DELETE SET NULL
);

-- ============================================================
-- NEW TABLES: Payment & Notifications (added for v2 features)
-- ============================================================

-- Add tx_ref column to orders for Chapa payment tracking
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tx_ref VARCHAR(100) DEFAULT NULL;

-- Update orders status ENUM to include 'Confirmed'
ALTER TABLE orders MODIFY COLUMN status
    ENUM('Pending','Confirmed','Preparing','On the way','Delivered','Cancelled') DEFAULT 'Pending';

-- Table 5: notifications (email/SMS log)
CREATE TABLE IF NOT EXISTS notifications (
    id         INT PRIMARY KEY AUTO_INCREMENT,
    order_id   INT NOT NULL,
    event      VARCHAR(50) NOT NULL,
    recipient  VARCHAR(255) NOT NULL,
    subject    VARCHAR(255),
    sent_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    success    TINYINT(1) DEFAULT 0,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);
