<?php
// add_rider.php - Admin adds a new delivery rider
// POST { name, phone, delivered_customer, order_id, customer_address, status, assigned_orders }

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST');
header('Access-Control-Allow-Headers: Content-Type');

include 'db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(["status"=>"error","message"=>"Method not allowed"]); exit;
}

$data = json_decode(file_get_contents('php://input'), true);

// ─── Strict limit: max 5 riders ──────────────────────────────
$countRes = $conn->query("SELECT COUNT(*) as cnt FROM riders");
$countRow = $countRes ? $countRes->fetch_assoc() : null;
$current  = $countRow ? (int)$countRow['cnt'] : 0;

if ($current >= 5) {
    http_response_code(403);
    echo json_encode([
        "status"  => "error",
        "message" => "Error: Maximum rider limit reached (Limit: 5). Delete an existing rider first.",
        "current" => $current,
        "limit"   => 5
    ]);
    exit;
}

// ─── Validate required fields ─────────────────────────────────
$name    = trim($data['name'] ?? '');
$phone   = trim($data['phone'] ?? '');
$address = trim($data['customer_address'] ?? $data['customerAddress'] ?? '');

if (empty($name) || empty($phone)) {
    http_response_code(400);
    echo json_encode(["status"=>"error","message"=>"name and phone are required"]);
    exit;
}

$nameEsc    = $conn->real_escape_string($name);
$phoneEsc   = $conn->real_escape_string($phone);
$custEsc    = $conn->real_escape_string($data['delivered_customer'] ?? $data['deliveredCustomer'] ?? 'N/A');
$orderIdEsc = $conn->real_escape_string($data['order_id'] ?? $data['orderId'] ?? 'N/A');
$addrEsc    = $conn->real_escape_string($address ?: 'N/A');
$status     = in_array($data['status'] ?? 'Active', ['Active','Inactive']) ? $data['status'] : 'Active';
$assigned   = (int)($data['assigned_orders'] ?? $data['assignedOrders'] ?? 0);

// ─── Duplicate checks ─────────────────────────────────────────
$dupName = $conn->query("SELECT id FROM riders WHERE name='$nameEsc' LIMIT 1");
if ($dupName && $dupName->num_rows > 0) {
    http_response_code(409);
    echo json_encode(["status"=>"error","message"=>"Rider name already exists"]);
    exit;
}

$dupPhone = $conn->query("SELECT id FROM riders WHERE phone='$phoneEsc' LIMIT 1");
if ($dupPhone && $dupPhone->num_rows > 0) {
    http_response_code(409);
    echo json_encode(["status"=>"error","message"=>"Phone number already registered"]);
    exit;
}

// ─── Insert ───────────────────────────────────────────────────
$sql = "INSERT INTO riders (name,phone,delivered_customer,order_id,customer_address,assigned_orders,status)
        VALUES ('$nameEsc','$phoneEsc','$custEsc','$orderIdEsc','$addrEsc',$assigned,'$status')";

if ($conn->query($sql)) {
    $newId = $conn->insert_id;
    $remaining = 5 - ($current + 1);

    // Log notification
    $notifTitle = $conn->real_escape_string("🏍️ New Rider: $name");
    $notifMsg   = $conn->real_escape_string("Rider $name ($phone) added. Address: $address. Slots remaining: $remaining");
    $conn->query("INSERT INTO notifications (order_id,event,title,message,recipient)
                  VALUES (0,'rider_added','$notifTitle','$notifMsg','admin')");

    echo json_encode([
        "status"    => "success",
        "message"   => "Rider added successfully",
        "id"        => $newId,
        "remaining" => $remaining
    ]);
} else {
    http_response_code(500);
    echo json_encode(["status"=>"error","message"=>$conn->error]);
}

$conn->close();
?>
