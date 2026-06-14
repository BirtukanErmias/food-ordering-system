// analytics.js - Restaurant Analytics Dashboard
// Fetches data from php/analytics.php and renders charts + stats

import { showToast } from "./toast.js";

let currentPeriod = "today";

/* ================= MAIN RENDER ================= */

export function renderAnalytics() {
  currentPeriod = document.getElementById("analytics-period")?.value || "today";
  loadAnalyticsData(currentPeriod);
}

async function loadAnalyticsData(period) {
  const container = document.getElementById("analytics-content");
  if (!container) return;

  container.innerHTML = `
    <div style="text-align:center;padding:40px;color:#888;">
      <i class="fas fa-spinner fa-spin" style="font-size:2rem;"></i>
      <p style="margin-top:10px;">Loading analytics...</p>
    </div>`;

  try {
    const res  = await fetch(`php/analytics.php?period=${period}`);
    const data = await res.json();

    if (data.status !== "success") {
      container.innerHTML = `<p class="text-danger text-center">Failed to load analytics: ${data.message}</p>`;
      return;
    }

    renderAnalyticsDashboard(container, data);
  } catch (err) {
    container.innerHTML = `
      <div style="text-align:center;padding:40px;color:#888;">
        <i class="fas fa-database" style="font-size:2rem;margin-bottom:10px;display:block;"></i>
        <p>Analytics requires a database connection (XAMPP).</p>
        <p style="font-size:0.85rem;">Start XAMPP and refresh to see live data.</p>
      </div>`;
  }
}

function renderAnalyticsDashboard(container, data) {
  const s = data.summary;
  const periodLabel = {
    today: "Today",
    week:  "Last 7 Days",
    month: "Last 30 Days",
    all:   "All Time",
  }[data.period] || data.period;

  // ─── Summary Cards ────────────────────────────────────────
  const summaryHtml = `
    <div class="stats-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:15px;margin-bottom:25px;">
      <div class="stat-box">
        <div class="stat-number" style="color:#d4af37;">${s.total_revenue.toFixed(2)}</div>
        <div class="stat-label">Total Revenue (Birr)</div>
      </div>
      <div class="stat-box">
        <div class="stat-number" style="color:#4cd964;">${s.paid_revenue.toFixed(2)}</div>
        <div class="stat-label">Paid Revenue (Birr)</div>
      </div>
      <div class="stat-box">
        <div class="stat-number" style="color:#5ac8fa;">${s.total_orders}</div>
        <div class="stat-label">Total Orders</div>
      </div>
      <div class="stat-box">
        <div class="stat-number" style="color:#ff9f0a;">${s.new_customers}</div>
        <div class="stat-label">New Customers</div>
      </div>
      <div class="stat-box">
        <div class="stat-number" style="color:#bf5af2;">${s.total_customers}</div>
        <div class="stat-label">Total Customers</div>
      </div>
      <div class="stat-box">
        <div class="stat-number" style="color:#ff6b6b;">${s.active_riders}</div>
        <div class="stat-label">Delivery Riders</div>
      </div>
    </div>`;

  // ─── Orders by Status ─────────────────────────────────────
  const statusColors = {
    Pending:    "#ff9f0a",
    Confirmed:  "#5ac8fa",
    Preparing:  "#bf5af2",
    "On the way": "#d4af37",
    Delivered:  "#4cd964",
    Cancelled:  "#ff3b30",
  };

  const statusRows = Object.entries(data.orders_by_status)
    .map(([status, count]) => {
      const color = statusColors[status] || "#888";
      const pct   = s.total_orders > 0 ? Math.round((count / s.total_orders) * 100) : 0;
      return `
        <div style="margin-bottom:10px;">
          <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
            <span style="color:${color};font-weight:600;">${status}</span>
            <span style="color:#ccc;">${count} orders (${pct}%)</span>
          </div>
          <div style="background:#2a2a2a;border-radius:20px;height:8px;overflow:hidden;">
            <div style="width:${pct}%;height:100%;background:${color};border-radius:20px;transition:width 0.5s;"></div>
          </div>
        </div>`;
    })
    .join("");

  const statusHtml = `
    <div class="card" style="padding:20px;margin-bottom:20px;">
      <h4 style="color:#d4af37;margin-bottom:15px;"><i class="fas fa-chart-pie"></i> Orders by Status — ${periodLabel}</h4>
      ${statusRows || '<p class="text-muted">No orders in this period.</p>'}
    </div>`;

  // ─── Top Selling Items ────────────────────────────────────
  const topItemsRows = data.top_items
    .map((item, i) => {
      const medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"];
      return `
        <tr>
          <td style="font-size:1.2rem;">${medals[i] || (i + 1)}</td>
          <td><strong style="color:#d4af37;">${escapeHtml(item.name)}</strong></td>
          <td style="text-align:center;">
            <span style="background:#d4af37;color:#000;padding:2px 10px;border-radius:20px;font-size:12px;font-weight:bold;">
              ${item.total_qty} sold
            </span>
          </td>
          <td style="text-align:right;color:#4cd964;">${item.total_revenue.toFixed(2)} Birr</td>
        </tr>`;
    })
    .join("");

  const topItemsHtml = `
    <div class="card" style="padding:20px;margin-bottom:20px;">
      <h4 style="color:#d4af37;margin-bottom:15px;"><i class="fas fa-fire"></i> Top Selling Items — ${periodLabel}</h4>
      ${data.top_items.length > 0
        ? `<div class="table-responsive">
             <table class="table">
               <thead><tr><th>#</th><th>Item</th><th style="text-align:center;">Qty Sold</th><th style="text-align:right;">Revenue</th></tr></thead>
               <tbody>${topItemsRows}</tbody>
             </table>
           </div>`
        : '<p class="text-muted">No sales data in this period.</p>'
      }
    </div>`;

  // ─── Daily Revenue Chart (last 7 days) ───────────────────
  const dailyChartHtml = buildDailyChart(data.daily_chart);

  container.innerHTML = summaryHtml + statusHtml + topItemsHtml + dailyChartHtml;
}

