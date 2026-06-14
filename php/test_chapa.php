<?php
// test_chapa.php - Full diagnostic + live Chapa API test
// Open: http://localhost/food_order/php_min_project1/php/test_chapa.php

header('Content-Type: application/json');

$CHAPA_SECRET_KEY = "CHASECK_TEST-204RL0hEeznJzfKTQyh9Bp8uIKnQN11l";
$checks = [];

// 1. PHP version
$checks['php_version'] = PHP_VERSION;

// 2. cURL enabled?
$checks['curl_enabled'] = extension_loaded('curl');

// 3. Project base URL
$protocol    = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host        = $_SERVER['HTTP_HOST'] ?? 'localhost';
$scriptPath  = $_SERVER['SCRIPT_NAME'] ?? '/php/test_chapa.php';
$projectRoot = preg_replace('#/php/test_chapa\.php$#', '', $scriptPath);
$projectRoot = rtrim($projectRoot, '/') . '/';
$checks['project_base_url'] = "$protocol://$host$projectRoot";
$checks['payment_url']      = "$protocol://$host{$projectRoot}php/chapa_payment.php";

// 4. DB connection
try {
    include 'db.php';
    $checks['db_connected'] = ($conn && !$conn->connect_error);
    $checks['db_error']     = $conn->connect_error ?? null;
} catch (Exception $e) {
    $checks['db_connected'] = false;
    $checks['db_error']     = $e->getMessage();
}

// 5. Internet + Chapa reachability
if ($checks['curl_enabled']) {
    // Ping Chapa
    $ch = curl_init("https://api.chapa.co");
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => 10,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_NOBODY         => true,
    ]);
    curl_exec($ch);
    $pingCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $pingErr  = curl_error($ch);
    curl_close($ch);

    $checks['chapa_reachable']   = ($pingCode > 0 && empty($pingErr));
    $checks['chapa_ping_code']   = $pingCode;
    $checks['chapa_ping_error']  = $pingErr ?: null;

    // 6. Live Chapa API test with a dummy payload
    if ($checks['chapa_reachable']) {
        $testPayload = [
            "amount"        => "10.00",
            "currency"      => "ETB",
            "email"         => "test@foodorder.com",
            "first_name"    => "Test",
            "last_name"     => "User",
            "phone_number"  => "0912345678",
            "tx_ref"        => "TEST-DIAG-" . time(),
            "callback_url"  => $checks['project_base_url'] . "php/chapa_verify.php",
            "return_url"    => $checks['project_base_url'] . "index.html?payment=success",
            "customization" => ["title" => "Food Payment"]
        ];

        $ch2 = curl_init("https://api.chapa.co/v1/transaction/initialize");
        curl_setopt_array($ch2, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => json_encode($testPayload),
            CURLOPT_HTTPHEADER     => [
                "Authorization: Bearer $CHAPA_SECRET_KEY",
                "Content-Type: application/json"
            ],
            CURLOPT_TIMEOUT        => 20,
            CURLOPT_SSL_VERIFYPEER => false,
        ]);

        $apiResponse = curl_exec($ch2);
        $apiCode     = curl_getinfo($ch2, CURLINFO_HTTP_CODE);
        $apiErr      = curl_error($ch2);
        curl_close($ch2);

        $apiResult = json_decode($apiResponse, true);

        $checks['chapa_api_http_code'] = $apiCode;
        $checks['chapa_api_curl_error'] = $apiErr ?: null;
        $checks['chapa_api_response']   = $apiResult;

        if ($apiCode === 200 && isset($apiResult['data']['checkout_url'])) {
            $checks['chapa_api_status'] = '✅ SUCCESS — Chapa API is working!';
            $checks['checkout_url_sample'] = $apiResult['data']['checkout_url'];
        } else {
            // Extract clean error
            $errMsg = "Unknown error";
            if (!empty($apiResult['message'])) {
                if (is_string($apiResult['message'])) {
                    $errMsg = $apiResult['message'];
                } elseif (is_array($apiResult['message'])) {
                    $parts = [];
                    foreach ($apiResult['message'] as $f => $v) {
                        $parts[] = $f . ': ' . (is_array($v) ? implode(', ', $v) : $v);
                    }
                    $errMsg = implode(' | ', $parts);
                }
            }
            $checks['chapa_api_status'] = "❌ FAILED — $errMsg";
        }
    }
}

// Summary
$allOk = ($checks['curl_enabled'] ?? false)
      && ($checks['chapa_reachable'] ?? false)
      && ($checks['db_connected'] ?? false)
      && isset($checks['chapa_api_status'])
      && strpos($checks['chapa_api_status'], '✅') !== false;

$checks['verdict'] = $allOk
    ? "✅ All systems OK — Chapa payment is ready!"
    : "❌ Issues found — check the fields above.";

echo json_encode($checks, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
?>
