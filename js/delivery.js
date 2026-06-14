// delivery.js — Enhanced Rider Dashboard
import { orders, deliveryRiders, saveData } from "./storage.js";
import { showToast } from "./toast.js";

const DELIVERY_FEE = 50; // Birr — rider's transport fee per delivery

/* ─── Rider Profile ─────────────────────────────────────────── */

export function renderDeliveryRiders() {
  _renderRiderProfile();
}

function _renderRiderProfile() {
  const container = document.getElementById("rider-profile-details");
  const nameEl    = document.getElementById("rider-profile-name");
  if (!container || !nameEl) return;

  const username = nameEl.textContent.trim();
  container.style.display = "block";

  fetch("php/get_riders.php")
    .then(r => r.json())
    .then(data => _buildRiderProfile(container, username, data.riders || []))
    .catch(() => _buildRiderProfile(container, username, deliveryRiders));
}

function _buildRiderProfile(container, username, riderList) {
  if (!riderList || riderList.length === 0) {
    container.innerHTML = `<p style="color:#888;">No rider profiles found.</p>`;
    return;
  }

  if (username.toLowerCase() === "rider") {
    const rows = riderList.map(r => `
      <tr>
        <td><strong>${r.name}</strong></td>
        <td>${r.phone}</td>
        <td>${r.orderId || r.order_id || "-"}</td>
        <td style="max-width:160px;word-break:break-word;">${r.customerAddress || r.customer_address || "-"}</td>
        <td><span class="status-badge ${r.status === "Active" ? "status-success" : "status-danger"}">${r.status}</span></td>
      </tr>`).join("");

    container.innerHTML = `
      <div class="table-responsive">
        <h4 style="color:var(--text-muted);margin-bottom:12px;">All Registered Riders (${riderList.length}/5)</h4>
        <table class="table">
          <thead><tr><th>Name</th><th>Phone</th><th>Order ID</th><th>Address</th><th>Status</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
    return;
  }

  const rider = riderList.find(r =>
    r.name.toLowerCase() === username.toLowerCase() || r.phone === username
  );

  if (!rider) {
    container.innerHTML = `<p style="color:#ff3b30;">Profile not found for "${username}". Contact admin.</p>`;
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table class="table">
        <tbody>
          <tr><td><strong>Name</strong></td><td>${rider.name}</td></tr>
          <tr><td><strong>Phone</strong></td><td>${rider.phone}</td></tr>
          <tr><td><strong>Assigned Order</strong></td><td>${rider.orderId || rider.order_id || "None"}</td></tr>
          <tr><td><strong>Customer Address</strong></td><td>${rider.customerAddress || rider.customer_address || "N/A"}</td></tr>
          <tr><td><strong>Status</strong></td>
              <td><span class="status-badge ${rider.status === "Active" ? "status-success" : "status-danger"}">${rider.status}</span></td></tr>
        </tbody>
      </table>
    </div>`;
}

/* ─── Order Cards ───────────────────────────────────────────── */

export function renderDeliveryOrders() {
  _renderRiderProfile();

  const container = document.getElementById("delivery-orders-list");
  if (!container) return;

  container.innerHTML = `<div style="text-align:center;padding:30px;color:#888;"><i class="fas fa-spinner fa-spin"></i> Loading orders...</div>`;

  const filter = document.getElementById("delivery-filter")?.value || "all";

  fetch("php/get_orders.php?role=delivery")
    .then(r => r.json())
    .then(data => {
      let list = [];
      if (data.status === "success" && data.orders.length > 0) {
        list = data.orders.map(o => ({
          id:            o.id,
          username:      o.username,
          phone:         o.phone || "",
          address:       o.address,
          status:        o.status,
          paymentStatus: o.payment_status,
          paymentMethod: o.payment_method,
          total:         parseFloat(o.total_price) || 0,
          items:         o.items || [],
          note:          o.note || o.delivery_note || "",
        }));
        // Merge localStorage-only orders
        orders.forEach(lo => {
          if (!list.find(db => db.id === lo.id)) {
            list.push({
              id: lo.id, username: lo.username, phone: "",
              address: lo.address, status: lo.status,
              paymentStatus: lo.paymentStatus, paymentMethod: lo.paymentMethod,
              total: lo.total || 0,
              items: lo.items || Object.values(lo.cart || {}),
              note: lo.note || "",
            });
          }
        });
      } else {
        list = orders.map(o => ({
          id: o.id, username: o.username, phone: "",
          address: o.address, status: o.status,
          paymentStatus: o.paymentStatus, paymentMethod: o.paymentMethod,
          total: o.total || 0,
          items: o.items || Object.values(o.cart || {}),
          note: o.note || "",
        }));
      }
      _buildCards(container, list, filter);
    })
    .catch(() => {
      const list = orders.map(o => ({
        id: o.id, username: o.username, phone: "",
        address: o.address, status: o.status,
        paymentStatus: o.paymentStatus, paymentMethod: o.paymentMethod,
        total: o.total || 0,
        items: o.items || Object.values(o.cart || {}),
        note: o.note || "",
      }));
      _buildCards(container, list, filter);
    });
}

function _buildCards(container, list, filter) {
  const visible = list.filter(o => {
    const s = (o.status || "").toLowerCase();
    if (filter === "pending")          return s !== "delivered";
    if (filter === "out-for-delivery") return s === "on the way";
    if (filter === "delivered")        return s === "delivered";
    return true;
  });

  if (visible.length === 0) {
    container.innerHTML = `<div style="text-align:center;padding:40px;color:#888;">
      <i class="fas fa-inbox" style="font-size:2rem;display:block;margin-bottom:10px;"></i>No orders found.</div>`;
    _updateStats(list);
    return;
  }

  container.innerHTML = "";

  visible.forEach(o => {
    const statusLower  = (o.status || "").toLowerCase();
    const isDone       = statusLower === "delivered";
    const isOnTheWay   = statusLower === "on the way";
    const isPreparing  = statusLower === "preparing" || statusLower === "confirmed";
    const isPending    = statusLower === "pending";

    const isPaid = (o.paymentStatus || "").toLowerCase() === "paid";

    // Payment badge
    const payBadge = isPaid
      ? `<span style="background:rgba(76,217,100,0.15);border:1px solid #4cd964;color:#4cd964;
                      padding:3px 10px;border-radius:20px;font-size:0.75rem;font-weight:700;">
           <i class="fas fa-check-circle"></i> PAID
         </span>`
      : `<span style="background:rgba(255,59,48,0.15);border:1px solid #ff3b30;color:#ff3b30;
                      padding:3px 10px;border-radius:20px;font-size:0.75rem;font-weight:700;animation:pulse 1.5s infinite;">
           <i class="fas fa-hand-holding-usd"></i> COLLECT CASH
         </span>`;

    // Items list
    const itemsArr = o.items && o.items.length > 0 ? o.items : [];
    const itemsHtml = itemsArr.length > 0
      ? itemsArr.map(i =>
          `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #2a2a2a;">
             <span style="color:#ccc;">${_esc(i.item_name || i.name || "Item")}</span>
             <span style="color:#d4af37;font-weight:700;">x${i.quantity}</span>
           </div>`
        ).join("")
      : `<div style="color:#888;font-size:0.85rem;">No item details available</div>`;

    // Delivery note
    const noteHtml = o.note && o.note.trim()
      ? `<div style="background:rgba(255,204,0,0.08);border:1px solid #ffcc00;border-radius:8px;
                     padding:10px 14px;margin-top:10px;">
           <div style="font-size:0.75rem;color:#ffcc00;font-weight:700;margin-bottom:4px;">
             <i class="fas fa-sticky-note"></i> Delivery Note
           </div>
           <p style="color:#ffe066;margin:0;font-size:0.88rem;">${_esc(o.note)}</p>
         </div>`
      : "";

    // Status buttons
    let actionHtml = "";
    if (isDone) {
      actionHtml = `
        <div style="background:rgba(76,217,100,0.1);border:1px solid #4cd964;border-radius:8px;
                    padding:12px;text-align:center;color:#4cd964;font-weight:700;">
          <i class="fas fa-check-circle"></i> Delivered ✓
        </div>`;
    } else {
      const pickupDisabled  = isOnTheWay || isDone;
      const onwayDisabled   = isDone;
      const deliverDisabled = isDone;

      actionHtml = `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:4px;">
          <button class="rider-status-btn" data-order="${o.id}" data-status="Confirmed"
            ${pickupDisabled ? "disabled" : ""}
            style="padding:10px 6px;border:none;border-radius:8px;cursor:pointer;font-size:0.8rem;font-weight:700;
                   background:${isPreparing || isPending ? "#d4af37" : "#333"};
                   color:${isPreparing || isPending ? "#000" : "#888"};
                   opacity:${pickupDisabled ? "0.4" : "1"};">
            <i class="fas fa-box-open"></i><br>Pick Up
          </button>
          <button class="rider-status-btn" data-order="${o.id}" data-status="On the way"
            ${onwayDisabled ? "disabled" : ""}
            style="padding:10px 6px;border:none;border-radius:8px;cursor:pointer;font-size:0.8rem;font-weight:700;
                   background:${isOnTheWay ? "#5ac8fa" : "#333"};
                   color:${isOnTheWay ? "#000" : "#888"};
                   opacity:${onwayDisabled ? "0.4" : "1"};">
            <i class="fas fa-motorcycle"></i><br>On the Way
          </button>
          <button class="rider-status-btn" data-order="${o.id}" data-status="Delivered"
            style="padding:10px 6px;border:none;border-radius:8px;cursor:pointer;font-size:0.8rem;font-weight:700;
                   background:#4cd964;color:#000;">
            <i class="fas fa-flag-checkered"></i><br>Delivered
          </button>
        </div>`;
    }

    // Status badge color
    const badgeClass = {
      "delivered":  "status-success",
      "on the way": "status-info",
      "preparing":  "status-primary",
      "confirmed":  "status-secondary",
    }[statusLower] || "status-warning";

    const card = document.createElement("div");
    card.className = "card";
    card.style.cssText = "padding:20px;margin-bottom:16px;";
    card.innerHTML = `
      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:1.15rem;color:#d4af37;">Order #${o.id}</h3>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          ${payBadge}
          <span class="status-badge ${badgeClass}">${o.status || "Pending"}</span>
        </div>
      </div>

      <!-- Customer Info -->
      <div style="background:rgba(255,255,255,0.03);border-radius:8px;padding:12px;margin-bottom:12px;">
        <div style="font-size:0.72rem;color:#888;font-weight:700;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">
          Customer Info
        </div>
        <div style="display:grid;gap:6px;font-size:0.9rem;">
          <div><i class="fas fa-user" style="color:#d4af37;width:18px;"></i>
               <strong style="color:#fff;margin-left:6px;">${_esc(o.username || "N/A")}</strong></div>
          ${o.phone ? `<div><i class="fas fa-phone" style="color:#4cd964;width:18px;"></i>
               <a href="tel:${_esc(o.phone)}" style="color:#4cd964;margin-left:6px;text-decoration:none;">${_esc(o.phone)}</a></div>` : ""}
          <div><i class="fas fa-map-marker-alt" style="color:#ff6b6b;width:18px;"></i>
               <span style="color:#ccc;margin-left:6px;">${_esc(o.address || "N/A")}</span></div>
        </div>
      </div>

      <!-- Items -->
      <div style="background:rgba(255,255,255,0.03);border-radius:8px;padding:12px;margin-bottom:12px;">
        <div style="font-size:0.72rem;color:#888;font-weight:700;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">
          <i class="fas fa-utensils" style="color:#d4af37;"></i> Order Items
        </div>
        ${itemsHtml}
      </div>

      <!-- Payment & Fee -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
        <div style="background:rgba(255,255,255,0.03);border-radius:8px;padding:10px;text-align:center;">
          <div style="font-size:0.72rem;color:#888;margin-bottom:4px;">Order Total</div>
          <div style="font-size:1.1rem;font-weight:800;color:#d4af37;">${o.total.toFixed(2)} Birr</div>
          <div style="font-size:0.72rem;color:#888;margin-top:2px;">${_esc(o.paymentMethod || "N/A")}</div>
        </div>
        <div style="background:rgba(76,217,100,0.07);border:1px solid rgba(76,217,100,0.3);border-radius:8px;padding:10px;text-align:center;">
          <div style="font-size:0.72rem;color:#4cd964;margin-bottom:4px;">Your Delivery Fee</div>
          <div style="font-size:1.1rem;font-weight:800;color:#4cd964;">${DELIVERY_FEE}.00 Birr</div>
          <div style="font-size:0.72rem;color:#888;margin-top:2px;">Paid on delivery</div>
        </div>
      </div>

      <!-- Payment instruction if unpaid -->
      ${!isPaid ? `
        <div style="background:rgba(255,59,48,0.08);border:1px solid rgba(255,59,48,0.4);border-radius:8px;
                    padding:10px 14px;margin-bottom:12px;font-size:0.85rem;color:#ff6b6b;">
          <i class="fas fa-exclamation-triangle"></i>
          <strong> Collect ${o.total.toFixed(2)} Birr cash</strong> from customer upon delivery.
        </div>` : ""}

      <!-- Delivery Note -->
      ${noteHtml}

      <!-- Status Buttons -->
      <div style="margin-top:14px;">
        <div style="font-size:0.72rem;color:#888;font-weight:700;text-transform:uppercase;letter-spacing:1px;margin-bottom:8px;">
          Update Status
        </div>
        ${actionHtml}
      </div>
    `;

    // Attach status button listeners
    card.querySelectorAll(".rider-status-btn").forEach(btn => {
      btn.addEventListener("click", function() {
        const oid    = parseInt(this.dataset.order);
        const status = this.dataset.status;
        this.disabled = true;
        this.innerHTML = `<i class="fas fa-spinner fa-spin"></i>`;
        _updateOrderStatus(oid, status, this);
      });
    });

    container.appendChild(card);
  });

  _updateStats(list);
}

function _updateStats(list) {
  const src       = list && list.length ? list : orders;
  const pending   = src.filter(o => (o.status || "").toLowerCase() !== "delivered").length;
  const completed = src.filter(o => (o.status || "").toLowerCase() === "delivered").length;
  const p = document.getElementById("rider-pending-count");
  const d = document.getElementById("rider-delivered-count");
  if (p) p.textContent = pending;
  if (d) d.textContent = completed;
}

/* ─── Update Order Status ───────────────────────────────────── */

function _updateOrderStatus(orderId, newStatus, btn) {
  // Update localStorage
  const local = orders.find(o => o.id === orderId);
  if (local) {
    local.status      = newStatus;
    local.orderStatus = newStatus;
    if (newStatus === "Delivered") local.paymentStatus = "Paid";
    saveData();
  }

  const paymentStatus = newStatus === "Delivered" ? "Paid" : undefined;

  const body = { order_id: orderId, status: newStatus };
  if (paymentStatus) body.payment_status = paymentStatus;

  fetch("php/update_order.php", {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify(body),
  })
    .then(r => r.json())
    .then(d => {
      if (d.status !== "success") console.warn("DB warn:", d.message);
    })
    .catch(err => console.error("update_order error:", err))
    .finally(() => {
      renderDeliveryOrders();
      _sendNotification(orderId, newStatus);
      window.dispatchEvent(new CustomEvent("orders-updated", { detail: { orderId, action: newStatus } }));
      localStorage.setItem("orders_updated", Date.now().toString());
    });

  const labels = { "Confirmed": "Picked Up", "On the way": "On the Way", "Delivered": "Delivered" };
  showToast(`✅ Order #${orderId} — ${labels[newStatus] || newStatus}`, "success");
}

function _sendNotification(orderId, status) {
  const eventMap = { "Confirmed": "confirmed", "On the way": "on_the_way", "Delivered": "delivered" };
  fetch("php/send_notification.php", {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ order_id: orderId, event: eventMap[status] || "delivered" }),
  }).catch(() => {});
}

