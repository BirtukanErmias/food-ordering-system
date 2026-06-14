// customer.js - Handles customer UI, cart management, and order placement
import { menuItems, cart, orders, currentUser, saveData } from "./storage.js";
import { showToast } from "./toast.js";

/* ================= MENU RENDERING ================= */

export function renderMenu() {
  const container = document.getElementById("menu-items");
  if (!container) return;

  const categoryFilter = document.getElementById("category-filter").value;

  // Try DB first
  fetch("php/get_menu.php")
    .then((r) => r.json())
    .then((dbItems) => {
      if (dbItems && dbItems.length > 0) {
        // Update localStorage with fresh DB data
        dbItems.forEach((dbItem) => {
          const local = menuItems.find((m) => m.id === dbItem.id);
          if (local) {
            local.image = dbItem.image_url || local.image;
            local.name = dbItem.name;
            local.price = dbItem.price;
            local.available = dbItem.available;
          }
        });
        _renderMenuItems(
          container,
          dbItems.map((i) => ({
            ...i,
            image: i.image_url,
          })),
          categoryFilter,
        );
      } else {
        _renderMenuItems(container, menuItems, categoryFilter);
      }
    })
    .catch(() => _renderMenuItems(container, menuItems, categoryFilter));
}

function _renderMenuItems(container, items, categoryFilter) {
  container.innerHTML = "";
  items.forEach((item) => {
    if (!item.available) return;
    if (categoryFilter !== "all" && item.category !== categoryFilter) return;

    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
            <img src="${item.image || item.image_url}" class="card-img" alt="${item.name}" loading="lazy" onerror="this.style.display='none'" />
            <div class="card-body">
                <h3 class="card-title">${item.name}</h3>
                <p class="card-text">${item.description || ""}</p>
                <div class="price-tag">${(item.price || 0).toFixed(2)} Birr</div>
                <div class="action-row">
                    <input type="number" id="qty-${item.id}" class="qty-input" value="1" min="1" max="50" />
                    <button class="btn-add" data-id="${item.id}">ADD TO CART</button>
                </div>
            </div>
        `;
    container.appendChild(card);
  });
}

/* ================= CART ACTIONS ================= */

function addToCart(itemId) {
  const item = menuItems.find((i) => i.id === itemId);
  const qtyInput = document.getElementById(`qty-${itemId}`);
  let quantity = parseInt(qtyInput.value);

  // Validation
  if (!item) return showToast("Item not found", "error");
  if (isNaN(quantity) || quantity < 1) {
    quantity = 1;
    qtyInput.value = 1;
    showToast("Quantity must be at least 1", "warning");
    return;
  }

  // Add to cart state
  if (cart[itemId]) {
    cart[itemId].quantity += quantity;
  } else {
    cart[itemId] = { ...item, quantity };
  }

  saveData();
  renderCart();
  showToast(`${quantity} x ${item.name} added to cart`, "success");
}

export function renderCart() {
  const container = document.getElementById("cart-items");
  const totalEl = document.getElementById("cart-total");
  if (!container || !totalEl) return;

  container.innerHTML = "";
  let totalAmount = 0;
  const cartItems = Object.values(cart);

  if (cartItems.length === 0) {
    container.innerHTML =
      '<p class="text-muted text-center">Your cart is empty.</p>';
    totalEl.textContent = "Total: 0.00 Birr";
    return;
  }

  cartItems.forEach((item) => {
    const itemTotal = item.price * item.quantity;
    totalAmount += itemTotal;

    const row = document.createElement("div");
    row.style.cssText =
      "display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; border-bottom:1px solid #333; padding-bottom:10px;";
    row.innerHTML = `
            <div>
                <strong style="color:var(--primary-color)">${item.name}</strong> 
                <span style="color:var(--text-muted); font-size:0.9em;">x ${item.quantity}</span>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
                <span>${itemTotal.toFixed(2)} Birr</span>
                <button class="remove-btn" data-id="${item.id}" style="color:var(--danger-color); background:none; border:none; cursor:pointer; font-size:1.1rem;">
                    <i class="fas fa-trash-alt"></i>
                </button>
            </div>
        `;
    container.appendChild(row);
  });

  totalEl.textContent = `Total: ${totalAmount.toFixed(2)} Birr`;

  // ── Auto-fill address from last order ──────────────────────
  const addrInput = document.getElementById("delivery-address");
  if (addrInput && !addrInput.value) {
    // Try DB orders first via currentUser
    const tryFill = () => {
      // From localStorage orders
      const myOrders = orders
        .filter(o => o.username === currentUser?.username && o.address)
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      if (myOrders.length > 0) {
        addrInput.value = myOrders[0].address;
        addrInput.style.borderColor = "#d4af37";
        setTimeout(() => addrInput.style.borderColor = "", 1500);
      }
    };

    // Try DB first
    if (currentUser?.id) {
      fetch(`php/get_orders.php?user_id=${currentUser.id}`)
        .then(r => r.json())
        .then(data => {
          if (data.status === "success" && data.orders.length > 0) {
            const lastAddr = data.orders[0].address; // already sorted DESC
            if (lastAddr) {
              addrInput.value = lastAddr;
              addrInput.style.borderColor = "#d4af37";
              setTimeout(() => addrInput.style.borderColor = "", 1500);
            } else { tryFill(); }
          } else { tryFill(); }
        })
        .catch(tryFill);
    } else {
      tryFill();
    }
  }
}

function removeFromCart(itemId) {
  if (cart[itemId]) {
    delete cart[itemId];
    saveData();
    renderCart();
    showToast("Item removed from cart", "info");
  }
}

/* ================= ORDER PLACEMENT ================= */

async function placeOrder() {
  // Guard: must be logged in
  if (!currentUser || !currentUser.username) {
    showToast("Please log in to place an order.", "error");
    return;
  }

  const cartEntries = Object.values(cart);
  if (cartEntries.length === 0) {
    return showToast("Your cart is empty!", "warning");
  }

  const addressInput = document.getElementById("delivery-address");
  const address = addressInput.value.trim();

  // ── Address: required, minimum 3 chars, NO strict validation ──
  if (!address || address.length < 3) {
    showToast("Please enter a delivery address (at least 3 characters)", "error");
    addressInput.focus();
    addressInput.style.borderColor = "#ff3b30";
    setTimeout(() => addressInput.style.borderColor = "", 2000);
    return;
  }
  addressInput.style.borderColor = "";

  const paymentMethodEl = document.querySelector('input[name="payment-method"]:checked');
  const paymentMethod   = paymentMethodEl ? paymentMethodEl.value : "CBE";

  const totalAmount = cartEntries.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  // Build items array for PHP
  const items = cartEntries.map((item) => ({
    item_id: item.id,
    item_name: item.name,
    quantity: item.quantity,
    price: item.price,
  }));

  // Disable button to prevent double-click
  const placeBtn = document.getElementById("place-order-btn");
  if (placeBtn) {
    placeBtn.disabled = true;
    placeBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Placing Order...';
  }

  // ── If Wallet selected → call wallet_pay.php (handles order creation atomically) ──
  if (paymentMethod === "Wallet") {
    try {
      const walletRes = await fetch("php/wallet_pay.php", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          user_id: currentUser.id,
          address: address,
          items:   items,
          payment_method: "Wallet",
        }),
      });
      const walletData = await walletRes.json();

      if (walletData.status === "success") {
        // Clear cart
        Object.keys(cart).forEach((key) => delete cart[key]);
        saveData();
        renderCart();
        addressInput.value = "";

        showToast(`✅ Order #${walletData.order_id} placed! New balance: ${parseFloat(walletData.new_balance).toFixed(2)} Birr`, "success");

        // Update balance display
        const balanceEl       = document.getElementById("customer-balance");
        const walletDisplayEl = document.getElementById("wallet-balance-display");
        const formatted       = parseFloat(walletData.new_balance).toFixed(2) + " Birr";
        if (balanceEl)       balanceEl.textContent       = formatted;
        if (walletDisplayEl) walletDisplayEl.textContent = `(${formatted})`;

        // Save to localStorage too
        const { addOrder } = await import("./storage.js");
        addOrder({
          id:            walletData.order_id,
          username:      currentUser.username,
          cart:          { ...cart },
          items:         items,
          total:         totalAmount,
          address:       address,
          paymentMethod: "Wallet",
          paymentStatus: "Paid",
        });

        renderCustomerOrders();
        if (window.switchTab) window.switchTab("customer", "orders");
      } else {
        showToast(walletData.message || "Payment failed. Please try again.", "error");
      }
    } catch (err) {
      showToast("Payment failed. Please try again.", "error");
    }

    if (placeBtn) {
      placeBtn.disabled = false;
      placeBtn.innerHTML = '<i class="fas fa-shopping-bag"></i> PLACE ORDER & PAY';
    }
    return;
  }

  let dbOrderId = null;

  try {
    const res = await fetch("php/create_order.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: currentUser.id || null,
        username: currentUser.username,
        address: address,
        payment_method: paymentMethod,
        items: items,
      }),
    });
    const data = await res.json();
    if (data.status === "success") {
      dbOrderId = data.order_id;
      console.log("✅ Order saved to DB, ID:", dbOrderId);
    } else {
      console.warn("API order failed:", data.message);
    }
  } catch (err) {
    console.warn("Offline — saving order locally only");
  }

  // Always save to localStorage as well
  const { addOrder } = await import("./storage.js");
  const localOrder = addOrder({
    id: dbOrderId || undefined,
    username: currentUser.username,
    cart: { ...cart },
    items: items,
    total: totalAmount,
    address: address,
    paymentMethod: paymentMethod,
  });

  // Use DB id if available, otherwise local id
  const finalOrderId = dbOrderId || localOrder.id;

  // Clear cart
  Object.keys(cart).forEach((key) => delete cart[key]);
  saveData();
  renderCart();

  // ── If Chapa selected → go straight to payment ──────────────
  if (paymentMethod === "Chapa") {
    showToast("Order placed! Redirecting to Chapa payment...", "info");
    addressInput.value = "";
    if (placeBtn) {
      placeBtn.disabled = false;
      placeBtn.innerHTML = '<i class="fas fa-shopping-bag"></i> PLACE ORDER & PAY';
    }
    // Small delay so toast shows
    setTimeout(() => initiateChapaPay(finalOrderId, totalAmount), 800);
    return;
  }
  renderCustomerOrders();
  addressInput.value = "";

  if (placeBtn) {
    placeBtn.disabled = false;
    placeBtn.innerHTML = '<i class="fas fa-shopping-bag"></i> PLACE ORDER';
  }

  // Show payment instructions modal
  _showManualPaymentModal(paymentMethod, totalAmount, finalOrderId);

  if (window.switchTab) {
    window.switchTab("customer", "orders");
  }
}

