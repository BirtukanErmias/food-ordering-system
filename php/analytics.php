<?php
// analytics.php - Restaurant analytics dashboard data
// GET ?period=today|week|month|all

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET');
header('Access-Control-Allow-Headers: Content-Type');

include 'db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(["status" => "error", "message" => "Method not allowed"]);
    exit;
}

$period = isset($_GET['period']) ? $conn->real_escape_string($_GET['period']) : 'today';

// ─── Date range filter ────────────────────────────────────────
switch ($period) {
    case 'week':
        $dateFilter = "AND o.order_date >= DATE_SUB(NOW(), INTERVAL 7 DAY)";
        break;
    case 'month':
        $dateFilter = "AND o.order_date >= DATE_SUB(NOW(), INTERVAL 30 DAY)";
        break;
    case 'all':
        $dateFilter = "";
        break;
    case 'today':
    default:
        $dateFilter = "AND DATE(o.order_date) = CURDATE()";
        break;
}

// ─── 1. Total Revenue ─────────────────────────────────────────
$revenueRes = $conn->query("
    SELECT COALESCE(SUM(total_price), 0) AS total_revenue,
           COUNT(*) AS total_orders
    FROM orders o
    WHERE status != 'Cancelled' $dateFilter
");
$revenue = $revenueRes ? $revenueRes->fetch_assoc() : ['total_revenue' => 0, 'total_orders' => 0];

// ─── 2. Revenue by payment status ────────────────────────────
$paidRes = $conn->query("
    SELECT COALESCE(SUM(total_price), 0) AS paid_revenue
    FROM orders o
    WHERE payment_status = 'Paid' $dateFilter
");
$paidData = $paidRes ? $paidRes->fetch_assoc() : ['paid_revenue' => 0];

// ─── 3. Top Selling Items ─────────────────────────────────────
$topItemsRes = $conn->query("
    SELECT od.item_name,
           SUM(od.quantity) AS total_qty,
           SUM(od.quantity * od.price_at_order) AS total_revenue
    FROM order_details od
    JOIN orders o ON o.id = od.order_id
    WHERE o.status != 'Cancelled' $dateFilter
    GROUP BY od.item_name
    ORDER BY total_qty DESC
    LIMIT 5
");
$topItems = [];
if ($topItemsRes) {
    while ($row = $topItemsRes->fetch_assoc()) {
        $topItems[] = [
            "name"          => $row['item_name'],
            "total_qty"     => (int)$row['total_qty'],
            "total_revenue" => (float)$row['total_revenue']
        ];
    }
}

// ─── 4. New Customers (registered today / in period) ─────────
$newCustomerFilter = str_replace("o.order_date", "created_at", $dateFilter);
$newCustomersRes = $conn->query("
    SELECT COUNT(*) AS new_customers
    FROM users
    WHERE role = 'customer' $newCustomerFilter
");
$newCustomers = $newCustomersRes ? (int)$newCustomersRes->fetch_assoc()['new_customers'] : 0;

// ─── 5. Orders by Status ─────────────────────────────────────
$statusRes = $conn->query("
    SELECT status, COUNT(*) AS count
    FROM orders o
    WHERE 1=1 $dateFilter
    GROUP BY status
");
$ordersByStatus = [];
if ($statusRes) {
    while ($row = $statusRes->fetch_assoc()) {
        $ordersByStatus[$row['status']] = (int)$row['count'];
    }
}

// ─── 6. Daily Revenue Chart (last 7 days) ────────────────────
$dailyRes = $conn->query("
    SELECT DATE(order_date) AS day,
           COALESCE(SUM(total_price), 0) AS revenue,
           COUNT(*) AS orders
    FROM orders
    WHERE order_date >= DATE_SUB(NOW(), INTERVAL 7 DAY)
      AND status != 'Cancelled'
    GROUP BY DATE(order_date)
    ORDER BY day ASC
");
$dailyChart = [];
if ($dailyRes) {
    while ($row = $dailyRes->fetch_assoc()) {
        $dailyChart[] = [
            "day"     => $row['day'],
            "revenue" => (float)$row['revenue'],
            "orders"  => (int)$row['orders']
        ];
    }
}

// ─── 7. Total customers ever ─────────────────────────────────
$totalCustomersRes = $conn->query("SELECT COUNT(*) AS total FROM users WHERE role = 'customer'");
$totalCustomers    = $totalCustomersRes ? (int)$totalCustomersRes->fetch_assoc()['total'] : 0;

// ─── 8. Active riders ────────────────────────────────────────
$ridersRes    = $conn->query("SELECT COUNT(*) AS total FROM users WHERE role = 'delivery'");
$activeRiders = $ridersRes ? (int)$ridersRes->fetch_assoc()['total'] : 0;

// ─── Build response ───────────────────────────────────────────
echo json_encode([
    "status"          => "success",
    "period"          => $period,
    "summary" => [
        "total_revenue"   => (float)$revenue['total_revenue'],
        "paid_revenue"    => (float)$paidData['paid_revenue'],
        "total_orders"    => (int)$revenue['total_orders'],
        "new_customers"   => $newCustomers,
        "total_customers" => $totalCustomers,
        "active_riders"   => $activeRiders
    ],
    "orders_by_status" => $ordersByStatus,
    "top_items"        => $topItems,
    "daily_chart"      => $dailyChart
]);

$conn->close();
?>
