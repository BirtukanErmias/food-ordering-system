<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
include 'db.php';

$data = json_decode(file_get_contents('php://input'), true);

if (isset($data['username']) && isset($data['password'])) {
    $user     = trim($data['username']);
    $password = $data['password'];

    // Use prepared statement for better performance & security
    $stmt = $conn->prepare("SELECT id, password, username, role, phone FROM users WHERE username = ? LIMIT 1");
    if (!$stmt) {
        http_response_code(500);
        echo json_encode(["success" => false, "message" => "Query preparation failed"]);
        exit;
    }
    
    $stmt->bind_param('s', $user);
    $stmt->execute();
    $result = $stmt->get_result();

    if ($result && $result->num_rows > 0) {
        $userData = $result->fetch_assoc();
        if (password_verify($password, $userData['password'])) {
            echo json_encode([
                "success" => true,
                "user" => [
                    "id"       => (int)$userData['id'],
                    "username" => $userData['username'],
                    "userType" => $userData['role'],
                    "phone"    => $userData['phone']
                ]
            ]);
        } else {
            echo json_encode(["success" => false, "message" => "Incorrect password"]);
        }
    } else {
        echo json_encode(["success" => false, "message" => "User not found"]);
    }
    $stmt->close();
} else {
    http_response_code(400);
    echo json_encode(["success" => false, "message" => "username and password are required"]);
}

$conn->close();
?>