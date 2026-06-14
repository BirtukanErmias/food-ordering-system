// admin.js - Complete Validation (ENGLISH) - FIXED ORDER ID VALIDATION

import {
  menuItems,
  orders,
  deliveryRiders,
  users,
  saveData,
  getAllOrders,
  refreshOrders,
} from "./storage.js";
import { showToast } from "./toast.js";

let selectedMenuItemId = null;
let selectedOrderForUpdate = null;

/* ================= COMPLETE STRICT VALIDATION FUNCTIONS ================= */

// ✅ Phone number validation - ONLY Ethiopian numbers
function validatePhoneNumber(phone) {
  if (!phone || phone.trim() === "") {
    return { valid: false, message: "📱 Please enter phone number" };
  }

  let cleanPhone = phone.replace(/[\s\-\(\)]/g, "");

  if (!cleanPhone.match(/^(0|\+251|251)/)) {
    return {
      valid: false,
      message: "📱 Phone number must start with 0 or +251",
    };
  }

  if (cleanPhone.startsWith("+")) {
    cleanPhone = cleanPhone.substring(1);
  }

  if (cleanPhone.startsWith("251")) {
    if (!cleanPhone.match(/^251[97]\d{8}$/)) {
      return {
        valid: false,
        message:
          "📱 Invalid Ethiopian phone number (Example: 0912345678 or +251912345678)",
      };
    }
  } else if (cleanPhone.startsWith("0")) {
    if (!cleanPhone.match(/^0[97]\d{8}$/)) {
      return {
        valid: false,
        message: "📱 Invalid Ethiopian phone number (Example: 0912345678)",
      };
    }
  } else {
    return {
      valid: false,
      message: "📱 Phone number must start with 0 or +251",
    };
  }

  return { valid: true, cleaned: cleanPhone, message: "✅ Valid phone number" };
}

