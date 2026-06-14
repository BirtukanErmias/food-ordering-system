<?php
// chapa_payment.php - Initiate Chapa payment for an order
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }

include 'db.php';
include 'chapa_config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(["status"=>"error","message"=>"Method not allowed"]); exit;
}

$data = json_decode(file_get_contents('php://input'), true);
if (empty($data['order_id']) || empty($data['amount'])) {
    echo json_encode(["status"=>"error","message"=>"order_id and amount required"]); exit;
}

$CHAPA_SECRET_KEY = "CHASECK_TEST-204RL0hEeznJzfKTQyh9Bp8uIKnQN11l";
$CHAPA_API_URL    = "https://api.chapa.co/v1/transaction/initialize";

$orderId   = (int)$data['order_id'];
$amount    = (float)$data['amount'];

$email     = filter_var($data['email'] ?? '', FILTER_SANITIZE_EMAIL);
if (!$email || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $email = "customer{$orderId}@gmail.com";
}
$firstName = preg_replace('/[^a-zA-Z\s]/', '', $data['first_name'] ?? 'Customer') ?: 'Customer';
$lastName  = preg_replace('/[^a-zA-Z\s]/', '', $data['last_name']  ?? 'User') ?: 'User';

$phone = preg_replace('/[^0-9+]/', '', $data['phone'] ?? '');
if (substr($phone,0,4)==='+251') $phone = '0'.substr($phone,4);
elseif (substr($phone,0,3)==='251' && strlen($phone)===12) $phone = '0'.substr($phone,3);
if (!preg_match('/^0[97]\d{8}$/', $phone)) $phone = "0900123456";

$txRef = "FOOD-" . $orderId . "-" . time() . "-" . rand(100,999);

// Build URLs using config helper
$urls = getChapaUrls(
    'chapa_payment.php',
    "index.html?order_id={$orderId}&payment=success&tx_ref=" . urlencode($txRef),
    'php/chapa_verify.php'
);

$payload = [
    "amount"          => number_format($amount, 2, '.', ''),
    "currency"        => "ETB",
    "email"           => $email,
    "first_name"      => $firstName,
    "last_name"       => $lastName,
    "phone_number"    => $phone,
    "tx_ref"          => $txRef,
    "callback_url"    => $urls['callback_url'],
    "return_url"      => $urls['return_url'],
    "payment_options" => "telebirr,mpesa,cbebirr,ebirr,amole,awash,bank",
    "customization"   => [
        "title"       => "Food Payment",
        "description" => sanitizeChapaDescription("Order $orderId payment")
    ]
];

$ch = curl_init($CHAPA_API_URL);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => json_encode($payload),
    CURLOPT_HTTPHEADER     => [
        "Authorization: Bearer $CHAPA_SECRET_KEY",
        "Content-Type: application/json"
    ],
    CURLOPT_TIMEOUT        => 30,
    CURLOPT_CONNECTTIMEOUT => 15,
    CURLOPT_SSL_VERIFYPEER => false,
    CURLOPT_SSL_VERIFYHOST => 0,
    CURLOPT_FOLLOWLOCATION => true,
]);

$response  = curl_exec($ch);
$httpCode  = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

if ($curlError) {
    echo json_encode(["status"=>"error","message"=>"cURL: $curlError"]); exit;
}

$result = json_decode($response, true);

if ($httpCode === 200 && isset($result['data']['checkout_url'])) {
    $txEsc = $conn->real_escape_string($txRef);
    $conn->query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS tx_ref VARCHAR(120) DEFAULT NULL");
    $conn->query("UPDATE orders SET tx_ref='$txEsc' WHERE id=$orderId");

    echo json_encode([
        "status"       => "success",
        "checkout_url" => $result['data']['checkout_url'],
        "tx_ref"       => $txRef
    ]);
} else {
    $errMsg = "Chapa error (HTTP $httpCode)";
    if (!empty($result['message'])) {
        $errMsg = is_string($result['message'])
            ? $result['message']
            : implode(' | ', array_map(
                fn($f,$v) => "$f: ".(is_array($v)?implode(', ',$v):$v),
                array_keys($result['message']),
                $result['message']
              ));
    }
    echo json_encode(["status"=>"error","message"=>$errMsg,"raw"=>$result]);
}

$conn->close();
?>
