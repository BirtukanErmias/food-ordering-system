<?php
// reply_comment.php — POST { comment_id, reply }
// Admin saves reply to a comment and notifies the customer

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

$data      = json_decode(file_get_contents('php://input'), true);
$commentId = isset($data['comment_id']) ? (int)$data['comment_id'] : 0;
$reply     = isset($data['reply'])      ? $data['reply']           : '';

if ($commentId <= 0) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "comment_id is required"]);
    exit;
}

// Validate reply — must not be empty or whitespace-only
if (trim($reply) === '') {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "Reply cannot be empty."]);
    exit;
}

$trimmedReply = trim($reply);

// Fetch comment to get user_id and username
$fetchStmt = $conn->prepare("SELECT user_id, username FROM comments WHERE id = ? LIMIT 1");
$fetchStmt->bind_param("i", $commentId);
$fetchStmt->execute();
$fetchResult = $fetchStmt->get_result();
$fetchStmt->close();

if ($fetchResult->num_rows === 0) {
    http_response_code(404);
    echo json_encode(["status" => "error", "message" => "Comment not found"]);
    exit;
}

$commentRow = $fetchResult->fetch_assoc();
$customerId = (int)$commentRow['user_id'];
$username   = $commentRow['username'];

// Update comment with reply
$updateStmt = $conn->prepare(
    "UPDATE comments SET reply = ?, status = 'replied', replied_at = NOW() WHERE id = ?"
);
$updateStmt->bind_param("si", $trimmedReply, $commentId);

if (!$updateStmt->execute()) {
    $updateStmt->close();
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "Failed to save. Please try again."]);
    exit;
}
$updateStmt->close();

// Insert notification for the customer
$recipient  = (string)$customerId;
$notifTitle = $conn->real_escape_string("💬 Admin replied to your comment");
$notifMsg   = $conn->real_escape_string(mb_substr($trimmedReply, 0, 120));
$conn->query("INSERT INTO notifications (order_id, event, title, message, recipient)
              VALUES (0, 'comment_reply', '$notifTitle', '$notifMsg', '$recipient')");

echo json_encode(["status" => "success", "message" => "Reply saved"]);

$conn->close();
?>
