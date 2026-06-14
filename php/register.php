<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
include 'db.php';

$data = json_decode(file_get_contents('php://input'), true);

if (isset($data['username']) && isset($data['password'])) {
    $user  = $conn->real_escape_string(trim($data['username']));
    $pass  = password_hash($data['password'], PASSWORD_DEFAULT);
    $role  = isset($data['role'])  ? $conn->real_escape_string($data['role'])  : 'customer';
    $phone = isset($data['phone']) ? $conn->real_escape_string($data['phone']) : '';

    // Validate role
    if (!in_array($role, ['admin', 'customer', 'delivery'])) {
        $role = 'customer';
    }

    // Check duplicate username
    $dup = $conn->query("SELECT id FROM users WHERE username = '$user' LIMIT 1");
    if ($dup && $dup->num_rows > 0) {
        echo json_encode(["status" => "error", "message" => "Username already taken"]);
        $conn->close();
        exit;
    }

    // New customers get 1000 Birr default balance
    $defaultBalance = ($role === 'customer') ? 1000.00 : 0.00;
    $sql = "INSERT INTO users (username, password, role, phone, balance) VALUES ('$user', '$pass', '$role', '$phone', $defaultBalance)";

    if ($conn->query($sql) === TRUE) {
        $newUserId = $conn->insert_id;
        // Log the welcome bonus in wallet_transactions
        if ($role === 'customer' && $defaultBalance > 0) {
            $conn->query("INSERT INTO wallet_transactions (user_id, type, amount, balance_after)
                          VALUES ($newUserId, 'topup', 1000.00, 1000.00)");
        }
        echo json_encode([
            "status"  => "success",
            "message" => "User registered!",
            "id"      => $newUserId
        ]);
    } else {
        echo json_encode(["status" => "error", "message" => $conn->error]);
    }
} else {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "username and password are required"]);
}

$conn->close();
?>