// ✅ Name validation - ONLY letters, spaces, NO numbers or special chars
function validateName(name, fieldName = "Name", isRequired = true) {
  if (!name || name.trim() === "") {
    if (isRequired) {
      return { valid: false, message: `✏️ Please enter ${fieldName}` };
    }
    return { valid: true, cleaned: "N/A", message: "⏭️ Optional field" };
  }

  const trimmed = name.trim();

  if (trimmed.length < 2) {
    return {
      valid: false,
      message: `✏️ ${fieldName} must be at least 2 characters`,
    };
  }

  if (trimmed.length > 50) {
    return {
      valid: false,
      message: `✏️ ${fieldName} cannot exceed 50 characters`,
    };
  }

  const nameRegex = /^[a-zA-Z\u1200-\u137F\s\.\-']+$/;
  if (!nameRegex.test(trimmed)) {
    return {
      valid: false,
      message: `✏️ ${fieldName} cannot contain numbers or special characters (@, #, $, %, &, *)`,
    };
  }

  if (/\s{2,}/.test(trimmed)) {
    return {
      valid: false,
      message: `✏️ ${fieldName} cannot have consecutive spaces`,
    };
  }

  return { valid: true, cleaned: trimmed, message: "✅ Valid name" };
}

// ✅ ID validation - NUMBERS ONLY for orderId (OPTIONAL - can be empty)
function validateId(id, idType = "ID", isRequired = false) {
  // If not required and empty/N/A, return valid with 'N/A'
  if (!id || id.trim() === "" || id === "N/A") {
    if (isRequired) {
      return { valid: false, message: `🔢 Please enter ${idType}` };
    }
    return { valid: true, cleaned: "N/A", message: "⏭️ Optional field" };
  }

  const trimmed = id.trim();

  // ❌ Letters are strictly forbidden - immediate error
  if (/[a-zA-Z\u1200-\u137F]/.test(trimmed)) {
    return {
      valid: false,
      message: `🔢 ${idType} must contain ONLY numbers! Letters are not allowed`,
    };
  }

  // Extract only numbers
  let cleanId = trimmed.replace(/[^0-9]/g, "");

  if (cleanId === "") {
    if (isRequired) {
      return {
        valid: false,
        message: `🔢 ${idType} must contain at least one number`,
      };
    }
    // Empty after cleaning? Return N/A for optional fields
    return { valid: true, cleaned: "N/A", message: "⏭️ Optional field" };
  }

  // FIXED: For optional fields, any number length is accepted (no min/max validation)
  // Only apply length validation if isRequired is true
  if (isRequired) {
    if (cleanId.length < 4 || cleanId.length > 6) {
      return { valid: false, message: `🔢 ${idType} must be 4 to 6 digits` };
    }
  }

  return { valid: true, cleaned: cleanId, message: "✅ Valid ID" };
}

// ✅ Address validation - with strict character control
function validateAddress(address, fieldName = "Address", isRequired = false) {
  if (!address || address.trim() === "" || address === "N/A") {
    if (isRequired) {
      return { valid: false, message: `📍 Please enter ${fieldName}` };
    }
    return { valid: true, cleaned: "N/A", message: "⏭️ Optional field" };
  }

  const trimmed = address.trim();

  if (trimmed.length < 5) {
    return {
      valid: false,
      message: `📍 ${fieldName} must be at least 5 characters`,
    };
  }

  if (trimmed.length > 200) {
    return {
      valid: false,
      message: `📍 ${fieldName} cannot exceed 200 characters`,
    };
  }

  const addressRegex = /^[a-zA-Z\u1200-\u137F0-9\s\.,#\-/]+$/;
  if (!addressRegex.test(trimmed)) {
    return {
      valid: false,
      message: `📍 ${fieldName} contains invalid characters (Allowed: letters, numbers, spaces, comma, period, hash, slash, hyphen)`,
    };
  }

  if (/[.,#/-]{2,}/.test(trimmed)) {
    return {
      valid: false,
      message: `📍 ${fieldName} cannot have consecutive special characters`,
    };
  }

  return { valid: true, cleaned: trimmed, message: "✅ Valid address" };
}

// ✅ Number validation - positive integers only
function validateNumber(
  value,
  fieldName = "Number",
  min = 0,
  max = 9999,
  isRequired = true,
) {
  if (value === undefined || value === null || value === "") {
    if (isRequired) {
      return { valid: false, message: `🔢 Please enter ${fieldName}` };
    }
    return { valid: true, cleaned: 0, message: "⏭️ Optional field" };
  }

  if (typeof value === "string" && /[a-zA-Z\u1200-\u137F]/.test(value)) {
    return {
      valid: false,
      message: `🔢 ${fieldName} must contain only numbers (letters not allowed)`,
    };
  }

  const num = parseInt(value);

  if (isNaN(num)) {
    return { valid: false, message: `🔢 ${fieldName} is not a valid number` };
  }

  if (num < min) {
    return { valid: false, message: `🔢 ${fieldName} must be at least ${min}` };
  }

  if (num > max) {
    return { valid: false, message: `🔢 ${fieldName} cannot exceed ${max}` };
  }

  return { valid: true, cleaned: num, message: "✅ Valid number" };
}

// ✅ Customer/Delivery Name - Special validation for delivery customer
function validateDeliveryCustomer(customerName) {
  if (!customerName || customerName.trim() === "" || customerName === "N/A") {
    return {
      valid: true,
      cleaned: "N/A",
      message: "⏭️ Optional - Default address will be used",
    };
  }

  const trimmed = customerName.trim();

  if (trimmed.length < 2) {
    return {
      valid: false,
      message: "👤 Customer name must be at least 2 characters",
    };
  }

  if (trimmed.length > 50) {
    return {
      valid: false,
      message: "👤 Customer name cannot exceed 50 characters",
    };
  }

  const nameRegex = /^[a-zA-Z\u1200-\u137F\s\.\-']+$/;
  if (!nameRegex.test(trimmed)) {
    return {
      valid: false,
      message: "👤 Customer name cannot contain numbers or special characters",
    };
  }

  return { valid: true, cleaned: trimmed, message: "✅ Valid customer name" };
}

// ✅ Delivery Address - Simple validation, accepts any text
function validateDeliveryAddress(address) {
  if (!address || address.trim() === "" || address === "N/A") {
    return {
      valid: false,
      message: "📍 Please enter delivery address",
    };
  }

  const trimmed = address.trim();

  if (trimmed.length < 3) {
    return {
      valid: false,
      message: "📍 Delivery address must be at least 3 characters",
    };
  }

  if (trimmed.length > 300) {
    return {
      valid: false,
      message: "📍 Delivery address is too long (max 300 characters)",
    };
  }

  return {
    valid: true,
    cleaned: trimmed,
    message: "✅ Valid delivery address",
  };
}

/* ================= ORDER MANAGEMENT ================= */

export function renderAdminOrders() {
  const tbody = document.getElementById("admin-orders-table");
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:20px;color:#888;"><i class="fas fa-spinner fa-spin"></i> Loading...</td></tr>`;

  // Always fetch fresh from DB — DB is the single source of truth
  fetch("php/get_orders.php?role=admin&_t=" + Date.now(), {
    cache: "no-store",
    headers: { "Cache-Control": "no-cache, no-store, must-revalidate", "Pragma": "no-cache" }
  })
    .then((r) => r.json())
    .then((data) => {
      if (data.status === "success" && data.orders.length > 0) {
        const displayOrders = data.orders.map((o) => ({
          id:            o.id,
          date:          o.order_date,
          username:      o.username,
          items:         o.items,
          cart:          null,
          total:         o.total_price,
          address:       o.address,
          paymentMethod: o.payment_method,
          paymentStatus: o.payment_status,   // ← always from DB
          status:        o.status,            // ← always from DB
        }));
        _renderOrdersTable(tbody, displayOrders);
        const totalOrdersEl = document.getElementById("total-orders");
        if (totalOrdersEl) totalOrdersEl.textContent = displayOrders.length;
      } else {
        _renderOrdersFromStorage(tbody);
      }
    })
    .catch(() => _renderOrdersFromStorage(tbody));
}

function _renderOrdersFromStorage(tbody) {
  refreshOrders();
  import("./storage.js").then(({ orders: allOrders }) => {
    if (!allOrders || allOrders.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:60px;color:#888;">
                <i class="fas fa-shopping-cart" style="font-size:48px;margin-bottom:15px;display:block;"></i>
                <strong>No Orders Found</strong></td></tr>`;
      const el = document.getElementById("total-orders");
      if (el) el.textContent = "0";
      return;
    }
    _renderOrdersTable(
      tbody,
      [...allOrders].reverse().map((o) => ({
        id: o.id,
        date: o.date || new Date(o.timestamp).toLocaleString(),
        username: o.username || o.userId,
        items: o.items || Object.values(o.cart || {}),
        cart: o.cart,
        total: o.total,
        address: o.address || o.deliveryAddress,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        status: o.status || o.orderStatus,
      })),
    );
    const el = document.getElementById("total-orders");
    if (el) el.textContent = allOrders.length;
  });
}

function _renderOrdersTable(tbody, orders) {
  tbody.innerHTML = "";
  orders.forEach((order) => {
    let itemCount = 0;
    let itemsList = "";
    const itemsArr =
      order.items && order.items.length > 0
        ? order.items
        : Object.values(order.cart || {});
    itemCount = itemsArr.reduce((s, i) => s + (i.quantity || 0), 0);
    itemsList = itemsArr
      .map((i) => `${i.quantity}x ${i.item_name || i.name}`)
      .slice(0, 3)
      .join(", ");
    if (itemsArr.length > 3) itemsList += ` +${itemsArr.length - 3} more`;

    const isPaid = (order.paymentStatus || "").toLowerCase() === "paid";
    const fullItemsList = itemsArr.map((i) => `${i.quantity}x ${i.item_name || i.name}`).join(", ");

    const row = document.createElement("tr");
    row.setAttribute("data-order-id", order.id);
    row.style.cursor = "pointer";
    row.style.borderBottom = "1px solid #333";
    if (selectedOrderForUpdate === order.id)
      row.style.backgroundColor = "rgba(212,175,55,0.15)";

    row.innerHTML = `
      <td style="font-weight:bold;color:#d4af37;">#${order.id}</td>
      <td style="font-size:12px;">${order.date || "N/A"}</td>
      <td><i class="fas fa-user" style="margin-right:5px;color:#d4af37;"></i><strong>${escapeHtml(order.username || "Unknown")}</strong></td>
      <td><span style="background:#d4af37;color:#000;padding:2px 8px;border-radius:20px;font-size:11px;font-weight:bold;">${itemCount} items</span><br>
          <small style="color:#888;font-size:10px;">${escapeHtml(itemsList.substring(0, 40))}${itemsList.length > 40 ? "..." : ""}</small></td>
      <td style="font-weight:bold;color:#d4af37;">${(order.total || 0).toFixed(2)} Birr</td>
      <td style="word-break:break-word;max-width:160px;"><small>${escapeHtml(order.address || "N/A")}</small></td>
      <td>${order.paymentMethod || "Cash"}</td>
      <td>
        <span class="status-badge ${getPaymentClass(order.paymentStatus)}">${order.paymentStatus || "Pending"}</span>
        ${isPaid ? `<br><button class="admin-view-receipt-btn"
          data-id="${order.id}"
          data-total="${(order.total || 0).toFixed(2)}"
          data-date="${escapeHtml(order.date || "")}"
          data-method="${escapeHtml(order.paymentMethod || "")}"
          data-items="${encodeURIComponent(fullItemsList)}"
          data-username="${encodeURIComponent(order.username || "")}"
          style="margin-top:5px;padding:3px 8px;background:rgba(212,175,55,0.15);border:1px solid #d4af37;color:#d4af37;border-radius:5px;cursor:pointer;font-size:0.75rem;white-space:nowrap;">
          📄 View Receipt
        </button>` : ""}
      </td>
      <td><span class="status-badge ${getStatusClass(order.status)}">${order.status || "Pending"}</span></td>
    `;
    row.addEventListener("click", (e) => {
      // Don't select order if clicking receipt button
      if (e.target.closest(".admin-view-receipt-btn")) return;
      e.stopPropagation();
      selectOrderForUpdate(order.id);
    });
    tbody.appendChild(row);
  });
}

function getPaymentClass(status) {
  const s = (status || "Pending").toLowerCase();
  if (s === "confirmed") return "status-success";
  if (s === "pending") return "status-warning";
  if (s === "failed") return "status-danger";
  return "status-info";
}

function getStatusClass(status) {
  const s = (status || "Pending").toLowerCase();
  if (s === "delivered") return "status-success";
  if (s === "on the way") return "status-info";
  if (s === "preparing") return "status-primary";
  if (s === "confirmed") return "status-secondary";
  if (s === "pending") return "status-warning";
  return "status-warning";
}

function selectOrderForUpdate(orderId) {
  selectedOrderForUpdate = orderId;

  // Highlight selected row
  document.querySelectorAll("#admin-orders-table tr").forEach(r => r.style.backgroundColor = "");
  const selRow = document.querySelector(`#admin-orders-table tr[data-order-id="${orderId}"]`);
  if (selRow) selRow.style.backgroundColor = "rgba(212,175,55,0.15)";

  // Try localStorage first, then fetch from DB
  import("./storage.js").then(({ orders: localOrders }) => {
    const localOrder = localOrders.find((o) => o.id === orderId);

    if (localOrder) {
      _applyOrderToSelects(orderId, localOrder.status || localOrder.orderStatus, localOrder.paymentStatus);
    } else {
      // Fetch from DB
      fetch(`php/get_orders.php?role=admin`)
        .then(r => r.json())
        .then(data => {
          const dbOrder = (data.orders || []).find(o => o.id === orderId);
          if (dbOrder) {
            _applyOrderToSelects(orderId, dbOrder.status, dbOrder.payment_status);
          } else {
            _applyOrderToSelects(orderId, "Pending", "Pending");
          }
        })
        .catch(() => _applyOrderToSelects(orderId, "Pending", "Pending"));
    }
  });
}

function _applyOrderToSelects(orderId, status, paymentStatus) {
  const statusSelect  = document.getElementById("order-status");
  const paymentSelect = document.getElementById("payment-status");
  if (statusSelect)  statusSelect.value  = status        || "Pending";
  if (paymentSelect) paymentSelect.value = paymentStatus || "Pending";
  showToast(`📋 Order #${orderId} selected — status: ${status || "Pending"}`, "info");
}

function updateOrderStatus() {
  if (!selectedOrderForUpdate) {
    showToast("⚠️ Please select an order first", "warning");
    return;
  }

  const newStatus = document.getElementById("order-status").value;
  const newPayment = document.getElementById("payment-status").value;

  // Update localStorage immediately
  import("./storage.js").then(({ updateOrder, orders: allOrders }) => {
    updateOrder(selectedOrderForUpdate, {
      status: newStatus,
      orderStatus: newStatus,
      paymentStatus: newPayment,
    });

    // Try DB update
    fetch("php/update_order.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        order_id: selectedOrderForUpdate,
        status: newStatus,
        payment_status: newPayment,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.status === "success") {
          showToast(
            `✅ Order #${selectedOrderForUpdate} updated to ${newStatus}`,
            "success",
          );
        } else {
          showToast(`✅ Order updated locally (DB: ${data.message})`, "warning");
        }
      })
      .catch(() => showToast(`✅ Order updated locally (offline mode)`, "warning"));

    renderAdminOrders();
    selectedOrderForUpdate = null;
  });
}

/* ================= MENU MANAGEMENT ================= */

export function renderAdminMenu() {
  const tbody = document.getElementById("admin-menu-table");
  if (!tbody) return;

  tbody.innerHTML = "";
  menuItems.forEach((item) => {
    const tr = document.createElement("tr");
    tr.dataset.id = item.id;
    tr.style.cursor = "pointer";
    tr.innerHTML = `
            <td>${item.id}</td>
            <td><strong>${escapeHtml(item.name)}</strong></td>
            <td>${item.price.toFixed(2)} Birr</td>
            <td><span style="background: #d4af37; color: #000; padding: 2px 10px; border-radius: 20px; font-size: 11px;">${escapeHtml(item.category)}</span></td>
            <td><img src="${item.image}" alt="img" style="width: 40px; height: 40px; object-fit: cover; border-radius: 8px;"></td>
            <td><span class="status-badge ${item.available ? "status-success" : "status-danger"}">${item.available ? "Active" : "Hidden"}</span></td>
        `;

    tr.addEventListener("click", () => selectMenuItem(item));
    tbody.appendChild(tr);
  });
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/[&<>]/g, function (m) {
    if (m === "&") return "&amp;";
    if (m === "<") return "&lt;";
    if (m === ">") return "&gt;";
    return m;
  });
}

function selectMenuItem(item) {
  selectedMenuItemId = item.id;

  document.getElementById("item-name").value = item.name;
  document.getElementById("item-price").value = item.price;
  document.getElementById("item-category").value = item.category;
  document.getElementById("item-description").value = item.description || "";
  document.getElementById("item-image").value = item.image;
  document.getElementById("item-available").checked = item.available;

  const catField = document.getElementById("item-category");
  if (catField) {
    catField.readOnly = true;
    catField.style.backgroundColor = "#2a2a2a";
    catField.style.cursor = "not-allowed";
  }

  showToast(`✏️ Editing: ${item.name}`, "info");

  document
    .querySelectorAll("#admin-menu-table tr")
    .forEach((row) => (row.style.backgroundColor = ""));
  const selectedRow = document.querySelector(
    `#admin-menu-table tr[data-id="${item.id}"]`,
  );
  if (selectedRow)
    selectedRow.style.backgroundColor = "rgba(212, 175, 55, 0.15)";
}

async function updateMenuItem() {
  if (!selectedMenuItemId) {
    showToast("⚠️ Please select a menu item first", "warning");
    return;
  }

  const item = menuItems.find((i) => i.id === selectedMenuItemId);
  if (!item) return;

  const name = document.getElementById("item-name").value.trim();
  const priceVal = document.getElementById("item-price").value;
  const description = document.getElementById("item-description").value.trim();
  const image = document.getElementById("item-image").value.trim();
  const available = document.getElementById("item-available").checked;

  const nameValidation = validateName(name, "Food Name", true);
  if (!nameValidation.valid) {
    showToast(`❌ ${nameValidation.message}`, "error");
    document.getElementById("item-name")?.focus();
    return;
  }

  const priceValidation = validateNumber(priceVal, "Price", 1, 10000, true);
  if (!priceValidation.valid) {
    showToast(`❌ ${priceValidation.message}`, "error");
    document.getElementById("item-price")?.focus();
    return;
  }

  const updatedItem = {
    id: selectedMenuItemId,
    name: nameValidation.cleaned,
    description: description || "",
    price: priceValidation.cleaned,
    category: item.category,
    image_url: image || item.image,
    available: available ? 1 : 0,
  };

  try {
    const res = await fetch("php/update_menu.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedItem),
    });
    const data = await res.json();
    if (data.status !== "success") {
      showToast(`❌ ${data.message}`, "error");
      return;
    }
  } catch (err) {
    // offline — continue with localStorage only
  }

  // Update local state
  item.name = nameValidation.cleaned;
  item.price = priceValidation.cleaned;
  item.description = description || "";
  item.image = image || item.image;
  item.available = available;

  saveData();
  renderAdminMenu();
  showToast(`✅ "${item.name}" updated successfully!`, "success");

  selectedMenuItemId = null;
  clearForm();
}

function clearForm() {
  document.getElementById("item-name").value = "";
  document.getElementById("item-price").value = "";
  document.getElementById("item-description").value = "";
  document.getElementById("item-image").value = "";
  document.getElementById("item-available").checked = true;

  const catField = document.getElementById("item-category");
  if (catField) {
    catField.readOnly = false;
    catField.style.backgroundColor = "";
    catField.style.cursor = "";
    catField.value = "";
    catField.placeholder = "Category (Auto)";
  }
}

async function deleteMenuItem() {
  if (!selectedMenuItemId) {
    showToast("⚠️ Please select a menu item first", "warning");
    return;
  }

  const item = menuItems.find((i) => i.id === selectedMenuItemId);
  if (!item) return;

  if (confirm(`Are you sure you want to delete "${item.name}"?`)) {
    try {
      await fetch("php/delete_menu.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedMenuItemId }),
      });
    } catch (err) {
      // offline — continue with localStorage
    }

    const index = menuItems.findIndex((i) => i.id === selectedMenuItemId);
    if (index !== -1) {
      menuItems.splice(index, 1);
      saveData();
      renderAdminMenu();
      clearForm();
      selectedMenuItemId = null;
      showToast(`🗑️ "${item.name}" deleted`, "info");
    }
  }
}

async function addMenuItem() {
  // Always reset selection — Add must never update an existing item
  selectedMenuItemId = null;
  clearForm_keepValues();

  const name = document.getElementById("item-name").value.trim();
  const priceVal = document.getElementById("item-price").value;
  const category = document.getElementById("item-category").value.trim();
  const description = document.getElementById("item-description").value.trim();
  const image = document.getElementById("item-image").value.trim();
  const available = document.getElementById("item-available").checked;

  // Validation
  if (!name) return showToast("❌ Please enter item name", "error");

  const priceValidation = validateNumber(priceVal, "Price", 1, 100000, true);
  if (!priceValidation.valid)
    return showToast(`❌ ${priceValidation.message}`, "error");

  if (!category) return showToast("❌ Please enter category", "error");

  const newItem = {
    // No id field → PHP will INSERT
    name,
    description,
    price: priceValidation.cleaned,
    category,
    image_url: image,
    available: available ? 1 : 0,
  };

  try {
    // Try PHP API first (XAMPP)
    const res = await fetch("php/update_menu.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newItem),
    });
    const data = await res.json();

    if (data.status === "success") {
      const localItem = {
        id: data.id,
        name,
        description,
        price: priceValidation.cleaned,
        category,
        image: image,
        available,
      };
      menuItems.push(localItem);
      saveData();
      renderAdminMenu();
      clearForm();
      showToast(`✅ "${name}" added to menu!`, "success");
    } else {
      // API returned error — still save locally
      const newId =
        menuItems.length > 0 ? Math.max(...menuItems.map((i) => i.id)) + 1 : 1;
      const localItem = {
        id: newId,
        name,
        description,
        price: priceValidation.cleaned,
        category,
        image,
        available,
      };
      menuItems.push(localItem);
      saveData();
      renderAdminMenu();
      clearForm();
      showToast(`✅ "${name}" added (local)`, "success");
    }
  } catch (err) {
    // Offline fallback — save to localStorage only
    const newId =
      menuItems.length > 0 ? Math.max(...menuItems.map((i) => i.id)) + 1 : 1;
    const localItem = {
      id: newId,
      name,
      description,
      price: priceValidation.cleaned,
      category,
      image,
      available,
    };
    menuItems.push(localItem);
    saveData();
    renderAdminMenu();
    clearForm();
    showToast(`✅ "${name}" added (offline mode)`, "success");
  }
}

// Helper: reset selection highlight without clearing form values
function clearForm_keepValues() {
  selectedMenuItemId = null;
  document
    .querySelectorAll("#admin-menu-table tr")
    .forEach((row) => (row.style.backgroundColor = ""));
  const catField = document.getElementById("item-category");
  if (catField) {
    catField.readOnly = false;
    catField.style.backgroundColor = "";
    catField.style.cursor = "";
  }
}

/* ================= RIDER MANAGEMENT ================= */

export function renderAdminRiders() {
  const tbody = document.getElementById("riders-table-body");
  if (!tbody) return;

  // Try DB first
  fetch("php/get_riders.php")
    .then(r => r.json())
    .then(data => {
      if (data.status === "success") {
        _buildRidersTable(tbody, data.riders, data.count, data.remaining);
      } else {
        _buildRidersTable(tbody, deliveryRiders, deliveryRiders.length, 5 - deliveryRiders.length);
      }
    })
    .catch(() => _buildRidersTable(tbody, deliveryRiders, deliveryRiders.length, 5 - deliveryRiders.length));
}

function _buildRidersTable(tbody, riders, count, remaining) {
  tbody.innerHTML = "";
  riders.forEach((r) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${r.id}</td>
      <td><strong>${escapeHtml(r.name)}</strong></td>
      <td>${r.phone}</td>
      <td>${escapeHtml(r.deliveredCustomer || r.delivered_customer || "-")}</td>
      <td>${r.orderId || r.order_id || "-"}</td>
      <td style="max-width:160px;word-break:break-word;"><small>${escapeHtml(r.customerAddress || r.customer_address || "-")}</small></td>
      <td>${r.assignedOrders || r.assigned_orders || 0}</td>
      <td><span class="status-badge ${r.status === "Active" ? "status-success" : "status-danger"}">${r.status}</span></td>
      <td><button class="delete-rider-btn" data-id="${r.id}" style="background:#dc3545;color:white;border:none;padding:5px 10px;border-radius:5px;cursor:pointer;">Delete</button></td>
    `;
    tbody.appendChild(tr);
  });

  const totalRidersEl = document.getElementById("total-riders");
  if (totalRidersEl) totalRidersEl.textContent = count;

  // Add Rider button — always active (it's an assignment, not creation)
  const addBtn = document.getElementById("add-rider-modal-btn");
  if (addBtn) {
    addBtn.disabled = false;
    addBtn.textContent = `Assign Rider to Order`;
    addBtn.style.cssText = "";
  }
}

// ✅ FIXED addRider - Order ID accepts NUMBERS ONLY, can be EMPTY
function addRider() {
  // ── Get values from new dropdown-based modal ──────────────
  const riderSelect = document.getElementById("rider-select");
  const orderSelect = document.getElementById("rider-order-id");

  const selectedRiderOpt = riderSelect?.options[riderSelect.selectedIndex];
  const selectedOrderOpt = orderSelect?.options[orderSelect.selectedIndex];

  const riderId   = riderSelect?.value;
  const riderName = selectedRiderOpt?.dataset.name  || "";
  const riderPhone= selectedRiderOpt?.dataset.phone || "";
  const orderId   = orderSelect?.value || "N/A";
  const customer  = document.getElementById("delivered-customer-name")?.value.trim() || "N/A";
  const address   = document.getElementById("rider-customer-address")?.value.trim()  || "";
  const status    = document.getElementById("rider-status")?.value || "Active";

  // Validate rider selection
  if (!riderId || !riderName) {
    showToast("❌ Please select a rider from the list", "error");
    riderSelect?.focus();
    return;
  }

  // Validate order selection
  if (!orderId || orderId === "N/A" || orderId === "") {
    showToast("❌ Please select an order to assign", "error");
    orderSelect?.focus();
    return;
  }

  // Validate address
  if (!address || address.length < 3) {
    showToast("❌ Please enter or confirm the delivery address", "error");
    document.getElementById("rider-customer-address")?.focus();
    return;
  }

  // ── Update rider in DB (update_rider.php) ─────────────────
  fetch("php/update_rider.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id:                 parseInt(riderId),
      order_id:           orderId,
      customer_address:   address,
      delivered_customer: customer,
      status:             status,
    }),
  })
    .then(r => r.json())
    .then(d => {
      if (d.status === "success") {
        showToast(`✅ Rider "${riderName}" assigned to Order #${orderId}!`, "success");
      } else {
        showToast(`⚠️ DB update: ${d.message}`, "warning");
      }
    })
    .catch(() => showToast("⚠️ Rider assigned locally (DB offline)", "warning"));

  // ── Update localStorage ───────────────────────────────────
  const localRider = deliveryRiders.find(r =>
    r.name.toLowerCase() === riderName.toLowerCase() ||
    r.phone === riderPhone
  );
  if (localRider) {
    localRider.orderId           = orderId;
    localRider.customerAddress   = address;
    localRider.deliveredCustomer = customer;
    localRider.status            = status;
    saveData();
  }

  renderAdminRiders();

  // ── Notify rider dashboard ────────────────────────────────
  localStorage.setItem("rider_assigned", JSON.stringify({
    riderName, orderId, address, customer, timestamp: Date.now(),
  }));

  // Close modal + clear
  const modal = document.getElementById("add-rider-modal");
  if (modal) modal.classList.remove("show");
  if (riderSelect) riderSelect.value = "";
  if (orderSelect) orderSelect.value = "";
  const custEl = document.getElementById("delivered-customer-name");
  const addrEl = document.getElementById("rider-customer-address");
  if (custEl) custEl.value = "";
  if (addrEl) addrEl.value = "";
  if (document.getElementById("rider-phone")) document.getElementById("rider-phone").value = "";
}

