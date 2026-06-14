<?php
// force_paid.php - Force mark any order as Paid (for testing)
// GET ?order_id=XX
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
include 'db.php';

$orderId = isset($_GET['order_id']) ? (int)$_GET['order_id'] : 0;
if (!$orderId) {
    echo json_encode(["status"=>"error","message"=>"order_id required"]);
    exit;
}

// Check current status
$row = $conn->query("SELECT id, payment_status, status FROM orders WHERE id=$orderId LIMIT 1");
$before = $row ? $row->fetch_assoc() : null;

if (!$before) {
    echo json_encode(["status"=>"error","message"=>"Order #$orderId not found in DB"]);
    exit;
}

// Force update
$conn->query("UPDATE orders SET payment_status='Paid', status='Confirmed' WHERE id=$orderId");

// Verify update worked
$row2 = $conn->query("SELECT payment_status, status FROM orders WHERE id=$orderId LIMIT 1");
$after = $row2 ? $row2->fetch_assoc() : null;

echo json_encode([
    "status"         => "success",
    "order_id"       => $orderId,
    "before"         => $before,
    "after"          => $after,
    "update_worked"  => ($after['payment_status'] === 'Paid') ? "YES ✅" : "NO ❌"
]);

$conn->close();
?>