/* ================= ORDER HISTORY ================= */

export function renderCustomerOrders() {
  const container = document.getElementById("orders-list");
  if (!container) return;

  container.innerHTML = '<p class="text-center text-muted">Loading orders...</p>';

  const userId = currentUser?.id;
  const url = userId ? `php/get_orders.php?user_id=${userId}` : null;

  const fetchPromise = url
    ? fetch(url).then((r) => r.json())
    : Promise.reject("no user id");

  fetchPromise
    .then((data) => {
      if (data.status === "success" && data.orders.length > 0) {
        _renderOrderCards(
          container,
          data.orders.map((o) => ({
            id:            o.id,
            status:        o.status,
            total:         o.total_price,
            date:          o.order_date,
            items:         o.items,
            cart:          null,
            paymentMethod: o.payment_method,
            paymentStatus: o.payment_status,
            address:       o.address,
          })),
        );
      } else {
        _renderOrdersFromLocalStorage(container);
      }
    })
    .catch(() => _renderOrdersFromLocalStorage(container));
}

function _renderOrdersFromLocalStorage(container) {
  const userOrders = orders
    .filter((o) => o.username === currentUser?.username)
    .slice()
    .reverse();

  if (userOrders.length === 0) {
    container.innerHTML =
      '<p class="text-center text-muted">No past orders found.</p>';
    return;
  }
  _renderOrderCards(
    container,
    userOrders.map((o) => ({
      id: o.id,
      status: o.status || o.orderStatus,
      total: o.total,
      date: o.date,
      items: o.items || Object.values(o.cart || {}),
      cart: o.cart,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
    })),
  );
}