// Real-time phone number validation (kept for backward compat, phone is now readonly)
function setupPhoneNumberFormatting() {}
function setupNameValidation() {}
function setupDeliveryCustomerValidation() {}
function setupDeliveryAddressValidation() {}
function setupIdValidation() {}
function setupNumberValidation() {}

function deleteRider(riderId) {
  if (
    confirm(
      "⚠️ Are you sure you want to delete this rider? This action cannot be undone.",
    )
  ) {
    const index = deliveryRiders.findIndex((r) => r.id === riderId);
    if (index !== -1) {
      const riderName = deliveryRiders[index].name;
      deliveryRiders.splice(index, 1);
      saveData();
      renderAdminRiders();
      showToast(`🗑️ Rider "${riderName}" has been deleted`, "info");
    }
  }
}

function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.add("show");

  if (modalId === "add-rider-modal") {
    _populateRiderModal();
  }

  document.querySelectorAll(".input-error").forEach(el => el.classList.remove("input-error"));
}

/**
 * Populate the Assign Rider modal:
 * 1. Load DB riders into dropdown (only registered 5)
 * 2. Load pending orders into order dropdown
 * 3. Auto-fill address when order is selected
 */
function _populateRiderModal() {
  const riderSelect   = document.getElementById("rider-select");
  const orderSelect   = document.getElementById("rider-order-id");
  const phoneInput    = document.getElementById("rider-phone");
  const nameInput     = document.getElementById("rider-name");
  const customerInput = document.getElementById("delivered-customer-name");
  const addressInput  = document.getElementById("rider-customer-address");

  if (!riderSelect || !orderSelect) return;

  // ── Load DB riders ────────────────────────────────────────
  riderSelect.innerHTML = '<option value="">Loading riders...</option>';
  fetch("php/get_riders.php")
    .then(r => r.json())
    .then(data => {
      const riders = data.riders || [];
      if (riders.length === 0) {
        riderSelect.innerHTML = '<option value="">No riders found in database</option>';
        return;
      }
      riderSelect.innerHTML = '<option value="">-- Select a Rider --</option>';
      riders.forEach(r => {
        const opt = document.createElement("option");
        opt.value = r.id;
        opt.dataset.name  = r.name;
        opt.dataset.phone = r.phone;
        opt.textContent   = `${r.name} (${r.phone}) — ${r.status}`;
        if (r.status !== "Active") opt.style.color = "#888";
        riderSelect.appendChild(opt);
      });

      // Auto-fill phone and name when rider selected
      riderSelect.onchange = function() {
        const selected = this.options[this.selectedIndex];
        if (phoneInput) phoneInput.value = selected.dataset.phone || "";
        if (nameInput)  nameInput.value  = selected.dataset.name  || "";
      };
    })
    .catch(() => {
      riderSelect.innerHTML = '<option value="">Error loading riders — check DB</option>';
    });

  // ── Load pending orders ───────────────────────────────────
  orderSelect.innerHTML = '<option value="">Loading orders...</option>';

  const loadOrders = (orderList) => {
    const pending = orderList.filter(o =>
      o.status !== "Delivered" && o.status !== "Cancelled"
    );
    orderSelect.innerHTML = '<option value="">-- Select Order --</option>';
    pending.forEach(o => {
      const opt = document.createElement("option");
      opt.value = o.id || o.order_id;
      opt.dataset.username = o.username || "";
      opt.dataset.address  = o.address  || "";
      opt.textContent = `Order #${o.id || o.order_id} — ${o.username || "?"} — ${(o.total_price || o.total || 0).toFixed ? (o.total_price || o.total || 0).toFixed(2) : "?"} Birr`;
      orderSelect.appendChild(opt);
    });

    // Auto-fill customer + address when order selected
    orderSelect.onchange = function() {
      const sel = this.options[this.selectedIndex];
      if (customerInput) customerInput.value = sel.dataset.username || "";
      if (addressInput)  addressInput.value  = sel.dataset.address  || "";
      if (sel.dataset.address) {
        showToast(`✅ Address auto-filled from Order #${this.value}`, "info");
      }
    };
  };

  fetch("php/get_orders.php?role=admin")
    .then(r => r.json())
    .then(data => {
      if (data.status === "success") loadOrders(data.orders);
      else {
        import("./storage.js").then(({ orders: lo, refreshOrders }) => {
          refreshOrders(); loadOrders(lo);
        });
      }
    })
    .catch(() => {
      import("./storage.js").then(({ orders: lo, refreshOrders }) => {
        refreshOrders(); loadOrders(lo);
      });
    });
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove("show");
}

