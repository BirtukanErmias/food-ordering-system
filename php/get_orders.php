<?php
// get_orders.php - Fetch orders
// GET ?user_id=X          → customer sees their own orders
// GET ?role=admin          → admin sees ALL orders
// GET ?role=delivery       → delivery sees Pending / On the way orders

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET');
header('Access-Control-Allow-Headers: Content-Type');

include 'db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(["status" => "error", "message" => "Method not allowed"]);
    exit;
}

$role   = isset($_GET['role'])     ? $conn->real_escape_string($_GET['role'])     : '';
$userId = isset($_GET['user_id'])  ? (int)$_GET['user_id']                        : 0;
$orderId= isset($_GET['order_id']) ? (int)$_GET['order_id']                       : 0;

// ─── Build WHERE clause ──────────────────────────────────────
if ($role === 'admin') {
    $where = "1=1";
} elseif ($role === 'delivery') {
    $where = "o.status IN ('Pending','Confirmed','Preparing','On the way')";
} elseif ($orderId > 0) {
    $where = "o.id = $orderId";   // single order by ID (for receipt)
} elseif ($userId > 0) {
    $where = "o.user_id = $userId";
} else {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "Provide user_id, order_id, or role parameter"]);
    exit;
}

// ─── Fetch orders with customer username ─────────────────────
$sql = "
    SELECT
        o.id,
        o.user_id,
        u.username,
        u.phone,
        o.total_price,
        o.status,
        o.payment_status,
        o.payment_method,
        o.address,
        o.delivery_person_id,
        d.username AS delivery_person_name,
        o.order_date
    FROM orders o
    JOIN users u ON u.id = o.user_id
    LEFT JOIN users d ON d.id = o.delivery_person_id
    WHERE $where
    ORDER BY o.order_date DESC
";

$result = $conn->query($sql);

if (!$result) {
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => $conn->error]);
    exit;
}

$orders = [];
while ($row = $result->fetch_assoc()) {
    $orderId = (int)$row['id'];

    // Fetch order details (items) for each order
    $detailSql = "
        SELECT od.id, od.item_id, od.item_name, od.quantity, od.price_at_order
        FROM order_details od
        WHERE od.order_id = $orderId
    ";
    $detailResult = $conn->query($detailSql);
    $items = [];
    while ($detail = $detailResult->fetch_assoc()) {
        $items[] = [
            "id"             => (int)$detail['id'],
            "item_id"        => $detail['item_id'] ? (int)$detail['item_id'] : null,
            "item_name"      => $detail['item_name'],
            "quantity"       => (int)$detail['quantity'],
            "price_at_order" => (float)$detail['price_at_order']
        ];
    }

    $orders[] = [
        "id"                   => $orderId,
        "user_id"              => (int)$row['user_id'],
        "username"             => $row['username'],
        "phone"                => $row['phone'] ?? "",
        "total_price"          => (float)$row['total_price'],
        "status"               => $row['status'],
        "payment_status"       => $row['payment_status'],
        "payment_method"       => $row['payment_method'],
        "address"              => $row['address'],
        "delivery_person_id"   => $row['delivery_person_id'] ? (int)$row['delivery_person_id'] : null,
        "delivery_person_name" => $row['delivery_person_name'],
        "order_date"           => $row['order_date'],
        "items"                => $items
    ];
}

echo json_encode(["status" => "success", "orders" => $orders]);
$conn->close();
?>
