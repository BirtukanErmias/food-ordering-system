<?php
header('Content-Type: application/json');
include 'chapa_config.php';

$txRef = "TOPUP-11-TEST-123";
$urls  = getChapaUrls(
    'chapa_topup.php',
    "index.html?topup=success&user_id=11&tx_ref=" . urlencode($txRef) . "&amount=200",
    'php/chapa_topup_verify.php'
);

echo json_encode([
    "return_url"   => $urls['return_url'],
    "callback_url" => $urls['callback_url'],
    "has_amp_entity" => (strpos($urls['return_url'], '&amp;') !== false) ? "❌ YES - BUG" : "✅ NO - OK",
    "has_encoded_path" => (strpos($urls['return_url'], '%20') !== false) ? "❌ YES - BUG" : "✅ NO - OK",
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
?>
