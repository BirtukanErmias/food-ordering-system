<?php
// get_wallet_history.php — GET ?user_id=N
// Returns wallet transaction history for a customer

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
include 'db.php';

$userId = isset($_GET['user_id']) ? (int)$_GET['user_id'] : 0;
if ($userId <= 0) {
    echo json_encode(["status" => "error", "message" => "user_id required"]);
    exit;
}

$stmt = $conn->prepare(
    "SELECT id, type, amount, balance_after, order_id, created_at
     FROM wallet_transactions
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT 50"
);
$stmt->bind_param("i", $userId);
$stmt->execute();
$result = $stmt->get_result();
$stmt->close();

$transactions = [];
while ($row = $result->fetch_assoc()) {
    $transactions[] = [
        "id"           => (int)$row['id'],
        "type"         => $row['type'],
        "amount"       => (float)$row['amount'],
        "balance_after"=> (float)$row['balance_after'],
        "order_id"     => $row['order_id'] ? (int)$row['order_id'] : null,
        "created_at"   => $row['created_at'],
    ];
}

echo json_encode(["status" => "success", "transactions" => $transactions]);
$conn->close();
?>
