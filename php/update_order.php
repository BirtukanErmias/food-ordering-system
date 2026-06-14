<?php
// update_order.php - Admin updates order status / payment status / delivery person
// POST { order_id, status?, payment_status?, delivery_person_id? }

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

if (empty($data['order_id'])) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "order_id is required"]);
    exit;
}

$orderId = (int)$data['order_id'];

// ─── Verify order exists ─────────────────────────────────────
$check = $conn->query("SELECT id FROM orders WHERE id = $orderId LIMIT 1");
if (!$check || $check->num_rows === 0) {
    http_response_code(404);
    echo json_encode(["status" => "error", "message" => "Order not found"]);
    exit;
}

// ─── Build SET clause dynamically ───────────────────────────
$allowedStatuses = ['Pending', 'Confirmed', 'Preparing', 'On the way', 'Delivered', 'Cancelled'];
$allowedPayment  = ['Pending', 'Paid', 'Failed'];

$setClauses = [];

if (!empty($data['status'])) {
    if (!in_array($data['status'], $allowedStatuses)) {
        http_response_code(400);
        echo json_encode(["status" => "error", "message" => "Invalid order status"]);
        exit;
    }
    $s = $conn->real_escape_string($data['status']);
    $setClauses[] = "status = '$s'";
}

if (!empty($data['payment_status'])) {
    if (!in_array($data['payment_status'], $allowedPayment)) {
        http_response_code(400);
        echo json_encode(["status" => "error", "message" => "Invalid payment status"]);
        exit;
    }
    $ps = $conn->real_escape_string($data['payment_status']);
    $setClauses[] = "payment_status = '$ps'";
}
if (array_key_exists('delivery_person_id', $data)) {
    if ($data['delivery_person_id'] === null || $data['delivery_person_id'] === '') {
        $setClauses[] = "delivery_person_id = NULL";
    } else {
        $dpId = (int)$data['delivery_person_id'];
        $setClauses[] = "delivery_person_id = $dpId";
    }
}

if (empty($setClauses)) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "No valid fields to update"]);
    exit;
}

$setSQL = implode(', ', $setClauses);
$sql    = "UPDATE orders SET $setSQL WHERE id = $orderId";

if ($conn->query($sql)) {
    echo json_encode([
        "status"   => "success",
        "message"  => "Order updated successfully",
        "order_id" => $orderId
    ]);
} else {
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => $conn->error]);
}

$conn->close();
?>