function _renderOrderCards(container, orderList) {
  container.innerHTML = "";
  orderList.forEach((o) => {
    const itemsArr =
      o.items && o.items.length > 0 ? o.items : Object.values(o.cart || {});
    const itemsText = itemsArr
      .map((i) => `${i.quantity}x ${i.item_name || i.name}`)
      .join(", ");

    const trackingHtml = buildOrderTracking(o.status);

    // Payment status from DB is authoritative
    const isPaid   = (o.paymentStatus || "").toLowerCase() === "paid";
    const isChapa  = (o.paymentMethod || "") === "Chapa";

    // "Pay Now" — CBE/Telebirr unpaid only
    const showPayBtn =
      !isPaid &&
      o.status !== "Cancelled" &&
      o.id &&
      typeof o.id === "number" &&
      !isChapa;

    const payBtnHtml = showPayBtn
      ? `<button class="btn pay-chapa-btn"
           data-id="${o.id}"
           data-amount="${(o.total || 0).toFixed(2)}"
           style="margin-top:10px;width:100%;background:linear-gradient(135deg,#00b09b,#96c93d);border:none;color:#fff;padding:10px;border-radius:8px;cursor:pointer;font-weight:600;">
           <i class="fas fa-credit-card"></i> Pay Now via Chapa (${(o.total || 0).toFixed(2)} Birr)
         </button>`
      : "";

    // "View Receipt / Certificate" — Paid orders only
    const receiptBtnHtml = isPaid
      ? `<button class="view-receipt-btn"
           data-id="${o.id}"
           data-total="${(o.total || 0).toFixed(2)}"
           data-date="${o.date || ""}"
           data-method="${o.paymentMethod || ""}"
           data-items="${encodeURIComponent(itemsText)}"
           data-address="${encodeURIComponent(o.address || "")}"
           data-username="${encodeURIComponent(currentUser?.username || "")}"
           style="margin-top:10px;width:100%;display:flex;align-items:center;justify-content:center;gap:8px;
                  background:rgba(76,217,100,0.1);border:1.5px solid #4cd964;color:#4cd964;
                  padding:10px;border-radius:8px;cursor:pointer;font-weight:700;font-size:0.9rem;">
           <i class="fas fa-file-invoice"></i> 📄 View Payment Certificate
         </button>`
      : "";

    const div = document.createElement("div");
    div.className = "card";
    div.style.padding = "20px";
    div.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3 class="card-title" style="margin:0;">Order #${o.id}</h3>
        <span class="status-badge ${getOrderBadgeClass(o.status)}">${o.status || "Pending"}</span>
      </div>
      <div style="display:grid;gap:7px;color:var(--text-muted);font-size:0.9rem;">
        <p><strong>Total:</strong> <span style="color:var(--text-light);">${(o.total || 0).toFixed(2)} Birr</span></p>
        <p><strong>Date:</strong> ${o.date || "N/A"}</p>
        <p><strong>Items:</strong> ${itemsText || "N/A"}</p>
        <p><strong>Payment:</strong> ${o.paymentMethod || "N/A"} —
           <span class="status-badge ${getPaymentBadgeClass(o.paymentStatus)}">${o.paymentStatus || "Pending"}</span>
        </p>
      </div>
      ${trackingHtml}
      ${payBtnHtml}
      ${receiptBtnHtml}
    `;
    container.appendChild(div);
  });
}

/**
 * Build a visual step-by-step order tracking bar.
 * Steps: Pending → Confirmed → Preparing → On the way → Delivered
 */
function buildOrderTracking(status) {
  const steps = [
    { key: "Pending",    label: "Pending",    icon: "fa-clock" },
    { key: "Confirmed",  label: "Confirmed",  icon: "fa-check-circle" },
    { key: "Preparing",  label: "Cooking",    icon: "fa-fire" },
    { key: "On the way", label: "On the Way", icon: "fa-motorcycle" },
    { key: "Delivered",  label: "Delivered",  icon: "fa-box-open" },
  ];

  const statusOrder = steps.map((s) => s.key);
  const currentIndex = statusOrder.indexOf(status);

  if (status === "Cancelled") {
    return `<div style="margin-top:12px;padding:8px 12px;background:rgba(255,59,48,0.15);border-radius:8px;color:#ff3b30;font-size:0.85rem;text-align:center;">
              <i class="fas fa-times-circle"></i> Order Cancelled
            </div>`;
  }

  const stepsHtml = steps
    .map((step, i) => {
      const isDone    = i < currentIndex;
      const isActive  = i === currentIndex;
      const color     = isDone || isActive ? "#d4af37" : "#555";
      const bgColor   = isActive ? "rgba(212,175,55,0.2)" : "transparent";
      const fontWeight = isActive ? "bold" : "normal";
      const lineColor = i < currentIndex ? "#d4af37" : "#333";

      return `
        <div style="display:flex;flex-direction:column;align-items:center;flex:1;position:relative;">
          ${i > 0 ? `<div style="position:absolute;top:14px;left:-50%;width:100%;height:2px;background:${lineColor};z-index:0;"></div>` : ""}
          <div style="width:28px;height:28px;border-radius:50%;background:${isActive ? "#d4af37" : isDone ? "rgba(212,175,55,0.4)" : "#2a2a2a"};
                      border:2px solid ${color};display:flex;align-items:center;justify-content:center;
                      z-index:1;position:relative;">
            <i class="fas ${step.icon}" style="font-size:11px;color:${color};"></i>
          </div>
          <span style="font-size:9px;margin-top:4px;color:${color};font-weight:${fontWeight};text-align:center;line-height:1.2;">${step.label}</span>
        </div>`;
    })
    .join("");

  return `
    <div style="margin-top:16px;padding:12px;background:rgba(255,255,255,0.03);border-radius:10px;border:1px solid #2a2a2a;">
      <p style="font-size:0.75rem;color:#888;margin-bottom:10px;"><i class="fas fa-map-marker-alt"></i> Order Tracking</p>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;position:relative;">
        ${stepsHtml}
      </div>
    </div>`;
}

function getOrderBadgeClass(status) {
  const s = (status || "").toLowerCase();
  if (s === "delivered") return "status-success";
  if (s === "preparing") return "status-primary";
  if (s === "on the way") return "status-info";
  if (s === "cancelled") return "status-danger";
  return "status-warning";
}

function getPaymentBadgeClass(status) {
  const s = (status || "").toLowerCase();
  if (s === "paid" || s === "confirmed") return "status-success";
  if (s === "failed") return "status-danger";
  return "status-warning";
}

/* ================= VALIDATION FUNCTIONS ================= */

// የተጠቃሚ ስም ማረጋገጫ - ቁጥር እና special character መግባት የለባቸውም
export function validateUsername(username) {
  // ባዶ መሆኑን ማረጋገጥ
  if (!username || username.trim() === "") {
    showToast("Username cannot be empty!", "error");
    return false;
  }

  // ቁጥር መኖሩን ማረጋገጥ
  const hasNumber = /\d/;
  if (hasNumber.test(username)) {
    showToast("Username cannot contain numbers!", "error");
    return false;
  }

  // Special character መኖሩን ማረጋገጥ
  const specialChars = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]+/;
  if (specialChars.test(username)) {
    showToast("Username cannot contain special characters!", "error");
    return false;
  }

  return true;
}

// የይለፍ ቃል ማረጋገጫ - ቢያንስ 3 ፊደል ወይም ቢያንስ 3 ቁጥር መኖር አለበት
export function validatePassword(password) {
  // ባዶ መሆኑን ማረጋገጥ
  if (!password || password === "") {
    showToast("Password cannot be empty!", "error");
    return false;
  }

  // የፊደላት ብዛት መቁጠር
  let letterCount = 0;
  let digitCount = 0;

  for (let i = 0; i < password.length; i++) {
    let char = password[i];

    // ፊደል መሆኑን ማረጋገጥ (a-z ወይም A-Z)
    if ((char >= "a" && char <= "z") || (char >= "A" && char <= "Z")) {
      letterCount++;
    }

    // ቁጥር መሆኑን ማረጋገጥ (0-9)
    if (char >= "0" && char <= "9") {
      digitCount++;
    }
  }

  // ቢያንስ 3 ፊደል ወይም ቢያንስ 3 ቁጥር መኖር አለበት
  if (letterCount >= 3) {
    return true;
  }

  if (digitCount >= 3) {
    return true;
  }

  // ከላይ ያሉት ሁለቱም ካልሟሉ
  showToast(
    "Password must have at least 3 letters OR at least 3 digits!",
    "error",
  );
  return false;
}

// ሙሉ ምዝገባ ማረጋገጫ
export function validateRegistration(username, password, confirmPassword) {
  if (!validateUsername(username)) {
    return false;
  }

  if (!validatePassword(password)) {
    return false;
  }

  if (password !== confirmPassword) {
    showToast("Passwords do not match!", "error");
    return false;
  }

  showToast("Registration successful!", "success");
  return true;
}

/* ================= EVENT LISTENERS ================= */

export function setupCustomerListeners() {
  // Menu listeners
  const categoryFilter = document.getElementById("category-filter");
  if (categoryFilter) {
    categoryFilter.addEventListener("change", renderMenu);
  }

      // ── Payment method hint update ──────────────────────────
      const paymentInfoBox = document.getElementById("payment-info-box");
      const paymentInfos = {
        CBE: {
          color: "#d4af37",
          html: `<i class="fas fa-university" style="color:#d4af37;"></i> <strong style="color:#d4af37;">CBE Transfer</strong><br>
                 Transfer to: <strong style="color:#fff;">1000123456789</strong> (Commercial Bank of Ethiopia)<br>
                 Account Name: <strong style="color:#fff;">Food Order Restaurant</strong><br>
                 <span style="color:#888;">After transfer, show receipt to delivery rider for confirmation.</span>`
        },
        Telebirr: {
          color: "#00b09b",
          html: `<i class="fas fa-mobile-alt" style="color:#00b09b;"></i> <strong style="color:#00b09b;">Telebirr</strong><br>
                 Send to: <strong style="color:#fff;">0912 345 678</strong><br>
                 Account Name: <strong style="color:#fff;">Food Order Restaurant</strong><br>
                 <span style="color:#888;">After sending, show screenshot to delivery rider for confirmation.</span>`
        },
        Chapa: {
          color: "#96c93d",
          html: `<i class="fas fa-credit-card" style="color:#96c93d;"></i> <strong style="color:#96c93d;">Pay via Chapa</strong><br>
                 You will be redirected to Chapa's secure payment page.<br>
                 <span style="color:#888;">Supports: Bank transfer, Telebirr, Credit/Debit card.</span>`
        },
        Wallet: {
          color: "#d4af37",
          html: `<i class="fas fa-wallet" style="color:#d4af37;"></i> <strong style="color:#d4af37;">Wallet / Balance</strong><br>
                 Your wallet balance will be deducted instantly when you place the order.<br>
                 <span style="color:#888;">Make sure you have sufficient balance before placing the order.</span>`
        }
      };

      document.querySelectorAll('input[name="payment-method"]').forEach((radio) => {
        radio.addEventListener("change", () => {
          const hint = document.getElementById("payment-hint");
          const btn  = document.getElementById("place-order-btn");

          // Update info box
          if (paymentInfoBox) {
            const info = paymentInfos[radio.value];
            if (info && radio.checked) {
              paymentInfoBox.style.display = "block";
              paymentInfoBox.style.borderColor = info.color;
              paymentInfoBox.innerHTML = info.html;
            }
          }

          if (radio.value === "Chapa" && radio.checked) {
            if (hint) hint.textContent = "You will be redirected to Chapa to complete payment after placing order.";
            if (btn)  btn.innerHTML = '<i class="fas fa-credit-card"></i> PLACE ORDER & PAY WITH CHAPA';
          } else if (radio.value === "Wallet" && radio.checked) {
            if (hint) hint.textContent = "Your wallet balance will be deducted instantly when you place the order.";
            if (btn)  btn.innerHTML = '<i class="fas fa-wallet"></i> PLACE ORDER & PAY WITH WALLET';
          } else if (radio.checked) {
            if (hint) hint.textContent = `Place order then pay via ${radio.value}.`;
            if (btn)  btn.innerHTML = '<i class="fas fa-shopping-bag"></i> PLACE ORDER';
          }

          // Highlight selected payment option
          document.querySelectorAll(".payment-option").forEach((lbl) => {
            lbl.style.borderColor = "#333";
            lbl.style.background  = "transparent";
          });
          radio.closest(".payment-option").style.borderColor = "#d4af37";
          radio.closest(".payment-option").style.background  = "rgba(212,175,55,0.08)";
        });
      });
      // Trigger once to highlight default
      const defaultRadio = document.querySelector('input[name="payment-method"]:checked');
      if (defaultRadio) defaultRadio.dispatchEvent(new Event("change"));

  // Place Order listener
  const placeOrderBtn = document.getElementById("place-order-btn");
  if (placeOrderBtn) {
    placeOrderBtn.addEventListener("click", placeOrder);
  }

  // Delegation for "Add to Cart" in Menu
  const menuContainer = document.getElementById("menu-items");
  if (menuContainer) {
    menuContainer.addEventListener("click", (e) => {
      if (e.target.classList.contains("btn-add")) {
        const id = parseInt(e.target.dataset.id);
        addToCart(id);
      }
    });
  }

  // Delegation for "Remove" in Cart
  const cartContainer = document.getElementById("cart-items");
  if (cartContainer) {
    cartContainer.addEventListener("click", (e) => {
      const btn = e.target.closest(".remove-btn");
      if (btn) {
        const id = parseInt(btn.dataset.id);
        removeFromCart(id);
      }
    });
  }

  // Delegation for "Pay with Chapa" in Orders list
  const ordersContainer = document.getElementById("orders-list");
  if (ordersContainer) {
    ordersContainer.addEventListener("click", (e) => {
      const payBtn = e.target.closest(".pay-chapa-btn");
      if (payBtn) {
        const orderId = parseInt(payBtn.dataset.id);
        const amount  = parseFloat(payBtn.dataset.amount);
        initiateChapaPay(orderId, amount);
        return;
      }
      const rcptBtn = e.target.closest(".view-receipt-btn");
      if (rcptBtn) {
        const orderId = rcptBtn.dataset.id;
        // Fetch this specific order by ID — guaranteed to get all fields
        fetch(`php/get_orders.php?order_id=${orderId}`)
          .then(r => r.json())
          .then(d => {
            const dbO = d.orders?.[0];
            const itemsText = decodeURIComponent(rcptBtn.dataset.items);
            showReceiptModal({
              id:       orderId,
              total:    dbO ? parseFloat(dbO.total_price).toFixed(2) : rcptBtn.dataset.total,
              date:     dbO?.order_date     || rcptBtn.dataset.date    || "",
              method:   dbO?.payment_method || rcptBtn.dataset.method  || "Chapa",
              items:    itemsText,
              address:  dbO?.address        || decodeURIComponent(rcptBtn.dataset.address || ""),
              username: dbO?.username       || decodeURIComponent(rcptBtn.dataset.username) || currentUser?.username || "",
              role:     "customer",
            });
          })
          .catch(() => showReceiptModal({
            id:       orderId,
            total:    rcptBtn.dataset.total,
            date:     rcptBtn.dataset.date    || "",
            method:   rcptBtn.dataset.method  || "Chapa",
            items:    decodeURIComponent(rcptBtn.dataset.items),
            address:  decodeURIComponent(rcptBtn.dataset.address || ""),
            username: decodeURIComponent(rcptBtn.dataset.username) || currentUser?.username || "",
            role:     "customer",
          }));
      }
    });
  }
}

/**
 * Show manual payment instructions after CBE/Telebirr order is placed.
 */
function _showManualPaymentModal(method, amount, orderId) {
  const existing = document.getElementById("manual-pay-modal");
  if (existing) existing.remove();

  const isCBE = method === "CBE";
  const color  = isCBE ? "#d4af37" : "#00b09b";
  const icon   = isCBE ? "🏦" : "📱";

  const details = isCBE
    ? { account: "1000123456789", name: "Food Order Restaurant", bank: "Commercial Bank of Ethiopia (CBE)", how: "Transfer via CBE mobile app or branch" }
    : { account: "0912 345 678",  name: "Food Order Restaurant", bank: "Telebirr",                          how: "Send via Telebirr app" };

  const overlay = document.createElement("div");
  overlay.id = "manual-pay-modal";
  overlay.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.88);z-index:999999;display:flex;align-items:center;justify-content:center;font-family:'Outfit',sans-serif;";

  overlay.innerHTML = `
    <div style="background:#1a1a2e;border:2px solid ${color};border-radius:16px;padding:32px 28px;max-width:420px;width:92%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.6);">
      <div style="font-size:3rem;margin-bottom:8px;">${icon}</div>
      <h2 style="color:${color};margin:0 0 6px;font-size:1.4rem;">Order #${orderId} Placed!</h2>
      <p style="color:#aaa;margin:0 0 20px;font-size:0.9rem;">Please transfer <strong style="color:#fff;font-size:1.1rem;">${amount.toFixed(2)} Birr</strong> to complete your order.</p>

      <div style="background:#111;border-radius:10px;padding:18px;margin-bottom:20px;text-align:left;border:1px solid #333;">
        <div style="color:#888;font-size:0.75rem;font-weight:600;text-transform:uppercase;letter-spacing:1px;margin-bottom:12px;">${method} Payment Details</div>
        <div style="display:grid;gap:10px;font-size:0.9rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="color:#888;">Account Number</span>
            <strong style="color:#fff;font-size:1.05rem;letter-spacing:1px;">${details.account}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="color:#888;">Account Name</span>
            <strong style="color:#fff;">${details.name}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="color:#888;">Bank</span>
            <span style="color:#ccc;">${details.bank}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="color:#888;">Amount</span>
            <strong style="color:${color};font-size:1.1rem;">${amount.toFixed(2)} Birr</strong>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="color:#888;">Reference</span>
            <span style="color:#ccc;">Order #${orderId}</span>
          </div>
        </div>
      </div>

      <div style="background:rgba(255,204,0,0.08);border:1px solid #ffcc00;border-radius:8px;padding:10px 14px;margin-bottom:18px;font-size:0.82rem;color:#ffcc00;text-align:left;">
        ⚠️ After payment, show your transfer receipt to the delivery rider. Admin will confirm and update your order status.
      </div>

      <button onclick="document.getElementById('manual-pay-modal').remove()"
        style="width:100%;padding:13px;background:${color};color:#000;border:none;border-radius:8px;font-size:1rem;font-weight:700;cursor:pointer;">
        ✓ Got it — I'll pay now
      </button>
    </div>
  `;

  document.body.appendChild(overlay);
  // Auto-close after 60 seconds
  setTimeout(() => { if (overlay.parentElement) overlay.remove(); }, 60000);
}

/**
 * Show a printable receipt/certificate modal for a paid order.
 * Customer: proof of payment certificate with 20s countdown option.
 * Admin: includes Transaction Ref for audit.
 */
export function showReceiptModal(o) {
  const existing = document.getElementById("receipt-modal-overlay");
  if (existing) existing.remove();

  const isAdmin = o.role === "admin";

  // Fetch tx_ref from DB
  const fetchTxRef = o.id
    ? fetch(`php/get_orders.php?role=admin`)
        .then(r => r.json())
        .then(d => {
          const found = (d.orders || []).find(ord => String(ord.id) === String(o.id));
          return found?.tx_ref || "N/A";
        })
        .catch(() => "N/A")
    : Promise.resolve("N/A");

  fetchTxRef.then(txRef => {
    const now = new Date().toLocaleString();
    const receiptNo = `RCP-${o.id}-${Date.now().toString().slice(-5)}`;

    const overlay = document.createElement("div");
    overlay.id = "receipt-modal-overlay";
    overlay.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.9);z-index:2147483647;display:flex;align-items:center;justify-content:center;font-family:'Outfit',sans-serif;overflow-y:auto;padding:20px 0;";

    overlay.innerHTML = `
      <div id="receipt-card" style="background:#fff;color:#111;border-radius:14px;padding:30px 26px;max-width:460px;width:94%;box-shadow:0 20px 60px rgba(0,0,0,0.5);position:relative;">

        <!-- Watermark PAID -->
        <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-30deg);font-size:5rem;font-weight:900;color:rgba(76,217,100,0.08);pointer-events:none;white-space:nowrap;z-index:0;">PAID</div>

        <!-- Header -->
        <div style="text-align:center;border-bottom:2px dashed #ddd;padding-bottom:14px;margin-bottom:14px;position:relative;z-index:1;">
          <div style="font-size:2.2rem;margin-bottom:4px;">🍽️</div>
          <h2 style="margin:0;font-size:1.25rem;font-weight:700;">Food Order Restaurant</h2>
          <p style="margin:3px 0 0;color:#666;font-size:0.78rem;">Official Payment Certificate</p>
          <div style="margin-top:8px;display:inline-block;background:#d4edda;color:#155724;padding:3px 14px;border-radius:20px;font-size:0.8rem;font-weight:700;">✅ PAYMENT CONFIRMED</div>
        </div>

        <!-- Details table -->
        <table style="width:100%;border-collapse:collapse;font-size:0.86rem;margin-bottom:12px;position:relative;z-index:1;">
          <tr style="background:#f9f9f9;"><td style="padding:6px 8px;color:#555;width:42%;border-radius:4px 0 0 4px;">Certificate No.</td>
              <td style="padding:6px 8px;font-weight:700;font-family:monospace;">${receiptNo}</td></tr>
          <tr><td style="padding:6px 8px;color:#555;">Order ID</td>
              <td style="padding:6px 8px;font-weight:700;">#${o.id}</td></tr>
          <tr style="background:#f9f9f9;"><td style="padding:6px 8px;color:#555;">Customer</td>
              <td style="padding:6px 8px;">${o.username || "N/A"}</td></tr>
          <tr><td style="padding:6px 8px;color:#555;">Order Date</td>
              <td style="padding:6px 8px;">${o.date || "N/A"}</td></tr>
          <tr style="background:#f9f9f9;"><td style="padding:6px 8px;color:#555;">Payment Method</td>
              <td style="padding:6px 8px;">${o.method || "N/A"}</td></tr>
          <tr><td style="padding:6px 8px;color:#555;">Payment Status</td>
              <td style="padding:6px 8px;"><span style="background:#d4edda;color:#155724;padding:2px 10px;border-radius:20px;font-size:0.78rem;font-weight:700;">✅ PAID</span></td></tr>
          ${isAdmin && txRef !== "N/A" ? `
          <tr style="background:#fff8e1;"><td style="padding:6px 8px;color:#555;">Transaction Ref</td>
              <td style="padding:6px 8px;font-family:monospace;font-size:0.75rem;word-break:break-all;color:#333;">${txRef}</td></tr>` : ""}
          ${o.address ? `<tr><td style="padding:6px 8px;color:#555;">Delivery Address</td>
              <td style="padding:6px 8px;">${decodeURIComponent(o.address || "")}</td></tr>` : ""}
        </table>

        <!-- Items -->
        <div style="border-top:1px dashed #ddd;border-bottom:1px dashed #ddd;padding:10px 8px;margin-bottom:12px;position:relative;z-index:1;">
          <div style="font-size:0.75rem;font-weight:700;color:#555;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:5px;">Items Ordered</div>
          <div style="font-size:0.86rem;color:#333;line-height:1.7;">${o.items || "N/A"}</div>
        </div>

        <!-- Total -->
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;padding:10px 8px;background:#f0fff4;border-radius:8px;position:relative;z-index:1;">
          <span style="font-size:0.95rem;font-weight:600;color:#333;">Total Amount Paid</span>
          <span style="font-size:1.5rem;font-weight:800;color:#155724;">${parseFloat(o.total || 0).toFixed(2)} Birr</span>
        </div>

        <!-- Footer -->
        <div style="text-align:center;font-size:0.72rem;color:#999;border-top:1px solid #eee;padding-top:10px;margin-bottom:14px;position:relative;z-index:1;">
          Generated: ${now}<br>
          This is an official proof of payment. Present to delivery rider if needed.
        </div>

        <!-- Buttons -->
        <div style="display:flex;gap:10px;position:relative;z-index:1;">
          <button onclick="window.print()"
            style="flex:1;padding:11px;background:#d4af37;color:#000;border:none;border-radius:8px;font-size:0.92rem;font-weight:700;cursor:pointer;">
            🖨️ Print
          </button>
          <button onclick="document.getElementById('receipt-modal-overlay').remove()"
            style="flex:1;padding:11px;background:#eee;color:#333;border:none;border-radius:8px;font-size:0.92rem;font-weight:600;cursor:pointer;">
            ✕ Close
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) overlay.remove();
    });
  });
}

