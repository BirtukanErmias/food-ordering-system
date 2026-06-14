<?php
// send_notification.php - In-app + email notification system
// POST { order_id, event, message? }
// Events: "delivered" | "confirmed" | "preparing" | "on_the_way" | "paid" | "new_order"

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST');
header('Access-Control-Allow-Headers: Content-Type');

include 'db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(["status"=>"error","message"=>"Method not allowed"]); exit;
}

$data    = json_decode(file_get_contents('php://input'), true);
$orderId = (int)($data['order_id'] ?? 0);
$event   = $conn->real_escape_string($data['event'] ?? 'delivered');

// Allow custom title/message for non-order events (e.g. rider_added)
$customTitle   = $data['custom_title']   ?? null;
$customMessage = $data['custom_message'] ?? null;

if ($orderId <= 0) {
    echo json_encode(["status"=>"error","message"=>"order_id required"]); exit;
}

// ── Fetch order details ───────────────────────────────────────
$sql = "
    SELECT o.id, o.total_price, o.status, o.payment_status,
           o.payment_method, o.address, o.order_date,
           u.username, u.phone AS customer_phone
    FROM orders o
    JOIN users u ON u.id = o.user_id
    WHERE o.id = $orderId LIMIT 1
";
$res   = $conn->query($sql);
$order = $res ? $res->fetch_assoc() : null;

if (!$order) {
    echo json_encode(["status"=>"error","message"=>"Order not found"]); exit;
}

// ── Fetch items ───────────────────────────────────────────────
$itemsRes  = $conn->query("SELECT item_name, quantity, price_at_order FROM order_details WHERE order_id=$orderId");
$itemsList = [];
while ($row = $itemsRes->fetch_assoc()) {
    $itemsList[] = $row['quantity']."x ".$row['item_name']." (".number_format($row['price_at_order'],2)." Birr)";
}
$itemsText = implode(", ", $itemsList) ?: "N/A";

// ── Notification templates ────────────────────────────────────
$templates = [
    "new_order"   => ["icon"=>"🛒", "title"=>"New Order Received",      "body"=>"Order #{$orderId} placed by {$order['username']} — {$itemsText} — Total: ".number_format($order['total_price'],2)." Birr"],
    "confirmed"   => ["icon"=>"✅", "title"=>"Order Confirmed",          "body"=>"Order #{$orderId} for {$order['username']} has been confirmed."],
    "preparing"   => ["icon"=>"👨‍🍳","title"=>"Order Being Prepared",     "body"=>"Order #{$orderId} is now being prepared in the kitchen."],
    "on_the_way"  => ["icon"=>"🛵", "title"=>"Order On The Way",         "body"=>"Order #{$orderId} is on the way to {$order['address']}."],
    "delivered"   => ["icon"=>"📦", "title"=>"Order Delivered",          "body"=>"Order #{$orderId} has been delivered to {$order['username']} at {$order['address']}."],
    "paid"        => ["icon"=>"💳", "title"=>"Payment Received",         "body"=>"Payment for Order #{$orderId} confirmed via {$order['payment_method']} — ".number_format($order['total_price'],2)." Birr."],
    "rider_added" => ["icon"=>"🏍️", "title"=>"New Rider Added",          "body"=>"A new rider has been registered."],
];

// Use custom title/message if provided (for non-order events)
if ($customTitle && $customMessage) {
    $subject = $conn->real_escape_string($customTitle);
    $body    = $conn->real_escape_string($customMessage);
} else {
    $tpl     = $templates[$event] ?? $templates["delivered"];
    $subject = $tpl['icon']." ".$tpl['title']." — Order #{$orderId}";
    $body    = $tpl['body'];
}

// ── Log to DB notifications table ────────────────────────────
$conn->query("CREATE TABLE IF NOT EXISTS notifications (
    id         INT PRIMARY KEY AUTO_INCREMENT,
    order_id   INT NOT NULL,
    event      VARCHAR(50) NOT NULL,
    title      VARCHAR(255),
    message    TEXT,
    recipient  VARCHAR(255),
    is_read    TINYINT(1) DEFAULT 0,
    sent_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");

$titleEsc = $conn->real_escape_string($subject);
$bodyEsc  = $conn->real_escape_string($body);
$conn->query("INSERT INTO notifications (order_id, event, title, message, recipient)
              VALUES ($orderId, '$event', '$titleEsc', '$bodyEsc', 'admin')");

// ── Try email (optional — works if SMTP configured) ───────────
$adminEmail = "admin@yourrestaurant.com";
$headers    = "From: FoodApp <noreply@foodapp.com>\r\nContent-Type: text/plain; charset=UTF-8\r\n";
$fullBody   = "=== FOOD ORDER NOTIFICATION ===\n\n{$body}\n\nDate: ".date('d/m/Y H:i')."\nAddress: {$order['address']}\nPayment: {$order['payment_method']} ({$order['payment_status']})\n\nItems: {$itemsText}\n\n=== END ===";
$mailSent   = @mail($adminEmail, $subject, $fullBody, $headers);

echo json_encode([
    "status"    => "success",
    "event"     => $event,
    "title"     => $subject,
    "message"   => $body,
    "mail_sent" => $mailSent,
    "order_id"  => $orderId
]);

$conn->close();
?>
