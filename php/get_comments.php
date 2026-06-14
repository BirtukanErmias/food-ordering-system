<?php
// get_comments.php
// GET ?user_id=N  → customer's own comments
// GET ?role=admin → all comments with username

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

$role   = isset($_GET['role'])    ? trim($_GET['role'])    : '';
$userId = isset($_GET['user_id']) ? (int)$_GET['user_id'] : 0;

if ($role === 'admin') {
    // Admin: return all comments ordered newest first
    $stmt = $conn->prepare(
        "SELECT id, user_id, username, message, reply, status, created_at, replied_at
         FROM comments
         ORDER BY created_at DESC"
    );
    $stmt->execute();
    $result = $stmt->get_result();
    $stmt->close();

    $comments = [];
    while ($row = $result->fetch_assoc()) {
        $comments[] = [
            "id"         => (int)$row['id'],
            "user_id"    => (int)$row['user_id'],
            "username"   => $row['username'],
            "message"    => $row['message'],
            "reply"      => $row['reply'],
            "status"     => $row['status'],
            "created_at" => $row['created_at'],
            "replied_at" => $row['replied_at'],
        ];
    }

    echo json_encode(["status" => "success", "comments" => $comments]);

} elseif ($userId > 0) {
    // Customer: return only their own comments
    $stmt = $conn->prepare(
        "SELECT id, message, reply, status, created_at, replied_at
         FROM comments
         WHERE user_id = ?
         ORDER BY created_at DESC"
    );
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $result = $stmt->get_result();
    $stmt->close();

    $comments = [];
    while ($row = $result->fetch_assoc()) {
        $comments[] = [
            "id"         => (int)$row['id'],
            "message"    => $row['message'],
            "reply"      => $row['reply'],
            "status"     => $row['status'],
            "created_at" => $row['created_at'],
            "replied_at" => $row['replied_at'],
        ];
    }

    echo json_encode(["status" => "success", "comments" => $comments]);

} else {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "Provide user_id or role=admin"]);
}

$conn->close();
?>