/**
 * Simple Chapa redirect — no complex modal, just redirect immediately.
 */
function showChapaRedirectNotice(checkoutUrl, amount) {
  // Remove any existing notice
  const existing = document.getElementById("chapa-redirect-notice");
  if (existing) existing.remove();

  showToast(`✅ Order placed! Redirecting to Chapa to pay ${amount.toFixed(2)} Birr...`, "success");

  // Redirect after 1.5 seconds so toast is visible
  setTimeout(() => {
    window.location.href = checkoutUrl;
  }, 1500);
}

/**
 * Detect the base path of the project dynamically.
 * Works whether hosted at / or /food_order/php_min_project1/ or any subfolder.
 */
function getBasePath() {
  // Get the path up to and including the folder that contains index.html
  const path = window.location.pathname;
  // Remove trailing filename if present (e.g. /index.html)
  const base = path.endsWith("/")
    ? path
    : path.substring(0, path.lastIndexOf("/") + 1);
  return base; // e.g. "/food_order/php_min_project1/" or "/"
}

/**
 * Initiate Chapa payment for an order.
 */
async function initiateChapaPay(orderId, amount) {
  const btn = document.querySelector(`.pay-chapa-btn[data-id="${orderId}"]`);
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting to Chapa...';
  }

  // Format phone for Chapa — must be 09xxxxxxxx or +251xxxxxxxxx
  let phone = currentUser?.phone || "";
  if (phone) {
    phone = phone.replace(/[\s\-\(\)]/g, "");
    if (phone.startsWith("+251")) phone = "0" + phone.slice(4);
    else if (phone.startsWith("251")) phone = "0" + phone.slice(3);
  }

  // If no valid phone, ask user to enter one before proceeding
  if (!phone || !/^0[97]\d{8}$/.test(phone)) {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i class="fas fa-credit-card"></i> Pay with Chapa (${amount.toFixed(2)} Birr)`;
    }
    _askPhoneThenPay(orderId, amount);
    return;
  }

  await _doChapaPay(orderId, amount, phone, btn);
}

/**
 * Show a small modal asking for phone number, then proceed with payment.
 */
function _askPhoneThenPay(orderId, amount) {
  // Remove existing modal if any
  document.getElementById("chapa-phone-modal")?.remove();

  const modal = document.createElement("div");
  modal.id = "chapa-phone-modal";
  modal.style.cssText = `
    position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:99999;
    display:flex;align-items:center;justify-content:center;
  `;
  modal.innerHTML = `
    <div style="background:#1a1a2e;border:1.5px solid #d4af37;border-radius:14px;padding:28px 24px;width:340px;max-width:95vw;font-family:'Outfit',sans-serif;">
      <h3 style="color:#d4af37;margin:0 0 8px;font-size:1.1rem;">
        <i class="fas fa-mobile-alt"></i> Phone Number Required
      </h3>
      <p style="color:#aaa;font-size:0.85rem;margin:0 0 16px;">
        Chapa needs your phone number to process the payment.<br>
        Format: <strong style="color:#fff;">09xxxxxxxx</strong> or <strong style="color:#fff;">+2519xxxxxxxx</strong>
      </p>
      <input
        id="chapa-phone-input"
        type="tel"
        placeholder="e.g. 0912345678"
        style="width:100%;padding:10px 14px;border-radius:8px;border:1.5px solid #444;background:#0d0d1a;color:#fff;font-size:1rem;box-sizing:border-box;outline:none;"
      />
      <p id="chapa-phone-error" style="color:#ff3b30;font-size:0.8rem;margin:6px 0 0;display:none;"></p>
      <div style="display:flex;gap:10px;margin-top:18px;">
        <button id="chapa-phone-cancel" style="flex:1;padding:10px;border-radius:8px;border:1px solid #555;background:transparent;color:#aaa;cursor:pointer;font-size:0.9rem;">
          Cancel
        </button>
        <button id="chapa-phone-confirm" style="flex:2;padding:10px;border-radius:8px;border:none;background:#d4af37;color:#000;font-weight:700;cursor:pointer;font-size:0.9rem;">
          <i class="fas fa-arrow-right"></i> Continue to Pay
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const input   = document.getElementById("chapa-phone-input");
  const errEl   = document.getElementById("chapa-phone-error");
  const confirmBtn = document.getElementById("chapa-phone-confirm");
  const cancelBtn  = document.getElementById("chapa-phone-cancel");

  input.focus();

  cancelBtn.addEventListener("click", () => modal.remove());
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });

  confirmBtn.addEventListener("click", async () => {
    let p = input.value.trim().replace(/[\s\-\(\)]/g, "");
    if (p.startsWith("+251")) p = "0" + p.slice(4);
    else if (p.startsWith("251") && p.length === 12) p = "0" + p.slice(3);

    if (!/^0[97]\d{8}$/.test(p)) {
      errEl.textContent = "Invalid phone. Use format: 09xxxxxxxx or 07xxxxxxxx";
      errEl.style.display = "block";
      input.style.borderColor = "#ff3b30";
      return;
    }

    // Save phone to currentUser for future use
    if (currentUser) {
      currentUser.phone = p;
      window.currentUser = currentUser;
    }

    modal.remove();

    const btn = document.querySelector(`.pay-chapa-btn[data-id="${orderId}"]`);
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting to Chapa...';
    }
    await _doChapaPay(orderId, amount, p, btn);
  });

  // Allow Enter key
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") confirmBtn.click();
  });
}

