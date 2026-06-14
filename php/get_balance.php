<?php
// get_balance.php — GET ?user_id=N
// Returns { status: "success", balance: 250.00 }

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

$userId   = isset($_GET['user_id'])  ? (int)$_GET['user_id']      : 0;
$username = isset($_GET['username']) ? trim($_GET['username'])     : '';

if ($userId <= 0 && $username === '') {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "user_id or username is required"]);
    exit;
}

if ($userId > 0) {
    $stmt = $conn->prepare("SELECT balance FROM users WHERE id = ? LIMIT 1");
    $stmt->bind_param("i", $userId);
} else {
    $stmt = $conn->prepare("SELECT balance FROM users WHERE username = ? LIMIT 1");
    $stmt->bind_param("s", $username);
}
$stmt->execute();
$result = $stmt->get_result();
$stmt->close();

if ($result->num_rows === 0) {
    http_response_code(404);
    echo json_encode(["status" => "error", "message" => "User not found"]);
    exit;
}

$row = $result->fetch_assoc();
echo json_encode([
    "status"  => "success",
    "balance" => (float)$row['balance']
]);

$conn->close();
?>
