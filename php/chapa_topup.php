<?php
// chapa_topup.php — Initiate Chapa payment for wallet top-up
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }

include 'db.php';
include 'chapa_config.php';

$data = json_decode(file_get_contents('php://input'), true);

$userId = isset($data['user_id']) ? (int)$data['user_id'] : 0;
$amount = isset($data['amount'])  ? (float)$data['amount'] : 0;

if ($userId <= 0 || $amount <= 0) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "user_id and amount are required"]);
    exit;
}

$uRow = $conn->query("SELECT id, username FROM users WHERE id=$userId LIMIT 1");
$user = $uRow ? $uRow->fetch_assoc() : null;
if (!$user) {
    http_response_code(404);
    echo json_encode(["status" => "error", "message" => "User not found"]);
    exit;
}

$CHAPA_SECRET_KEY = "CHASECK_TEST-204RL0hEeznJzfKTQyh9Bp8uIKnQN11l";
$CHAPA_API_URL    = "https://api.chapa.co/v1/transaction/initialize";

$email = filter_var($data['email'] ?? '', FILTER_SANITIZE_EMAIL);
if (!$email || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $email = preg_replace('/[^a-zA-Z0-9]/', '', $user['username']) . "@gmail.com";
}
$firstName = preg_replace('/[^a-zA-Z\s]/', '', $data['first_name'] ?? $user['username']) ?: 'Customer';
$lastName  = preg_replace('/[^a-zA-Z\s]/', '', $data['last_name']  ?? 'User') ?: 'User';

$phone = preg_replace('/[^0-9+]/', '', $data['phone'] ?? '');
if (substr($phone,0,4)==='+251') $phone = '0'.substr($phone,4);
elseif (substr($phone,0,3)==='251' && strlen($phone)===12) $phone = '0'.substr($phone,3);
if (!preg_match('/^0[97]\d{8}$/', $phone)) $phone = "0900123456";

$txRef = "TOPUP-" . $userId . "-" . time() . "-" . rand(100,999);

$urls = getChapaUrls(
    'chapa_topup.php',
    "index.html?topup=success&user_id={$userId}&tx_ref=" . urlencode($txRef) . "&amount={$amount}",
    'php/chapa_topup_verify.php'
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
        "title"       => "Wallet Top-Up",
        "description" => sanitizeChapaDescription("Add " . number_format($amount, 2) . " ETB to wallet")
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
    CURLOPT_SSL_VERIFYPEER => false,
    CURLOPT_SSL_VERIFYHOST => 0,
]);

$response  = curl_exec($ch);
$httpCode  = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

if ($curlError) {
    echo json_encode(["status" => "error", "message" => "Connection error: $curlError"]);
    exit;
}

$result = json_decode($response, true);

if ($httpCode === 200 && isset($result['data']['checkout_url'])) {
    $txEsc = $conn->real_escape_string($txRef);
    $conn->query("CREATE TABLE IF NOT EXISTS topup_pending (
        id INT PRIMARY KEY AUTO_INCREMENT,
        user_id INT NOT NULL,
        tx_ref VARCHAR(120) NOT NULL UNIQUE,
        amount DECIMAL(12,2) NOT NULL,
        status ENUM('pending','completed','failed') DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )");
    $conn->query("INSERT INTO topup_pending (user_id, tx_ref, amount) VALUES ($userId, '$txEsc', $amount)");

    echo json_encode([
        "status"       => "success",
        "checkout_url" => $result['data']['checkout_url'],
        "tx_ref"       => $txRef
    ]);
} else {
    $errMsg = "Chapa error (HTTP $httpCode)";
    if (!empty($result['message'])) {
        $errMsg = is_string($result['message']) ? $result['message']
            : implode(' | ', array_map(
                fn($f,$v) => "$f: ".(is_array($v)?implode(', ',$v):$v),
                array_keys($result['message']), $result['message']
              ));
    }
    echo json_encode(["status" => "error", "message" => $errMsg]);
}

$conn->close();
?>