/**
 * Actually send the Chapa payment request.
 */
async function _doChapaPay(orderId, amount, phone, btn) {
  const basePath = getBasePath();
  const paymentUrl = `${basePath}php/chapa_bank_charge.php`;

  try {
    const res = await fetch(paymentUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: orderId,
        amount: amount,
        email: currentUser?.email || `${currentUser?.username || "customer"}@gmail.com`,
        first_name: currentUser?.username || "Customer",
        last_name: "User",
        phone: phone,
      }),
    });

    // Check if response is actually JSON (not a 404 HTML page)
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      const text = await res.text();
      console.error("Non-JSON response from server:", text.substring(0, 200));
      showToast(
        `❌ Server error (HTTP ${res.status}). Make sure XAMPP is running and project is in htdocs.`,
        "error"
      );
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i class="fas fa-credit-card"></i> Pay with Chapa (${amount.toFixed(2)} Birr)`;
      }
      return;
    }

    const data = await res.json();

    if (data.status === "success" && data.checkout_url) {
      showChapaRedirectNotice(data.checkout_url, amount);
    } else {
      let errMsg = "Payment initialization failed";
      if (data.message) {
        if (typeof data.message === "string") {
          errMsg = data.message;
        } else if (typeof data.message === "object") {
          errMsg = Object.entries(data.message)
            .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`)
            .join(" | ");
        }
      } else if (data.details) {
        if (typeof data.details === "string") {
          errMsg = data.details;
        } else if (data.details?.message) {
          errMsg = typeof data.details.message === "string"
            ? data.details.message
            : JSON.stringify(data.details.message);
        }
      }

      console.error("Chapa error full response:", JSON.stringify(data));
      showToast(`❌ Chapa: ${errMsg}`, "error");

      if (btn) {
        btn.disabled = false;
        btn.innerHTML = `<i class="fas fa-credit-card"></i> Pay with Chapa (${amount.toFixed(2)} Birr)`;
      }
    }
  } catch (err) {
    console.error("Chapa fetch error:", err);
    let msg = "❌ Cannot reach payment server. ";
    if (window.location.protocol === "file:") {
      msg += "You are opening the file directly (file://). Open via XAMPP: http://localhost/food_order/php_min_project1/";
    } else {
      msg += "Make sure XAMPP Apache is running.";
    }
    showToast(msg, "error");
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i class="fas fa-credit-card"></i> Pay with Chapa (${amount.toFixed(2)} Birr)`;
    }
  }
}

/* ================= WALLET BALANCE ================= */

/**
 * Fetch and display the customer's wallet balance.
 * Also renders the top-up section in the wallet area.
 */
export async function loadBalance(userId) {
  const balanceEl        = document.getElementById("customer-balance");
  const walletDisplayEl  = document.getElementById("wallet-balance-display");

  if (balanceEl) balanceEl.textContent = "Loading...";

  try {
    const res  = await fetch(`php/get_balance.php?user_id=${userId}`);
    const data = await res.json();

    if (data.status === "success") {
      const bal       = parseFloat(data.balance);
      const formatted = bal.toFixed(2) + " Birr";
      if (balanceEl)       balanceEl.textContent       = formatted;
      if (walletDisplayEl) walletDisplayEl.textContent = `(${formatted})`;
      _renderWalletTopupCard(userId, bal);
    } else {
      if (balanceEl)       balanceEl.textContent       = "—";
      if (walletDisplayEl) walletDisplayEl.textContent = "";
    }
  } catch (err) {
    if (balanceEl)       balanceEl.textContent       = "—";
    if (walletDisplayEl) walletDisplayEl.textContent = "";
  }
}

/**
 * Render the wallet top-up card inside #customer-wallet-topup-area.
 * Shows current balance + amount input + "Top Up via Chapa" button.
 */
function _renderWalletTopupCard(userId, currentBalance) {
  const area = document.getElementById("customer-wallet-topup-area");
  if (!area) return;

  area.innerHTML = `
    <div class="card" style="padding:20px;margin-bottom:16px;background:linear-gradient(135deg,rgba(212,175,55,0.1),rgba(212,175,55,0.03));border:1.5px solid rgba(212,175,55,0.4);">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:8px;">
        <div>
          <div style="font-size:0.75rem;color:#888;font-weight:600;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px;">
            <i class="fas fa-wallet" style="color:#d4af37;"></i> My Wallet Balance
          </div>
          <div style="font-size:1.8rem;font-weight:800;color:#d4af37;">${currentBalance.toFixed(2)} <span style="font-size:1rem;font-weight:400;">Birr</span></div>
        </div>
        <div style="background:rgba(76,217,100,0.1);border:1px solid #4cd964;border-radius:8px;padding:8px 14px;font-size:0.8rem;color:#4cd964;text-align:center;">
          <i class="fas fa-shield-alt"></i><br>Instant<br>Payment
        </div>
      </div>

      <div style="border-top:1px solid #333;padding-top:16px;">
        <div style="font-size:0.85rem;color:#aaa;margin-bottom:10px;font-weight:600;">
          <i class="fas fa-plus-circle" style="color:#d4af37;"></i> Top Up Wallet via Chapa
        </div>
        <div style="display:grid;grid-template-columns:1fr auto;gap:10px;align-items:end;margin-bottom:10px;">
          <div>
            <label style="font-size:0.75rem;color:#888;display:block;margin-bottom:4px;">Amount (Birr)</label>
            <input type="number" id="wallet-topup-amount" class="form-input"
              placeholder="e.g. 500" min="10" step="1"
              style="font-size:1rem;" />
          </div>
          <button id="wallet-topup-btn"
            style="padding:12px 20px;background:#d4af37;color:#000;border:none;border-radius:8px;
                   font-weight:700;cursor:pointer;font-size:0.9rem;white-space:nowrap;height:48px;">
            <i class="fas fa-credit-card"></i> Pay via Chapa
          </button>
        </div>
        <!-- Quick amount buttons -->
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${[100,200,500,1000,2000].map(v =>
            `<button class="topup-quick-btn" data-amount="${v}"
               style="padding:6px 14px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.3);
                      color:#d4af37;border-radius:20px;cursor:pointer;font-size:0.8rem;font-weight:600;">
               +${v}
             </button>`
          ).join("")}
        </div>
        <div style="margin-top:10px;font-size:0.75rem;color:#666;">
          <i class="fas fa-info-circle"></i> After top-up, use <strong style="color:#d4af37;">Wallet</strong> payment when ordering — instant, no bank details needed.
        </div>
      </div>
    </div>
  `;

  // Quick amount buttons
  area.querySelectorAll(".topup-quick-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const input = document.getElementById("wallet-topup-amount");
      if (input) input.value = btn.dataset.amount;
    });
  });

  // Top-up button
  const topupBtn = document.getElementById("wallet-topup-btn");
  if (topupBtn) {
    topupBtn.addEventListener("click", () => _initiateWalletTopup(userId));
  }
}

/**
 * Initiate Chapa payment for wallet top-up.
 */
async function _initiateWalletTopup(userId) {
  const input  = document.getElementById("wallet-topup-amount");
  const amount = input ? parseFloat(input.value) : 0;

  if (!amount || isNaN(amount) || amount < 10) {
    showToast("Please enter at least 10 Birr to top up.", "error");
    return;
  }

  // Check phone — if missing or invalid, ask user first
  let phone = window.currentUser?.phone || "";
  if (phone) {
    phone = phone.replace(/[\s\-\(\)]/g, "");
    if (phone.startsWith("+251")) phone = "0" + phone.slice(4);
    else if (phone.startsWith("251") && phone.length === 12) phone = "0" + phone.slice(3);
  }

  if (!phone || !/^0[97]\d{8}$/.test(phone)) {
    _askPhoneForTopup(userId, amount);
    return;
  }

  await _doWalletTopup(userId, amount, phone);
}

/**
 * Ask user for phone number before wallet top-up.
 */
function _askPhoneForTopup(userId, amount) {
  document.getElementById("chapa-phone-modal")?.remove();

  const modal = document.createElement("div");
  modal.id = "chapa-phone-modal";
  modal.style.cssText = `
    position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:99999;
    display:flex;align-items:center;justify-content:center;
  `;
  modal.innerHTML = `
    <div style="background:#1a1a2e;border:1.5px solid #d4af37;border-radius:14px;padding:28px 24px;width:340px;max-width:95vw;font-family:'Outfit',sans-serif;">
      <h3 style="color:#d4af37;margin:0 0 8px;font-size:1.1rem;">
        <i class="fas fa-mobile-alt"></i> Phone Number Required
      </h3>
      <p style="color:#aaa;font-size:0.85rem;margin:0 0 16px;">
        Chapa needs your phone number to process the top-up.<br>
        Format: <strong style="color:#fff;">09xxxxxxxx</strong> or <strong style="color:#fff;">+2519xxxxxxxx</strong>
      </p>
      <input
        id="chapa-phone-input"
        type="tel"
        placeholder="e.g. 0912345678"
        style="width:100%;padding:10px 14px;border-radius:8px;border:1.5px solid #444;background:#0d0d1a;color:#fff;font-size:1rem;box-sizing:border-box;outline:none;"
      />
      <p id="chapa-phone-error" style="color:#ff3b30;font-size:0.8rem;margin:6px 0 0;display:none;"></p>
      <div style="display:flex;gap:10px;margin-top:18px;">
        <button id="chapa-phone-cancel" style="flex:1;padding:10px;border-radius:8px;border:1px solid #555;background:transparent;color:#aaa;cursor:pointer;font-size:0.9rem;">
          Cancel
        </button>
        <button id="chapa-phone-confirm" style="flex:2;padding:10px;border-radius:8px;border:none;background:#d4af37;color:#000;font-weight:700;cursor:pointer;font-size:0.9rem;">
          <i class="fas fa-arrow-right"></i> Continue to Pay
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const inputEl    = document.getElementById("chapa-phone-input");
  const errEl      = document.getElementById("chapa-phone-error");
  const confirmBtn = document.getElementById("chapa-phone-confirm");
  const cancelBtn  = document.getElementById("chapa-phone-cancel");

  inputEl.focus();
  cancelBtn.addEventListener("click", () => modal.remove());
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });

  confirmBtn.addEventListener("click", async () => {
    let p = inputEl.value.trim().replace(/[\s\-\(\)]/g, "");
    if (p.startsWith("+251")) p = "0" + p.slice(4);
    else if (p.startsWith("251") && p.length === 12) p = "0" + p.slice(3);

    if (!/^0[97]\d{8}$/.test(p)) {
      errEl.textContent = "Invalid phone. Use format: 09xxxxxxxx or 07xxxxxxxx";
      errEl.style.display = "block";
      inputEl.style.borderColor = "#ff3b30";
      return;
    }

    if (window.currentUser) {
      window.currentUser.phone = p;
    }

    modal.remove();
    await _doWalletTopup(userId, amount, p);
  });

  inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter") confirmBtn.click(); });
}

