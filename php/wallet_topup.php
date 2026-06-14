<?php
// wallet_topup.php — Admin-only: POST { user_id, amount }
// Adds amount to user's balance and logs to wallet_transactions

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

$userId = isset($data['user_id']) ? (int)$data['user_id'] : 0;
$amount = isset($data['amount'])  ? (float)$data['amount'] : 0;

if ($userId <= 0) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "user_id is required"]);
    exit;
}

if ($amount <= 0) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "Top-up amount must be greater than zero."]);
    exit;
}

// Check user exists
$checkStmt = $conn->prepare("SELECT id, balance FROM users WHERE id = ? LIMIT 1");
$checkStmt->bind_param("i", $userId);
$checkStmt->execute();
$checkResult = $checkStmt->get_result();
$checkStmt->close();

if ($checkResult->num_rows === 0) {
    http_response_code(404);
    echo json_encode(["status" => "error", "message" => "User not found."]);
    exit;
}

$userRow    = $checkResult->fetch_assoc();
$oldBalance = (float)$userRow['balance'];
$newBalance = $oldBalance + $amount;

// Update balance
$updateStmt = $conn->prepare("UPDATE users SET balance = balance + ? WHERE id = ?");
$updateStmt->bind_param("di", $amount, $userId);
if (!$updateStmt->execute()) {
    $updateStmt->close();
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "Top-up failed. Please try again."]);
    exit;
}
$updateStmt->close();

// Log transaction
$logStmt = $conn->prepare(
    "INSERT INTO wallet_transactions (user_id, type, amount, balance_after) VALUES (?, 'topup', ?, ?)"
);
$logStmt->bind_param("idd", $userId, $amount, $newBalance);
$logStmt->execute();
$logStmt->close();

echo json_encode([
    "status"      => "success",
    "message"     => "Top-up successful",
    "new_balance" => $newBalance
]);

$conn->close();
?>
