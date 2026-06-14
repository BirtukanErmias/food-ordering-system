<?php
// mark_notifications_read.php - Mark all admin notifications as read
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST');
include 'db.php';

$conn->query("UPDATE notifications SET is_read=1 WHERE recipient='admin'");

echo json_encode(["status"=>"success","message"=>"All notifications marked as read"]);
$conn->close();
?>