function buildDailyChart(dailyData) {
  if (!dailyData || dailyData.length === 0) {
    return `<div class="card" style="padding:20px;">
              <h4 style="color:#d4af37;margin-bottom:15px;"><i class="fas fa-chart-bar"></i> Daily Revenue (Last 7 Days)</h4>
              <p class="text-muted">No data available.</p>
            </div>`;
  }

  const maxRevenue = Math.max(...dailyData.map((d) => d.revenue), 1);

  const bars = dailyData
    .map((d) => {
      const pct   = Math.round((d.revenue / maxRevenue) * 100);
      const label = new Date(d.day).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
      return `
        <div style="display:flex;flex-direction:column;align-items:center;flex:1;min-width:60px;">
          <span style="font-size:10px;color:#888;margin-bottom:4px;">${d.revenue.toFixed(0)}</span>
          <div style="width:100%;background:#2a2a2a;border-radius:6px 6px 0 0;height:120px;display:flex;align-items:flex-end;overflow:hidden;">
            <div style="width:100%;height:${pct}%;background:linear-gradient(180deg,#d4af37,#b8860b);border-radius:4px 4px 0 0;transition:height 0.5s;min-height:4px;"></div>
          </div>
          <span style="font-size:9px;color:#888;margin-top:4px;text-align:center;">${label}</span>
          <span style="font-size:9px;color:#5ac8fa;">${d.orders} orders</span>
        </div>`;
    })
    .join("");

  return `
    <div class="card" style="padding:20px;">
      <h4 style="color:#d4af37;margin-bottom:15px;"><i class="fas fa-chart-bar"></i> Daily Revenue (Last 7 Days)</h4>
      <div style="display:flex;gap:8px;align-items:flex-end;padding:10px 0;">
        ${bars}
      </div>
    </div>`;
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/[&<>]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[m] || m));
}

/* ================= EVENT LISTENERS ================= */

export function setupAnalyticsListeners() {
  const periodSelect = document.getElementById("analytics-period");
  if (periodSelect) {
    periodSelect.addEventListener("change", renderAnalytics);
  }

  const refreshBtn = document.getElementById("analytics-refresh-btn");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", () => {
      renderAnalytics();
      showToast("Analytics refreshed", "info");
    });
  }
}
