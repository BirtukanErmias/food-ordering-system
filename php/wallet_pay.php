<?php
// wallet_pay.php — POST { user_id, address, items, payment_method: "Wallet" }
// Atomic wallet payment: deduct from customer, credit admin, create order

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

$userId  = isset($data['user_id']) ? (int)$data['user_id'] : 0;
$address = isset($data['address']) ? trim($data['address']) : '';
$items   = isset($data['items'])   ? $data['items']         : [];

if ($userId <= 0 || empty($address) || !is_array($items) || count($items) === 0) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "user_id, address, and items are required"]);
    exit;
}

// Calculate total price
$totalPrice = 0;
foreach ($items as $item) {
    $qty   = max(1, (int)($item['quantity'] ?? 1));
    $price = (float)($item['price'] ?? 0);
    $totalPrice += $qty * $price;
}

if ($totalPrice <= 0) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "Order total must be greater than zero"]);
    exit;
}

// Begin transaction
$conn->begin_transaction();

try {
    // Step 1: Lock customer row and read balance
    $balStmt = $conn->prepare("SELECT balance FROM users WHERE id = ? FOR UPDATE");
    $balStmt->bind_param("i", $userId);
    $balStmt->execute();
    $balResult = $balStmt->get_result();
    $balStmt->close();

    if ($balResult->num_rows === 0) {
        $conn->rollback();
        http_response_code(404);
        echo json_encode(["status" => "error", "message" => "User not found"]);
        exit;
    }

    $balRow  = $balResult->fetch_assoc();
    $balance = (float)$balRow['balance'];

    // Step 2: Check sufficient balance
    if ($balance < $totalPrice) {
        $conn->rollback();
        http_response_code(400);
        echo json_encode(["status" => "error", "message" => "Insufficient balance. Please top up your wallet."]);
        exit;
    }

    // Step 3: Deduct from customer
    $deductStmt = $conn->prepare("UPDATE users SET balance = balance - ? WHERE id = ?");
    $deductStmt->bind_param("di", $totalPrice, $userId);
    $deductStmt->execute();
    $deductStmt->close();

    $newBalance = $balance - $totalPrice;

    // Step 4: Credit admin (restaurant account)
    $creditStmt = $conn->prepare("UPDATE users SET balance = balance + ? WHERE username = 'admin'");
    $creditStmt->bind_param("d", $totalPrice);
    $creditStmt->execute();
    $creditStmt->close();

    // Step 5: Insert order
    $paymentMethod = 'Wallet';
    $orderStmt = $conn->prepare(
        "INSERT INTO orders (user_id, total_price, status, payment_status, payment_method, address)
         VALUES (?, ?, 'Pending', 'Paid', 'Wallet', ?)"
    );
    $orderStmt->bind_param("ids", $userId, $totalPrice, $address);
    $orderStmt->execute();
    $orderId = $conn->insert_id;
    $orderStmt->close();

    // Step 6: Insert order details
    $detailStmt = $conn->prepare(
        "INSERT INTO order_details (order_id, item_id, item_name, quantity, price_at_order)
         VALUES (?, ?, ?, ?, ?)"
    );
    foreach ($items as $item) {
        $itemId   = isset($item['item_id']) ? (int)$item['item_id'] : null;
        $itemName = isset($item['item_name']) ? $item['item_name'] : (isset($item['name']) ? $item['name'] : 'Unknown');
        $qty      = max(1, (int)($item['quantity'] ?? 1));
        $price    = (float)($item['price'] ?? 0);
        $detailStmt->bind_param("iisid", $orderId, $itemId, $itemName, $qty, $price);
        $detailStmt->execute();
    }
    $detailStmt->close();

    // Log wallet transaction for customer
    $logStmt = $conn->prepare(
        "INSERT INTO wallet_transactions (user_id, type, amount, balance_after, order_id) VALUES (?, 'payment', ?, ?, ?)"
    );
    $logStmt->bind_param("iddi", $userId, $totalPrice, $newBalance, $orderId);
    $logStmt->execute();
    $logStmt->close();

    // Commit
    $conn->commit();

    // Step 7: Insert admin notification (outside transaction — non-critical)
    $uRes     = $conn->query("SELECT username FROM users WHERE id=$userId LIMIT 1");
    $uRow     = $uRes ? $uRes->fetch_assoc() : null;
    $uname    = $conn->real_escape_string($uRow['username'] ?? 'Customer');
    $addrEsc  = $conn->real_escape_string($address);
    $notifTitle = $conn->real_escape_string("💳 Wallet Payment — Order #$orderId");
    $notifMsg   = $conn->real_escape_string("Order #$orderId by $uname — ".number_format($totalPrice,2)." Birr (Wallet) — $address");
    $conn->query("INSERT INTO notifications (order_id, event, title, message, recipient)
                  VALUES ($orderId, 'new_order', '$notifTitle', '$notifMsg', 'admin')");

    echo json_encode([
        "status"      => "success",
        "message"     => "Payment successful",
        "order_id"    => $orderId,
        "new_balance" => $newBalance
    ]);

} catch (Exception $e) {
    $conn->rollback();
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "Payment failed. Please try again."]);
}

$conn->close();
?>
