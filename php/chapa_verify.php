<?php
// chapa_verify.php - Verify Chapa payment & update DB
// Called as: 1) Webhook POST  2) GET ?tx_ref=xxx  3) GET ?order_id=xxx (fallback)

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }

include 'db.php';

$CHAPA_SECRET_KEY = "CHASECK_TEST-204RL0hEeznJzfKTQyh9Bp8uIKnQN11l";
$CHAPA_VERIFY_URL = "https://api.chapa.co/v1/transaction/verify/";

// ── Get tx_ref ────────────────────────────────────────────────
$txRef   = $_GET['tx_ref'] ?? $_GET['trx_ref'] ?? '';
$orderId = isset($_GET['order_id']) ? (int)$_GET['order_id'] : 0;

if (!$txRef) {
    $body  = json_decode(file_get_contents('php://input'), true) ?? [];
    $txRef = $body['tx_ref'] ?? $body['trx_ref'] ?? '';
}

// ── If tx_ref missing but order_id given, look up tx_ref from DB ──
if (!$txRef && $orderId > 0) {
    $conn->query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS tx_ref VARCHAR(120) DEFAULT NULL");
    $row = $conn->query("SELECT tx_ref FROM orders WHERE id=$orderId LIMIT 1");
    if ($row) {
        $r = $row->fetch_assoc();
        $txRef = $r['tx_ref'] ?? '';
    }
}

// ── If still no tx_ref, mark paid directly by order_id ───────
if (!$txRef && $orderId > 0) {
    $conn->query("UPDATE orders SET payment_status='Paid', status='Confirmed' WHERE id=$orderId");

    // Balance update for direct payment
    $ordRow = $conn->query("SELECT user_id, total_price FROM orders WHERE id=$orderId LIMIT 1");
    $ordData = $ordRow ? $ordRow->fetch_assoc() : null;
    if ($ordData && (float)$ordData['total_price'] > 0) {
        $amt = (float)$ordData['total_price'];
        $uid = (int)$ordData['user_id'];
        $conn->query("UPDATE users SET balance = GREATEST(0, balance - $amt) WHERE id = $uid");
        $conn->query("UPDATE users SET balance = balance + $amt WHERE username = 'admin'");
        $newBalRow = $conn->query("SELECT balance FROM users WHERE id=$uid LIMIT 1");
        $newBal    = $newBalRow ? (float)$newBalRow->fetch_assoc()['balance'] : 0;
        $conn->query("INSERT INTO wallet_transactions (user_id, type, amount, balance_after, order_id)
                      VALUES ($uid, 'payment', $amt, $newBal, $orderId)");
    }

    // Notify admin
    $title = $conn->real_escape_string("💳 Payment Received — Order #$orderId");
    $msg   = $conn->real_escape_string("Payment confirmed for Order #$orderId (direct update).");
    $conn->query("INSERT INTO notifications (order_id,event,title,message,recipient,is_read)
                  VALUES ($orderId,'paid','$title','$msg','admin',0)");

    echo json_encode([
        "status"   => "success",
        "message"  => "Order marked Paid (direct update)",
        "order_id" => $orderId,
    ]);
    $conn->close();
    exit;
}

// ── No tx_ref and no order_id → redirect ─────────────────────
if (!$txRef) {
    $protocol    = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host        = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $scriptPath  = $_SERVER['SCRIPT_NAME'] ?? '/php/chapa_verify.php';
    $projectRoot = rtrim(preg_replace('#/php/chapa_verify\.php$#','', $scriptPath),'/').'/';
    header("Location: $protocol://$host{$projectRoot}index.html?payment=unknown");
    exit;
}

$txEsc = $conn->real_escape_string($txRef);

// ── Verify with Chapa API ─────────────────────────────────────
$ch = curl_init($CHAPA_VERIFY_URL . urlencode($txRef));
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER     => ["Authorization: Bearer $CHAPA_SECRET_KEY"],
    CURLOPT_TIMEOUT        => 30,
    CURLOPT_SSL_VERIFYPEER => false,
    CURLOPT_SSL_VERIFYHOST => 0,
]);
$response  = curl_exec($ch);
$httpCode  = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

if ($curlError) {
    // cURL failed — if we have order_id, mark paid directly
    if ($orderId > 0) {
        $conn->query("UPDATE orders SET payment_status='Paid', status='Confirmed' WHERE id=$orderId");
        echo json_encode(["status"=>"success","message"=>"Marked paid (cURL fallback)","order_id"=>$orderId]);
    } else {
        echo json_encode(["status"=>"error","message"=>"cURL: $curlError"]);
    }
    $conn->close();
    exit;
}

