<?php
// get_users_balance.php — Returns all customers with their wallet balances
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
include 'db.php';

$result = $conn->query(
    "SELECT id AS user_id, username, balance
     FROM users
     WHERE role = 'customer'
     ORDER BY username ASC"
);

$users = [];
while ($row = $result->fetch_assoc()) {
    $users[] = [
        "user_id"  => (int)$row['user_id'],
        "username" => $row['username'],
        "balance"  => (float)$row['balance'],
    ];
}

echo json_encode(["status" => "success", "users" => $users]);
$conn->close();
?>