/**
 * Actually send the wallet top-up request to Chapa.
 */
async function _doWalletTopup(userId, amount, phone) {
  const btn = document.getElementById("wallet-topup-btn");
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting...';
  }

  try {
    const res  = await fetch("php/chapa_topup.php", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        user_id:    userId,
        amount:     amount,
        email:      `${window.currentUser?.username || "user"}@gmail.com`,
        first_name: window.currentUser?.username || "Customer",
        last_name:  "User",
        phone:      phone,
      }),
    });
    const data = await res.json();

    if (data.status === "success" && data.checkout_url) {
      showToast(`Redirecting to Chapa to top up ${amount.toFixed(2)} Birr...`, "info");
      setTimeout(() => { window.location.href = data.checkout_url; }, 1000);
    } else {
      showToast(data.message || "Could not initiate top-up. Try again.", "error");
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-credit-card"></i> Pay via Chapa';
      }
    }
  } catch (err) {
    showToast("Server error. Make sure XAMPP is running.", "error");
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-credit-card"></i> Pay via Chapa';
    }
  }
}

/* ================= COMMENTS ================= */

/**
 * Fetch and render the customer's comment history.
 */
export async function renderComments(userId) {
  const container = document.getElementById("customer-comments-list");
  if (!container) return;

  try {
    const res  = await fetch(`php/get_comments.php?user_id=${userId}`);
    const data = await res.json();

    if (data.status !== "success" || data.comments.length === 0) {
      container.innerHTML = '<p style="text-align:center;color:#888;padding:40px;">No comments yet. Submit one above!</p>';
      return;
    }

    container.innerHTML = "";
    data.comments.forEach((c) => {
      const isReplied = c.status === "replied";
      const card = document.createElement("div");
      card.className = "card";
      card.style.padding = "16px";
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span style="font-size:0.78rem;color:#888;">${c.created_at || ""}</span>
          <span style="padding:2px 10px;border-radius:20px;font-size:0.75rem;font-weight:700;
                background:${isReplied ? "rgba(76,217,100,0.15)" : "rgba(212,175,55,0.12)"};
                color:${isReplied ? "#4cd964" : "#d4af37"};">
            ${isReplied ? "✅ Replied" : "⏳ Awaiting reply"}
          </span>
        </div>
        <p style="color:var(--text-light);margin:0 0 10px;line-height:1.5;">${_escapeHtml(c.message)}</p>
        ${isReplied ? `
          <div style="background:rgba(76,217,100,0.07);border-left:3px solid #4cd964;padding:10px 14px;border-radius:0 8px 8px 0;margin-top:8px;">
            <div style="font-size:0.75rem;color:#4cd964;font-weight:600;margin-bottom:4px;">
              <i class="fas fa-reply"></i> Admin replied · ${c.replied_at || ""}
            </div>
            <p style="color:#ccc;margin:0;font-size:0.9rem;line-height:1.5;">${_escapeHtml(c.reply || "")}</p>
          </div>` : ""}
      `;
      container.appendChild(card);
    });
  } catch (err) {
    // Silently swallow polling errors
  }
}

/**
 * Start polling for new comment replies every 15 seconds.
 */
export function setupCommentsPolling(userId) {
  renderComments(userId);
  setInterval(() => renderComments(userId), 15000);
}

/**
 * Set up the comment submit button handler.
 */
export function setupCommentSubmitHandler(userId, username) {
  const submitBtn = document.getElementById("customer-comment-submit-btn");
  if (!submitBtn) return;

  submitBtn.addEventListener("click", async () => {
    const textarea = document.getElementById("customer-comment-input");
    const message  = textarea ? textarea.value : "";

    if (!message || message.trim() === "") {
      showToast("Comment cannot be empty.", "error");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending...';

    try {
      const res  = await fetch("php/submit_comment.php", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ user_id: userId, username, message: message.trim() }),
      });
      const data = await res.json();

      if (data.status === "success") {
        showToast("Comment submitted!", "success");
        if (textarea) textarea.value = "";
        renderComments(userId);
      } else {
        showToast(data.message || "Failed to submit comment.", "error");
      }
    } catch (err) {
      showToast("Could not reach server. Check XAMPP.", "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Send Comment';
    }
  });
}

/**
 * Render wallet transaction history in #customer-wallet-history.
 */
export async function renderWalletHistory(userId) {
  const container = document.getElementById("customer-wallet-history");
  if (!container) return;

  try {
    const res  = await fetch(`php/get_wallet_history.php?user_id=${userId}`);
    const data = await res.json();

    if (!data.transactions || data.transactions.length === 0) {
      container.innerHTML = '<p style="text-align:center;color:#888;padding:20px;">No transactions yet.</p>';
      return;
    }

    container.innerHTML = "";
    data.transactions.forEach(t => {
      const isTopup   = t.type === "topup";
      const color     = isTopup ? "#4cd964" : "#ff6b6b";
      const icon      = isTopup ? "fa-arrow-down" : "fa-arrow-up";
      const sign      = isTopup ? "+" : "-";
      const label     = isTopup ? "Top-Up" : "Payment";
      const row = document.createElement("div");
      row.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #222;";
      row.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;">
          <div style="width:32px;height:32px;border-radius:50%;background:${isTopup ? "rgba(76,217,100,0.15)" : "rgba(255,107,107,0.15)"};
                      display:flex;align-items:center;justify-content:center;">
            <i class="fas ${icon}" style="color:${color};font-size:0.8rem;"></i>
          </div>
          <div>
            <div style="color:#ccc;font-size:0.88rem;font-weight:600;">${label}${t.order_id ? ` — Order #${t.order_id}` : ""}</div>
            <div style="color:#666;font-size:0.75rem;">${t.created_at || ""}</div>
          </div>
        </div>
        <div style="text-align:right;">
          <div style="color:${color};font-weight:700;font-size:1rem;">${sign}${parseFloat(t.amount).toFixed(2)} Birr</div>
          <div style="color:#888;font-size:0.75rem;">Balance: ${parseFloat(t.balance_after).toFixed(2)}</div>
        </div>
      `;
      container.appendChild(row);
    });
  } catch (err) {
    container.innerHTML = '<p style="text-align:center;color:#888;padding:20px;">Could not load history.</p>';
  }
}

/** Simple HTML escape helper (local to customer.js) */
function _escapeHtml(str) {
  if (!str) return "";
  return str.replace(/[&<>"']/g, (m) => {
    if (m === "&")  return "&amp;";
    if (m === "<")  return "&lt;";
    if (m === ">")  return "&gt;";
    if (m === '"')  return "&quot;";
    if (m === "'")  return "&#39;";
    return m;
  });
}