/* ================= INITIALIZATION ================= */

export function setupAdminListeners() {
  console.log("🔧 Setting up admin listeners...");

  document
    .getElementById("update-item-btn")
    ?.addEventListener("click", updateMenuItem);
  document
    .getElementById("delete-item-btn")
    ?.addEventListener("click", deleteMenuItem);
  document
    .getElementById("add-item-btn")
    ?.addEventListener("click", addMenuItem);
  document
    .getElementById("update-order-btn")
    ?.addEventListener("click", updateOrderStatus);
  document
    .getElementById("add-rider-modal-btn")
    ?.addEventListener("click", () => openModal("add-rider-modal"));
  document
    .getElementById("save-rider-btn")
    ?.addEventListener("click", addRider);

  setupPhoneNumberFormatting();
  setupNameValidation();
  setupDeliveryCustomerValidation();
  setupDeliveryAddressValidation();
  setupIdValidation();
  setupNumberValidation();

  document.querySelectorAll(".close-modal").forEach((btn) => {
    btn.addEventListener("click", () => {
      const modal = btn.closest(".modal-overlay");
      if (modal) modal.classList.remove("show");
    });
  });

  const riderTable = document.getElementById("riders-table-body");
  if (riderTable) {
    riderTable.addEventListener("click", (e) => {
      const btn = e.target.closest(".delete-rider-btn");
      if (btn) {
        deleteRider(parseInt(btn.dataset.id));
      }
    });
  }

  // ── Admin "View Receipt" button handler ──────────────────────
  const ordersTable = document.getElementById("admin-orders-table");
  if (ordersTable) {
    ordersTable.addEventListener("click", async (e) => {
      const btn = e.target.closest(".admin-view-receipt-btn");
      if (!btn) return;
      e.stopPropagation();

      const { showReceiptModal } = await import("./customer.js");
      const orderId = btn.dataset.id;

      // Always fetch fresh from DB for accurate data
      try {
        const r = await fetch("php/get_orders.php?order_id=" + orderId + "&_t=" + Date.now());
        const d = await r.json();
        const dbO = d.orders?.[0];
        showReceiptModal({
          id:       orderId,
          total:    dbO ? parseFloat(dbO.total_price).toFixed(2) : btn.dataset.total,
          date:     dbO?.order_date     || btn.dataset.date     || "",
          method:   dbO?.payment_method || btn.dataset.method   || "Chapa",
          items:    decodeURIComponent(btn.dataset.items),
          address:  dbO?.address        || "",
          username: dbO?.username       || decodeURIComponent(btn.dataset.username) || "",
          role:     "admin",
        });
      } catch(e) {
        showReceiptModal({
          id:       orderId,
          total:    btn.dataset.total,
          date:     btn.dataset.date    || "",
          method:   btn.dataset.method  || "Chapa",
          items:    decodeURIComponent(btn.dataset.items),
          username: decodeURIComponent(btn.dataset.username) || "",
          role:     "admin",
        });
      }
    });
  }

  window.addEventListener("orders-updated", () => {
    const adminDash = document.getElementById("admin-dashboard");
    if (adminDash && adminDash.style.display !== "none") {
      renderAdminOrders();
    }
  });

  // Auto-refresh admin orders every 8s to catch new payments immediately
  setInterval(() => {
    const adminDash = document.getElementById("admin-dashboard");
    const ordersTab = document.getElementById("admin-orders-tab");
    if (adminDash && adminDash.style.display !== "none" &&
        ordersTab && ordersTab.classList.contains("active")) {
      renderAdminOrders();
    }
  }, 8000);

  renderAdminOrders();
  renderAdminMenu();
  renderAdminRiders();

  // Set up wallet top-up handler
  setupTopupHandler();
}