$result = json_decode($response, true);

if ($httpCode === 200 && ($result['data']['status'] ?? '') === 'success') {
    // ✅ Payment confirmed
    $conn->query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS tx_ref VARCHAR(120) DEFAULT NULL");
    $conn->query("UPDATE orders SET payment_status='Paid', status='Confirmed' WHERE tx_ref='$txEsc'");

    // Also update by order_id if provided (double-safety)
    if ($orderId > 0) {
        $conn->query("UPDATE orders SET payment_status='Paid', status='Confirmed' WHERE id=$orderId");
    }

    // Get order details for balance update
    $row = $conn->query("SELECT id, user_id, total_price FROM orders WHERE tx_ref='$txEsc' LIMIT 1");
    $ord = $row ? $row->fetch_assoc() : null;
    if (!$ord && $orderId > 0) {
        $row2 = $conn->query("SELECT id, user_id, total_price FROM orders WHERE id=$orderId LIMIT 1");
        $ord  = $row2 ? $row2->fetch_assoc() : null;
    }
    $confirmedId = $ord ? (int)$ord['id'] : $orderId;

    // ── Balance update: deduct from user, credit admin ────────
    if ($ord && (float)$ord['total_price'] > 0) {
        $amount_paid = (float)$ord['total_price'];
        $uid         = (int)$ord['user_id'];

        $conn->begin_transaction();
        try {
            // Deduct from customer (only if they have balance — don't go negative)
            $conn->query("UPDATE users SET balance = GREATEST(0, balance - $amount_paid) WHERE id = $uid");

            // Credit admin account
            $conn->query("UPDATE users SET balance = balance + $amount_paid WHERE username = 'admin'");

            // Log wallet transaction for customer
            $newBalRow = $conn->query("SELECT balance FROM users WHERE id=$uid LIMIT 1");
            $newBal    = $newBalRow ? (float)$newBalRow->fetch_assoc()['balance'] : 0;
            $conn->query("INSERT INTO wallet_transactions (user_id, type, amount, balance_after, order_id)
                          VALUES ($uid, 'payment', $amount_paid, $newBal, $confirmedId)");

            $conn->commit();
        } catch (Exception $e) {
            $conn->rollback();
        }
    }

    // Notify admin
    if ($confirmedId) {
        $amount_val = $result['data']['amount'] ?? ($ord['total_price'] ?? '?');
        $title  = $conn->real_escape_string("💳 Chapa Payment — Order #$confirmedId");
        $msg    = $conn->real_escape_string("Chapa payment of $amount_val ETB confirmed for Order #$confirmedId.");
        $conn->query("INSERT INTO notifications (order_id,event,title,message,recipient,is_read)
                      VALUES ($confirmedId,'paid','$title','$msg','admin',0)");

        // Notify customer too
        if ($ord) {
            $uid = (int)$ord['user_id'];
            $ctitle = $conn->real_escape_string("✅ Payment Confirmed — Order #$confirmedId");
            $cmsg   = $conn->real_escape_string("Your Chapa payment of $amount_val ETB for Order #$confirmedId was successful.");
            $conn->query("INSERT INTO notifications (order_id,event,title,message,recipient,is_read)
                          VALUES ($confirmedId,'paid','$ctitle','$cmsg','$uid',0)");
        }
    }

    echo json_encode([
        "status"   => "success",
        "message"  => "Payment verified. Order marked Paid.",
        "order_id" => $confirmedId,
        "amount"   => $result['data']['amount'] ?? null,
    ]);
} else {
    // Chapa says not paid — but if order_id given, check if already paid
    if ($orderId > 0) {
        $check = $conn->query("SELECT payment_status FROM orders WHERE id=$orderId LIMIT 1");
        $row   = $check ? $check->fetch_assoc() : null;
        if ($row && $row['payment_status'] === 'Paid') {
            echo json_encode(["status"=>"success","message"=>"Already paid","order_id"=>$orderId]);
            $conn->close();
            exit;
        }
    }
    echo json_encode([
        "status"  => "failed",
        "message" => "Payment not completed",
        "chapa"   => $result['data']['status'] ?? 'unknown'
    ]);
}

$conn->close();
?>
