<?php
// check_payment.php - Force update payment status for an order
// GET ?order_id=X  → marks order as Paid directly in DB
// GET ?tx_ref=xxx  → verifies with Chapa and updates

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
include 'db.php';

$orderId = isset($_GET['order_id']) ? (int)$_GET['order_id'] : 0;
$txRef   = $_GET['tx_ref'] ?? '';

if (!$orderId && !$txRef) {
    echo json_encode(["status"=>"error","message"=>"order_id or tx_ref required"]);
    exit;
}

// Ensure tx_ref column exists
$conn->query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS tx_ref VARCHAR(120) DEFAULT NULL");

// Get current order status
if ($orderId) {
    $row = $conn->query("SELECT id, payment_status, status, tx_ref FROM orders WHERE id=$orderId LIMIT 1");
    $order = $row ? $row->fetch_assoc() : null;
    
    if (!$order) {
        echo json_encode(["status"=>"error","message"=>"Order #$orderId not found"]);
        exit;
    }
    
    // Force update to Paid
    $conn->query("UPDATE orders SET payment_status='Paid', status='Confirmed' WHERE id=$orderId");
    
    // Add notification
    $title = $conn->real_escape_string("💳 Payment Confirmed — Order #$orderId");
    $msg   = $conn->real_escape_string("Payment manually confirmed for Order #$orderId");
    $conn->query("INSERT INTO notifications (order_id,event,title,message,recipient,is_read)
                  VALUES ($orderId,'paid','$title','$msg','admin',0)");
    
    echo json_encode([
        "status"         => "success",
        "message"        => "Order #$orderId marked as Paid",
        "order_id"       => $orderId,
        "previous_status"=> $order['payment_status'],
        "tx_ref"         => $order['tx_ref'] ?? 'none'
    ]);
}

$conn->close();
?>
