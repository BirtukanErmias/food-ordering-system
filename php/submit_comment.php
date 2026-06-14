<?php
// submit_comment.php — POST { user_id, username, message }
// Saves comment and notifies admin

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

$data     = json_decode(file_get_contents('php://input'), true);
$userId   = isset($data['user_id'])  ? (int)$data['user_id']       : 0;
$username = isset($data['username']) ? trim($data['username'])      : '';
$message  = isset($data['message'])  ? $data['message']            : '';

if ($userId <= 0) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "user_id is required"]);
    exit;
}

// Validate message — must not be empty or whitespace-only
if (trim($message) === '') {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "Comment cannot be empty."]);
    exit;
}

$trimmedMessage = trim($message);

// Resolve username from DB if not provided
if (empty($username)) {
    $uStmt = $conn->prepare("SELECT username FROM users WHERE id = ? LIMIT 1");
    $uStmt->bind_param("i", $userId);
    $uStmt->execute();
    $uResult = $uStmt->get_result();
    $uStmt->close();
    if ($uResult->num_rows > 0) {
        $username = $uResult->fetch_assoc()['username'];
    } else {
        $username = 'Customer';
    }
}

// Insert comment
$stmt = $conn->prepare(
    "INSERT INTO comments (user_id, username, message, status) VALUES (?, ?, ?, 'pending')"
);
$stmt->bind_param("iss", $userId, $username, $trimmedMessage);

if (!$stmt->execute()) {
    $stmt->close();
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "Failed to save. Please try again."]);
    exit;
}

$commentId = $conn->insert_id;
$stmt->close();

// Insert admin notification
$notifTitle = $conn->real_escape_string("💬 New Comment from $username");
$notifMsg   = $conn->real_escape_string(mb_substr($trimmedMessage, 0, 120));
$conn->query("INSERT INTO notifications (order_id, event, title, message, recipient)
              VALUES (0, 'new_comment', '$notifTitle', '$notifMsg', 'admin')");

echo json_encode([
    "status"     => "success",
    "message"    => "Comment submitted",
    "comment_id" => $commentId
]);

$conn->close();
?>
