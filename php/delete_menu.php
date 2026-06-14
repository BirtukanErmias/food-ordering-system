<?php
// delete_menu.php - Admin deletes a menu item
// POST { id }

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

if (empty($data['id'])) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "id is required"]);
    exit;
}

$id = (int)$data['id'];

// Check item exists
$check = $conn->query("SELECT id FROM menu_items WHERE id = $id LIMIT 1");
if (!$check || $check->num_rows === 0) {
    http_response_code(404);
    echo json_encode(["status" => "error", "message" => "Menu item not found"]);
    exit;
}

// Soft delete: mark as unavailable instead of hard delete
// (preserves order_details history)
if ($conn->query("UPDATE menu_items SET available = 0 WHERE id = $id")) {
    echo json_encode(["status" => "success", "message" => "Menu item removed", "id" => $id]);
} else {
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => $conn->error]);
}

$conn->close();
?>
