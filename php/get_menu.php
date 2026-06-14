<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
include 'db.php';

$sql = "SELECT * FROM menu_items WHERE available = 1 ORDER BY category, name";
$result = $conn->query($sql);

$menu = [];
if ($result && $result->num_rows > 0) {
    while ($row = $result->fetch_assoc()) {
        $row['id']        = (int)$row['id'];
        $row['price']     = (float)$row['price'];
        $row['available'] = (bool)$row['available'];
        $menu[] = $row;
    }
}

echo json_encode($menu);
$conn->close();
?>