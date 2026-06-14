<?php
// delete_rider.php - Delete a rider from riders table
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST');
header('Access-Control-Allow-Headers: Content-Type');
include 'db.php';

$data = json_decode(file_get_contents('php://input'), true);
$id   = (int)($data['id'] ?? 0);

if (!$id) {
    echo json_encode(["status"=>"error","message"=>"id required"]); exit;
}

if ($conn->query("DELETE FROM riders WHERE id=$id")) {
    echo json_encode(["status"=>"success","message"=>"Rider deleted"]);
} else {
    echo json_encode(["status"=>"error","message"=>$conn->error]);
}
$conn->close();
?>