/* ================= ADMIN COMMENTS ================= */

/**
 * Fetch and render all customer comments in the admin Comments tab.
 */
export async function renderAdminComments() {
  const container = document.getElementById("admin-comments-list");
  if (!container) return;

  container.innerHTML = '<p style="text-align:center;color:#888;padding:40px;"><i class="fas fa-spinner fa-spin"></i> Loading comments...</p>';

  try {
    const res  = await fetch("php/get_comments.php?role=admin&_t=" + Date.now());
    const data = await res.json();

    if (data.status !== "success" || data.comments.length === 0) {
      container.innerHTML = '<p style="text-align:center;color:#888;padding:40px;">No comments yet.</p>';
      return;
    }

    container.innerHTML = "";
    data.comments.forEach((c) => {
      const isReplied = c.status === "replied";
      const card = document.createElement("div");
      card.className = "card";
      card.style.padding = "16px";
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
          <div>
            <strong style="color:#d4af37;">${escapeHtml(c.username || "Customer")}</strong>
            <span style="color:#888;font-size:0.78rem;margin-left:8px;">${c.created_at || ""}</span>
          </div>
          <span style="padding:2px 10px;border-radius:20px;font-size:0.75rem;font-weight:700;
                background:${isReplied ? "rgba(76,217,100,0.15)" : "rgba(212,175,55,0.12)"};
                color:${isReplied ? "#4cd964" : "#d4af37"};">
            ${isReplied ? "✅ Replied" : "⏳ Pending"}
          </span>
        </div>
        <p style="color:var(--text-light);margin:0 0 12px;line-height:1.5;">${escapeHtml(c.message)}</p>
        ${isReplied ? `
          <div style="background:rgba(76,217,100,0.07);border-left:3px solid #4cd964;padding:10px 14px;border-radius:0 8px 8px 0;margin-bottom:12px;">
            <div style="font-size:0.75rem;color:#4cd964;font-weight:600;margin-bottom:4px;">
              <i class="fas fa-reply"></i> Your reply · ${c.replied_at || ""}
            </div>
            <p style="color:#ccc;margin:0;font-size:0.9rem;">${escapeHtml(c.reply || "")}</p>
          </div>` : ""}
        <div style="display:flex;gap:8px;align-items:center;">
          <input type="text" class="form-input admin-reply-input" data-comment-id="${c.id}"
            placeholder="Type your reply..." style="flex:1;"
            value="${isReplied ? escapeHtml(c.reply || "") : ""}" />
          <button class="btn btn-primary admin-reply-btn" data-comment-id="${c.id}"
            style="white-space:nowrap;padding:8px 16px;">
            <i class="fas fa-reply"></i> ${isReplied ? "Update Reply" : "Send Reply"}
          </button>
        </div>
      `;
      container.appendChild(card);
    });

    // Attach reply button handlers
    container.querySelectorAll(".admin-reply-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const commentId = parseInt(btn.dataset.commentId);
        const input     = container.querySelector(`.admin-reply-input[data-comment-id="${commentId}"]`);
        const reply     = input ? input.value : "";

        if (!reply || reply.trim() === "") {
          showToast("Reply cannot be empty.", "error");
          return;
        }

        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

        try {
          const res  = await fetch("php/reply_comment.php", {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ comment_id: commentId, reply: reply.trim() }),
          });
          const data = await res.json();

          if (data.status === "success") {
            showToast("Reply sent!", "success");
            renderAdminComments();
          } else {
            showToast(data.message || "Failed to send reply.", "error");
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-reply"></i> Send Reply';
          }
        } catch (err) {
          showToast("Could not reach server.", "error");
          btn.disabled = false;
          btn.innerHTML = '<i class="fas fa-reply"></i> Send Reply';
        }
      });
    });

  } catch (err) {
    container.innerHTML = '<p style="text-align:center;color:#888;padding:40px;">Could not load comments.</p>';
  }
}

/* ================= ADMIN WALLET ================= */

/**
 * Fetch and render customer balances + populate the top-up form.
 * Also shows the hotel (admin) total balance at the top.
 */
export async function renderAdminWallet() {
  const tbody      = document.getElementById("admin-wallet-table");
  const userSelect = document.getElementById("topup-user-select");
  const hotelBalEl = document.getElementById("hotel-balance-display");

  if (tbody)      tbody.innerHTML      = '<tr><td colspan="3" style="text-align:center;padding:20px;color:#888;"><i class="fas fa-spinner fa-spin"></i> Loading...</td></tr>';
  if (userSelect) userSelect.innerHTML = '<option value="">-- Select Customer --</option>';

  try {
    // Fetch admin (hotel) balance
    const adminBalRes  = await fetch("php/get_balance.php?username=admin");
    const adminBalData = await adminBalRes.json();
    if (hotelBalEl && adminBalData.status === "success") {
      hotelBalEl.textContent = parseFloat(adminBalData.balance).toFixed(2) + " Birr";
    }

    // Fetch all users with balances via dedicated endpoint
    const usersRes  = await fetch("php/get_users_balance.php");
    const usersData = await usersRes.json();

    if (!usersData.users || usersData.users.length === 0) {
      if (tbody) tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;padding:20px;color:#888;">No customers found.</td></tr>';
      return;
    }

    const balances = usersData.users;

    // Render table
    if (tbody) {
      tbody.innerHTML = "";
      balances.forEach((u) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${u.user_id}</td>
          <td><strong>${escapeHtml(u.username)}</strong></td>
          <td style="color:#d4af37;font-weight:700;">${parseFloat(u.balance).toFixed(2)} Birr</td>
        `;
        tbody.appendChild(tr);
      });
    }

    // Populate top-up select
    if (userSelect) {
      balances.forEach((u) => {
        const opt = document.createElement("option");
        opt.value       = u.user_id;
        opt.textContent = `${u.username} (${parseFloat(u.balance).toFixed(2)} Birr)`;
        userSelect.appendChild(opt);
      });
    }

  } catch (err) {
    if (tbody) tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;padding:20px;color:#888;">Could not load wallet data.</td></tr>';
  }
}

