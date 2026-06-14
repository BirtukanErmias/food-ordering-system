<?php
// update_rider.php - Update rider assignment + send targeted DB notification
// POST { id, order_id?, customer_address?, delivered_customer?, status? }
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST');
header('Access-Control-Allow-Headers: Content-Type');
include 'db.php';

$data = json_decode(file_get_contents('php://input'), true);
$id   = (int)($data['id'] ?? 0);
if (!$id) { echo json_encode(["status"=>"error","message"=>"id required"]); exit; }

$sets = [];
if (isset($data['order_id']))           $sets[] = "order_id='".$conn->real_escape_string($data['order_id'])."'";
if (isset($data['customer_address']))   $sets[] = "customer_address='".$conn->real_escape_string($data['customer_address'])."'";
if (isset($data['delivered_customer'])) $sets[] = "delivered_customer='".$conn->real_escape_string($data['delivered_customer'])."'";
if (isset($data['status']))             $sets[] = "status='".$conn->real_escape_string($data['status'])."'";
if (isset($data['assigned_orders']))    $sets[] = "assigned_orders=".(int)$data['assigned_orders'];

if (empty($sets)) { echo json_encode(["status"=>"error","message"=>"Nothing to update"]); exit; }

if (!$conn->query("UPDATE riders SET ".implode(',',$sets)." WHERE id=$id")) {
    echo json_encode(["status"=>"error","message"=>$conn->error]);
    $conn->close();
    exit;
}

// ── Insert targeted notification for this specific rider ──────
// recipient = rider name (unique identifier for the rider)
$riderRow = $conn->query("SELECT name, phone FROM riders WHERE id=$id LIMIT 1");
$rider    = $riderRow ? $riderRow->fetch_assoc() : null;

if ($rider && isset($data['order_id']) && $data['order_id'] !== 'N/A') {
    $riderName  = $conn->real_escape_string($rider['name']);
    $orderId    = $conn->real_escape_string($data['order_id']);
    $address    = $conn->real_escape_string($data['customer_address'] ?? 'N/A');
    $customer   = $conn->real_escape_string($data['delivered_customer'] ?? 'N/A');

    $title = $conn->real_escape_string("🏍️ New Order Assigned to You!");
    $msg   = $conn->real_escape_string("Order #$orderId assigned to you. Customer: $customer. Address: $address");

    // recipient = rider name so delivery.js can filter by name
    $conn->query("INSERT INTO notifications (order_id, event, title, message, recipient, is_read)
                  VALUES ('$orderId', 'rider_assigned', '$title', '$msg', '$riderName', 0)");
}

echo json_encode(["status"=>"success","message"=>"Rider updated"]);
$conn->close();
?>
