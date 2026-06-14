<?php
// get_notifications.php - Fetch latest notifications for admin
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
include 'db.php';

// Ensure table exists with is_read column
$conn->query("CREATE TABLE IF NOT EXISTS notifications (
    id       INT PRIMARY KEY AUTO_INCREMENT,
    order_id INT NOT NULL,
    event    VARCHAR(50) NOT NULL,
    title    VARCHAR(255),
    message  TEXT,
    recipient VARCHAR(255) DEFAULT 'admin',
    is_read  TINYINT(1) DEFAULT 0,
    sent_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");
// Add is_read column if missing (for older installs)
$conn->query("ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_read TINYINT(1) DEFAULT 0");
$conn->query("ALTER TABLE notifications ADD COLUMN IF NOT EXISTS title VARCHAR(255)");
$conn->query("ALTER TABLE notifications ADD COLUMN IF NOT EXISTS message TEXT");

$result = $conn->query("
    SELECT id, order_id, event, title, message, is_read,
           DATE_FORMAT(sent_at, '%d/%m/%Y %H:%i') AS sent_at
    FROM notifications
    WHERE recipient = 'admin'
    ORDER BY sent_at DESC
    LIMIT 50
");

$notifications = [];
while ($row = $result->fetch_assoc()) {
    $notifications[] = [
        "id"       => (int)$row['id'],
        "order_id" => (int)$row['order_id'],
        "event"    => $row['event'],
        "title"    => $row['title'] ?: ucfirst(str_replace('_',' ',$row['event'])),
        "message"  => $row['message'] ?: "Order #{$row['order_id']} — {$row['event']}",
        "is_read"  => (int)$row['is_read'],
        "sent_at"  => $row['sent_at'],
    ];
}

$unread = array_sum(array_column($notifications, 'is_read') === array_fill(0, count($notifications), 0)
    ? array_column($notifications, 'is_read')
    : array_map(fn($n) => $n['is_read'] === 0 ? 1 : 0, $notifications));

echo json_encode([
    "status"        => "success",
    "notifications" => $notifications,
    "unread_count"  => count(array_filter($notifications, fn($n) => !$n['is_read']))
]);

$conn->close();
?>