/**
 * Set up the admin wallet top-up submit handler.
 * Called once from setupAdminListeners.
 */
function setupTopupHandler() {
  const submitBtn = document.getElementById("topup-submit-btn");
  if (!submitBtn) return;

  submitBtn.addEventListener("click", async () => {
    const userSelect = document.getElementById("topup-user-select");
    const amountInput = document.getElementById("topup-amount-input");

    const userId = userSelect ? parseInt(userSelect.value) : 0;
    const amount = amountInput ? parseFloat(amountInput.value) : 0;

    if (!userId || isNaN(userId) || userId <= 0) {
      showToast("Please select a customer.", "error");
      return;
    }

    if (!amount || isNaN(amount) || amount <= 0) {
      showToast("Top-up amount must be greater than zero.", "error");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';

    try {
      const res  = await fetch("php/wallet_topup.php", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ user_id: userId, amount }),
      });
      const data = await res.json();

      if (data.status === "success") {
        showToast(`✅ Top-up successful! New balance: ${parseFloat(data.new_balance).toFixed(2)} Birr`, "success");
        if (amountInput) amountInput.value = "";
        renderAdminWallet();
      } else {
        showToast(data.message || "Top-up failed.", "error");
      }
    } catch (err) {
      showToast("Could not reach server.", "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fas fa-plus-circle"></i> Top Up';
    }
  });
}

// Attach top-up handler when admin listeners are set up
// setupTopupHandler() is called from setupAdminListeners() which runs after login
