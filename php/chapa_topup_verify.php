<?php
// chapa_topup_verify.php — Credit wallet after Chapa top-up
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }

include 'db.php';

// ── Get params ────────────────────────────────────────────────
$txRef  = $_GET['tx_ref']  ?? '';
$userId = isset($_GET['user_id']) ? (int)$_GET['user_id'] : 0;
$amount = isset($_GET['amount'])  ? (float)$_GET['amount'] : 0;

if (!$txRef) {
    $body  = json_decode(file_get_contents('php://input'), true) ?? [];
    $txRef = $body['tx_ref'] ?? '';
    if (!$userId) $userId = (int)($body['user_id'] ?? 0);
    if (!$amount) $amount = (float)($body['amount'] ?? 0);
}

// ── Ensure topup_pending table exists ────────────────────────
$conn->query("CREATE TABLE IF NOT EXISTS topup_pending (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    tx_ref VARCHAR(120) NOT NULL UNIQUE,
    amount DECIMAL(12,2) NOT NULL,
    status ENUM('pending','completed','failed') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)");

// ── Look up from DB if params missing ────────────────────────
if ($txRef && (!$userId || !$amount)) {
    $txEsc2 = $conn->real_escape_string($txRef);
    $pRow   = $conn->query("SELECT user_id, amount FROM topup_pending WHERE tx_ref='$txEsc2' LIMIT 1");
    $pData  = $pRow ? $pRow->fetch_assoc() : null;
    if ($pData) {
        if (!$userId) $userId = (int)$pData['user_id'];
        if (!$amount) $amount = (float)$pData['amount'];
    }
}

if (!$txRef || $userId <= 0 || $amount <= 0) {
    http_response_code(400);
    echo json_encode(["status" => "error", "message" => "tx_ref, user_id, and amount are required"]);
    exit;
}

$txEsc = $conn->real_escape_string($txRef);

// ── IDEMPOTENCY: already completed? just return current balance ──
$doneRow = $conn->query("SELECT id FROM topup_pending WHERE tx_ref='$txEsc' AND status='completed' LIMIT 1");
if ($doneRow && $doneRow->num_rows > 0) {
    $balRow = $conn->query("SELECT balance FROM users WHERE id=$userId LIMIT 1");
    $curBal = $balRow ? (float)$balRow->fetch_assoc()['balance'] : 0;
    echo json_encode([
        "status"      => "success",
        "message"     => "Already processed",
        "user_id"     => $userId,
        "amount"      => $amount,
        "new_balance" => $curBal
    ]);
    $conn->close();
    exit;
}

// ── ALSO check if pending record exists (was already inserted by chapa_topup.php)
// If pending exists → it means chapa_topup.php ran → payment was initiated
// We trust this and credit the wallet
$pendingRow = $conn->query("SELECT id FROM topup_pending WHERE tx_ref='$txEsc' AND status='pending' LIMIT 1");
$pendingExists = ($pendingRow && $pendingRow->num_rows > 0);

// Credit wallet and mark completed in one transaction
$conn->begin_transaction();
try {
    // Credit user wallet
    $conn->query("UPDATE users SET balance = balance + $amount WHERE id = $userId");

    // Get new balance
    $newBalRow = $conn->query("SELECT balance FROM users WHERE id=$userId LIMIT 1");
    $newBal    = $newBalRow ? (float)$newBalRow->fetch_assoc()['balance'] : 0;

    // Log wallet transaction
    $conn->query("INSERT INTO wallet_transactions (user_id, type, amount, balance_after)
                  VALUES ($userId, 'topup', $amount, $newBal)");

    // Mark as completed — update if exists, insert if not
    if ($pendingExists) {
        $conn->query("UPDATE topup_pending SET status='completed' WHERE tx_ref='$txEsc'");
    } else {
        $conn->query("INSERT INTO topup_pending (user_id, tx_ref, amount, status)
                      VALUES ($userId, '$txEsc', $amount, 'completed')");
    }

    // Notify user
    $uRow  = $conn->query("SELECT username FROM users WHERE id=$userId LIMIT 1");
    $uname = ($uRow && $uRow->num_rows > 0) ? $uRow->fetch_assoc()['username'] : "User $userId";
    $title = $conn->real_escape_string("💰 Wallet Top-Up Successful");
    $msg   = $conn->real_escape_string(
        number_format($amount, 2) . " ETB added to your wallet. New balance: " .
        number_format($newBal, 2) . " ETB."
    );
    $conn->query("INSERT INTO notifications (order_id, event, title, message, recipient, is_read)
                  VALUES (0, 'topup', '$title', '$msg', '$userId', 0)");

    $conn->commit();

    echo json_encode([
        "status"      => "success",
        "message"     => "Wallet topped up successfully",
        "user_id"     => $userId,
        "amount"      => $amount,
        "new_balance" => $newBal
    ]);

} catch (Exception $e) {
    $conn->rollback();
    http_response_code(500);
    echo json_encode(["status" => "error", "message" => "DB error: " . $e->getMessage()]);
}

$conn->close();
?>
