<?php
// db.php - Central database connection + table creation
$host   = "localhost";
$dbuser = "root";
$dbpass = "";
$dbname = "food_order_db";

$conn = new mysqli($host, $dbuser, $dbpass);
if ($conn->connect_error) {
    http_response_code(500);
    die(json_encode(["status"=>"error","message"=>"DB connection failed: ".$conn->connect_error]));
}

$conn->query("CREATE DATABASE IF NOT EXISTS `$dbname` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$conn->select_db($dbname);
$conn->set_charset("utf8mb4");

// ===== TABLES =====

// Users (customers, admin, delivery riders)
$conn->query("CREATE TABLE IF NOT EXISTS users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin','customer','delivery') NOT NULL DEFAULT 'customer',
    phone VARCHAR(20),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");

// Menu Items
$conn->query("CREATE TABLE IF NOT EXISTS menu_items (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    price DECIMAL(10,2) NOT NULL,
    category VARCHAR(50),
    image_url VARCHAR(500),
    available TINYINT(1) DEFAULT 1
)");

// Orders
$conn->query("CREATE TABLE IF NOT EXISTS orders (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    total_price DECIMAL(10,2) NOT NULL,
    status ENUM('Pending','Confirmed','Preparing','On the way','Delivered','Cancelled') DEFAULT 'Pending',
    payment_status ENUM('Pending','Paid','Failed') DEFAULT 'Pending',
    payment_method VARCHAR(50) DEFAULT 'Cash',
    address TEXT NOT NULL,
    delivery_person_id INT NULL,
    tx_ref VARCHAR(120) DEFAULT NULL,
    order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (delivery_person_id) REFERENCES users(id) ON DELETE SET NULL
)");

// Order Details
$conn->query("CREATE TABLE IF NOT EXISTS order_details (
    id INT PRIMARY KEY AUTO_INCREMENT,
    order_id INT NOT NULL,
    item_id INT,
    item_name VARCHAR(100) NOT NULL,
    quantity INT NOT NULL,
    price_at_order DECIMAL(10,2) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES menu_items(id) ON DELETE SET NULL
)");

// Notifications
$conn->query("CREATE TABLE IF NOT EXISTS notifications (
    id INT PRIMARY KEY AUTO_INCREMENT,
    order_id INT DEFAULT 0,
    event VARCHAR(50) NOT NULL,
    title VARCHAR(255),
    message TEXT,
    recipient VARCHAR(255) DEFAULT 'admin',
    is_read TINYINT(1) DEFAULT 0,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");

// ✅ Wallet: add balance column to users if not exists
$conn->query("ALTER TABLE users ADD COLUMN IF NOT EXISTS balance DECIMAL(12,2) NOT NULL DEFAULT 0.00");

// ✅ Wallet transactions audit log
$conn->query("CREATE TABLE IF NOT EXISTS wallet_transactions (
    id           INT PRIMARY KEY AUTO_INCREMENT,
    user_id      INT NOT NULL,
    type         ENUM('topup','payment') NOT NULL,
    amount       DECIMAL(12,2) NOT NULL,
    balance_after DECIMAL(12,2) NOT NULL,
    order_id     INT DEFAULT NULL,
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)  REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
)");

// ✅ Comments table
$conn->query("CREATE TABLE IF NOT EXISTS comments (
    id         INT PRIMARY KEY AUTO_INCREMENT,
    user_id    INT NOT NULL,
    username   VARCHAR(50) NOT NULL,
    message    TEXT NOT NULL,
    reply      TEXT DEFAULT NULL,
    status     ENUM('pending','replied') NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    replied_at TIMESTAMP NULL DEFAULT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
)");

// ✅ NEW: Riders table (max 5 riders, strict limit)
$conn->query("CREATE TABLE IF NOT EXISTS riders (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL UNIQUE,
    phone VARCHAR(20) NOT NULL UNIQUE,
    delivered_customer VARCHAR(100) DEFAULT 'N/A',
    order_id VARCHAR(50) DEFAULT 'N/A',
    customer_address TEXT,
    assigned_orders INT DEFAULT 0,
    status ENUM('Active','Inactive') DEFAULT 'Active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");

// ===== SEED DEFAULT DATA =====

// Default users
$check = $conn->query("SELECT id FROM users WHERE username='admin' LIMIT 1");
if ($check && $check->num_rows === 0) {
    $adminPass = password_hash('admin123', PASSWORD_DEFAULT);
    $custPass  = password_hash('customer123', PASSWORD_DEFAULT);
    $riderPass = password_hash('rider1234', PASSWORD_DEFAULT);
    $conn->query("INSERT INTO users (username,password,role,phone) VALUES
        ('admin','$adminPass','admin',''),
        ('customer','$custPass','customer',''),
        ('rider','$riderPass','delivery','0900000000')
    ");
}

// Default menu
$menuCheck = $conn->query("SELECT id FROM menu_items LIMIT 1");
if ($menuCheck && $menuCheck->num_rows === 0) {
    $conn->query("INSERT INTO menu_items (name,description,price,category,image_url,available) VALUES
        ('Margherita Pizza','Classic tomato and mozzarella',350.00,'Pizza','https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=500&q=60',1),
        ('Pepperoni Pizza','Spicy pepperoni with cheese',400.00,'Pizza','https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=500&q=60',1),
        ('Chicken Burger','Grilled chicken with lettuce and mayo',250.00,'Burger','https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=500&q=60',1),
        ('Veggie Burger','Plant-based patty with fresh veggies',200.00,'Burger','https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=500&q=60',1),
        ('Caesar Salad','Fresh greens with Caesar dressing',180.00,'Salad','https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=60',1),
        ('Injera with Wot','Traditional Ethiopian dish',300.00,'Habesha Foods','https://media.istockphoto.com/id/1182531336/photo/traditional-ethiopian-food.jpg?s=612x612&w=0&k=20&c=WdGozCqPNA8i3mO4j3UqjJ90h1yHh2f2vHk3r_QxV2o=',1),
        ('Coffee','Fresh Ethiopian coffee',50.00,'Beverages','https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=500&q=60',1),
        ('Shiro','Chickpea stew with injera',280.00,'Habesha Foods','https://media.istockphoto.com/id/1325372333/photo/shiro-wot-ethiopian-traditional-food.jpg?s=612x612&w=0&k=20&c=L2k3vj2x3x3x3x3x3x3x3x3x3x3x3x3x3x3x3x',1)
    ");
}

// ✅ Seed 5 default riders (STRICT LIMIT)
$riderCheck = $conn->query("SELECT COUNT(*) as cnt FROM riders");
$riderRow   = $riderCheck ? $riderCheck->fetch_assoc() : null;
$riderCount = $riderRow ? (int)$riderRow['cnt'] : 0;

if ($riderCount === 0) {
    $conn->query("INSERT INTO riders (name,phone,customer_address,status) VALUES
        ('Wondmagegn Yibeltal','0911111111','Bole, Addis Ababa','Active'),
        ('Brtukan Alemu','0922222222','Piassa, Addis Ababa','Active'),
        ('Abebe Kebede','0933333333','Megenagna, Addis Ababa','Active'),
        ('Tigist Haile','0944444444','CMC, Addis Ababa','Active'),
        ('Dawit Tesfaye','0955555555','Merkato, Addis Ababa','Active')
    ");
}

// NOTE: Do NOT close $conn — included files need it
?>
