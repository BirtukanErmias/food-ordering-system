<?php
// get_riders.php - Fetch all riders from riders table
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
include 'db.php';

$result = $conn->query("SELECT * FROM riders ORDER BY id ASC");
$riders = [];
while ($row = $result->fetch_assoc()) {
    $riders[] = [
        "id"                => (int)$row['id'],
        "name"              => $row['name'],
        "phone"             => $row['phone'],
        "deliveredCustomer" => $row['delivered_customer'],
        "orderId"           => $row['order_id'],
        "customerAddress"   => $row['customer_address'],
        "assignedOrders"    => (int)$row['assigned_orders'],
        "status"            => $row['status'],
        "createdAt"         => $row['created_at'],
    ];
}

$countRes = $conn->query("SELECT COUNT(*) as cnt FROM riders");
$cnt      = $countRes ? (int)$countRes->fetch_assoc()['cnt'] : 0;

echo json_encode([
    "status"    => "success",
    "riders"    => $riders,
    "count"     => $cnt,
    "limit"     => 5,
    "remaining" => max(0, 5 - $cnt)
]);
$conn->close();
?>