/* ─── Listeners ─────────────────────────────────────────────── */

export function setupDeliveryListeners() {
  const filterEl = document.getElementById("delivery-filter");
  if (filterEl) filterEl.addEventListener("change", renderDeliveryOrders);

  _checkRiderAssignmentNotification();
  setInterval(_checkRiderAssignmentNotification, 15000);

  window.addEventListener("storage", (e) => {
    if (e.key === "rider_assigned") _checkRiderAssignmentNotification();
  });
}

function _checkRiderAssignmentNotification() {
  const raw = localStorage.getItem("rider_assigned");
  if (!raw) return;
  try {
    const assignment = JSON.parse(raw);
    const nameEl = document.getElementById("rider-profile-name");
    if (!nameEl) return;
    const seenKey = "rider_assigned_seen_" + assignment.timestamp;
    if (localStorage.getItem(seenKey)) return;
    localStorage.setItem(seenKey, "1");
    _showRiderAssignmentBanner(assignment);
    showToast(`🏍️ New order assigned! Order #${assignment.orderId}`, "success");
  } catch(e) {}
}

function _showRiderAssignmentBanner(a) {
  const existing = document.getElementById("rider-assignment-banner");
  if (existing) existing.remove();

  const banner = document.createElement("div");
  banner.id = "rider-assignment-banner";
  banner.style.cssText = "position:fixed;top:0;left:0;width:100%;z-index:99999;background:linear-gradient(135deg,#d4af37,#f0c040);color:#000;padding:16px 20px;font-family:'Outfit',sans-serif;box-shadow:0 4px 20px rgba(0,0,0,0.4);";
  banner.innerHTML = `
    <div style="max-width:700px;margin:0 auto;display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
      <span style="font-size:1.8rem;">🏍️</span>
      <div style="flex:1;">
        <div style="font-weight:700;font-size:1rem;">New Order Assigned to You!</div>
        <div style="font-size:0.88rem;margin-top:2px;">
          Order <strong>#${a.orderId || "N/A"}</strong> &nbsp;|&nbsp;
          Customer: <strong>${a.customer || "N/A"}</strong> &nbsp;|&nbsp;
          Address: <strong>${a.address || "N/A"}</strong>
        </div>
      </div>
      <button onclick="document.getElementById('rider-assignment-banner').remove()"
        style="background:rgba(0,0,0,0.15);border:none;padding:8px 16px;border-radius:6px;cursor:pointer;font-weight:600;">
        ✓ Got it
      </button>
    </div>`;
  document.body.appendChild(banner);
  setTimeout(() => { if (banner.parentElement) banner.remove(); }, 30000);
}

/** Simple HTML escape */
function _esc(str) {
  if (!str) return "";
  return String(str).replace(/[&<>"']/g, m =>
    ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m] || m)
  );
}
