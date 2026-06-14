<?php
// create_order.php - Customer places a new order
// POST { user_id, address, payment_method, items: [{item_id, item_name, quantity, price}] }

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST');
header('Access-Control-Allow-Headers: Content-Type');

include 'db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["status" => "error", "message" => "Method not allowed"]);
    exit;
}

$data = json_decode(file_get_contents('php://input'), true);

// ─── Validate required fields ───────────────────────────────
if ((empty($data['user_id']) && empty($data['username'])) || empty($data['address']) || empty($data['items'])) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "username/user_id, address, and items are required"]);
    exit;
}

// ─── Resolve user_id from username if needed ─────────────────
if (!empty($data['username']) && empty($data['user_id'])) {
    $uname = $conn->real_escape_string(trim($data['username']));
    $uRes  = $conn->query("SELECT id FROM users WHERE username = '$uname' LIMIT 1");
    if (!$uRes || $uRes->num_rows === 0) {
        http_response_code(404);
        echo json_encode(["status" => "error", "message" => "User not found"]);
        exit;
    }
    $data['user_id'] = $uRes->fetch_assoc()['id'];
}

$userId        = (int) $data['user_id'];
$address       = $conn->real_escape_string(trim($data['address']));
$paymentMethod = $conn->real_escape_string($data['payment_method'] ?? 'Cash');
$items         = $data['items'];

if (!is_array($items) || count($items) === 0) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "Cart is empty"]);
    exit;
}

// ─── Verify user exists ──────────────────────────────────────
$userCheck = $conn->query("SELECT id FROM users WHERE id = $userId LIMIT 1");
if (!$userCheck || $userCheck->num_rows === 0) {
    http_response_code(404);
    echo json_encode(["status" => "error", "message" => "User not found"]);
    exit;
}

// ─── Calculate total price ───────────────────────────────────
$totalPrice = 0;
foreach ($items as $item) {
    $qty   = max(1, (int)($item['quantity'] ?? 1));
    $price = (float)($item['price'] ?? 0);
    $totalPrice += $qty * $price;
}

// ─── Begin transaction ───────────────────────────────────────
$conn->begin_transaction();

try {
    // Insert into orders table
    $stmt = $conn->prepare(
        "INSERT INTO orders (user_id, total_price, status, payment_status, payment_method, address)
         VALUES (?, ?, 'Pending', 'Pending', ?, ?)"
    );
    $stmt->bind_param("idss", $userId, $totalPrice, $paymentMethod, $address);
    $stmt->execute();
    $orderId = $conn->insert_id;
    $stmt->close();

    // Insert each item into order_details
    $detailStmt = $conn->prepare(
        "INSERT INTO order_details (order_id, item_id, item_name, quantity, price_at_order)
         VALUES (?, ?, ?, ?, ?)"
    );

    foreach ($items as $item) {
        $itemId   = isset($item['item_id']) ? (int)$item['item_id'] : null;
        $itemName = $conn->real_escape_string($item['item_name'] ?? $item['name'] ?? 'Unknown');
        $qty      = max(1, (int)($item['quantity'] ?? 1));
        $price    = (float)($item['price'] ?? 0);

        $detailStmt->bind_param("iisid", $orderId, $itemId, $itemName, $qty, $price);
        $detailStmt->execute();
    }
    $detailStmt->close();

    $conn->commit();

    // ── Auto-create "new_order" notification for admin ────────
    $conn->query("CREATE TABLE IF NOT EXISTS notifications (
        id INT PRIMARY KEY AUTO_INCREMENT,
        order_id INT NOT NULL, event VARCHAR(50) NOT NULL,
        title VARCHAR(255), message TEXT,
        recipient VARCHAR(255) DEFAULT 'admin',
        is_read TINYINT(1) DEFAULT 0,
        sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )");
    $conn->query("ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_read TINYINT(1) DEFAULT 0");
    $conn->query("ALTER TABLE notifications ADD COLUMN IF NOT EXISTS title VARCHAR(255)");
    $conn->query("ALTER TABLE notifications ADD COLUMN IF NOT EXISTS message TEXT");

    $uRes2    = $conn->query("SELECT username FROM users WHERE id=$userId LIMIT 1");
    $uRow2    = $uRes2 ? $uRes2->fetch_assoc() : null;
    $uname    = $conn->real_escape_string($uRow2['username'] ?? 'Customer');
    $addrEsc  = $conn->real_escape_string($address);
    $notifTitle = $conn->real_escape_string("🛒 New Order #$orderId");
    $notifMsg   = $conn->real_escape_string("Order #$orderId by $uname — ".number_format($totalPrice,2)." Birr — Address: $address");
    $conn->query("INSERT INTO notifications (order_id,event,title,message,recipient)
                  VALUES ($orderId,'new_order','$notifTitle','$notifMsg','admin')");

    echo json_encode([
        "status"   => "success",
        "message"  => "Order placed successfully",
        "order_id" => $orderId,
        "total"    => $totalPrice
    ]);

} catch (Exception $e) {
    $conn->rollback();
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "Order failed: " . $e->getMessage()]);
}

$conn->close();
?>
