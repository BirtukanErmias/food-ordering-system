<?php
// update_menu.php - Admin adds a new menu item or edits an existing one
// POST { id?, name, description, price, category, image_url, available }
// If id is provided → UPDATE, otherwise → INSERT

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

// ─── Validate required fields ────────────────────────────────
if (empty($data['name']) || !isset($data['price'])) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "name and price are required"]);
    exit;
}

$name        = $conn->real_escape_string(trim($data['name']));
$description = $conn->real_escape_string(trim($data['description'] ?? ''));
$price       = (float)$data['price'];
$category    = $conn->real_escape_string(trim($data['category'] ?? ''));
$imageUrl    = $conn->real_escape_string(trim($data['image_url'] ?? ''));
$available   = isset($data['available']) ? (int)(bool)$data['available'] : 1;

if ($price <= 0) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "Price must be greater than 0"]);
    exit;
}

// ─── INSERT or UPDATE ────────────────────────────────────────
if (!empty($data['id'])) {
    // UPDATE existing item
    $id  = (int)$data['id'];
    $sql = "UPDATE menu_items SET
                name        = '$name',
                description = '$description',
                price       = $price,
                category    = '$category',
                image_url   = '$imageUrl',
                available   = $available
            WHERE id = $id";

    if ($conn->query($sql)) {
        if ($conn->affected_rows === 0) {
            http_response_code(404);
            echo json_encode(["status" => "error", "message" => "Menu item not found"]);
        } else {
            echo json_encode(["status" => "success", "message" => "Menu item updated", "id" => $id]);
        }
    } else {
        http_response_code(500);
        echo json_encode(["status" => "error", "message" => $conn->error]);
    }

} else {
    // INSERT new item
    $sql = "INSERT INTO menu_items (name, description, price, category, image_url, available)
            VALUES ('$name', '$description', $price, '$category', '$imageUrl', $available)";

    if ($conn->query($sql)) {
        echo json_encode([
            "status"  => "success",
            "message" => "Menu item added",
            "id"      => $conn->insert_id
        ]);
    } else {
        http_response_code(500);
        echo json_encode(["status" => "error", "message" => $conn->error]);
    }
}

$conn->close();
?>
