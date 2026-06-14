// storage.js - Centralized localStorage utilities and shared state

// Default data
const defaultUsers = [
    { username: "admin", password: "admin123", userType: "admin" },
    { username: "customer", password: "customer123", userType: "customer" },
    { username: "rider", password: "rider1234", userType: "delivery" }
];

const defaultMenuItems = [
    { id: 1, name: "Margherita Pizza", description: "Classic tomato and mozzarella", price: 350, category: "Pizza", available: true, image: "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=500&q=60" },
    { id: 2, name: "Pepperoni Pizza", description: "Spicy pepperoni with cheese", price: 400, category: "Pizza", available: true, image: "https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=500&q=60" },
    { id: 3, name: "Chicken Burger", description: "Grilled chicken with lettuce and mayo", price: 250, category: "Burger", available: true, image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=500&q=60" },
    { id: 4, name: "Veggie Burger", description: "Plant-based patty with fresh veggies", price: 200, category: "Burger", available: true, image: "https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=500&q=60" },
    { id: 5, name: "Caesar Salad", description: "Fresh greens with Caesar dressing", price: 180, category: "Salad", available: true, image: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=500&q=60" },
    { id: 6, name: "Injera with Wot", description: "Traditional Ethiopian dish", price: 300, category: "Habesha Foods", available: true, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5b/Ethiopian_cuisine-_Injera_and_various_stews.jpg/640px-Ethiopian_cuisine-_Injera_and_various_stews.jpg" },
    { id: 7, name: "Coffee", description: "Fresh Ethiopian coffee", price: 50, category: "Beverages", available: true, image: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=500&q=60" },
    { id: 8, name: "Shiro", description: "Chickpea stew with injera", price: 280, category: "Habesha Foods", available: true, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4a/Shiro_wat.jpg/640px-Shiro_wat.jpg" },
    { id: 9, name: "Milk", description: "Fresh cold milk", price: 40, category: "Beverages", available: true, image: "https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=500&q=60" }
];

// Shared state variables
export let users = [];
export let menuItems = [];
export let orders = [];
export let cart = {};
export let deliveryRiders = [];
export let currentUser = null;

// Helper functions for localStorage
export const getItem = (key) => JSON.parse(localStorage.getItem(key) || "null");
export const setItem = (key, value) => localStorage.setItem(key, JSON.stringify(value));

export const initData = () => {
    users = getItem("users") || defaultUsers;
    menuItems = getItem("menuItems") || defaultMenuItems;
    orders = getItem("orders") || [];
    cart = getItem("cart") || {};
    deliveryRiders = getItem("deliveryRiders") || [];

    // Ensure critical users exist
    if (!users.find(u => u.username === "admin")) users.push({ username: "admin", password: "admin123", userType: "admin" });
    if (!users.find(u => u.username === "customer")) users.push({ username: "customer", password: "customer123", userType: "customer" });
    if (!users.find(u => u.username === "rider")) users.push({ username: "rider", password: "rider1234", userType: "delivery" });

    // Ensure default rider profile exists in deliveryRiders
    if (!deliveryRiders.find(r => r.name === "rider")) {
        deliveryRiders.push({
            id: deliveryRiders.length > 0 ? Math.max(...deliveryRiders.map(r => r.id)) + 1 : 1,
            name: "rider",
            phone: "0900000000",
            deliveredCustomer: "N/A",
            orderId: "N/A",
            customerAddress: "Addis Ababa",
            assignedOrders: 0,
            status: "Active"
        });
    }

    // Seed 4 more sample riders if fewer than 5 exist
    const sampleRiders = [
        { name: "Wondmagegn Yibeltal", phone: "0911111111", customerAddress: "Bole, Addis Ababa" },
        { name: "Brtukan Alemu",       phone: "0922222222", customerAddress: "Piassa, Addis Ababa" },
        { name: "Abebe Kebede",        phone: "0933333333", customerAddress: "Megenagna, Addis Ababa" },
        { name: "Tigist Haile",        phone: "0944444444", customerAddress: "CMC, Addis Ababa" },
    ];
    sampleRiders.forEach(s => {
        if (!deliveryRiders.find(r => r.phone === s.phone)) {
            deliveryRiders.push({
                id: deliveryRiders.length > 0 ? Math.max(...deliveryRiders.map(r => r.id)) + 1 : 2,
                name: s.name, phone: s.phone,
                deliveredCustomer: "N/A", orderId: "N/A",
                customerAddress: s.customerAddress,
                assignedOrders: 0, status: "Active",
                createdAt: new Date().toLocaleString(),
            });
        }
    });

    // Log initial orders count
    console.log('📦 Storage initialized. Orders count:', orders.length);
};

export const saveData = () => {
    setItem("users", users);
    setItem("menuItems", menuItems);
    setItem("orders", orders);
    setItem("cart", cart);
    setItem("deliveryRiders", deliveryRiders);
    
    console.log('💾 Data saved. Orders in storage:', orders.length);
};

// State Setters
export function setCurrentUser(user) {
    currentUser = user;
    window.currentUser = user;
    // Persist session so Chapa redirect doesn't lose the user
    if (user) {
        localStorage.setItem('session_user', JSON.stringify(user));
    } else {
        localStorage.removeItem('session_user');
    }
}

/* ================= ORDER MANAGEMENT FUNCTIONS ================= */

// ✅ Main function to add an order (Customer uses this)
export function addOrder(orderData) {
    console.log('🆕 addOrder called with:', orderData);
    
    // Use provided id (from DB) or generate one
    const newId = orderData.id
        ? orderData.id
        : (orders.length > 0 ? Math.max(...orders.map(o => o.id || 0)) + 1 : 1001);
    
    // Create complete order object
    const newOrder = {
        id: newId,
        username: orderData.username || currentUser?.username || 'unknown',
        userId: orderData.userId || currentUser?.username || 'unknown',
        cart: orderData.cart || {},
        items: orderData.items || [],
        total: orderData.total || 0,
        address: orderData.address || orderData.deliveryAddress || '',
        deliveryAddress: orderData.address || orderData.deliveryAddress || '',
        paymentMethod: orderData.paymentMethod || 'Cash',
        status: 'Pending',
        orderStatus: 'Pending',
        paymentStatus: 'Pending',
        date: new Date().toLocaleString(),
        timestamp: Date.now()
    };
    
    // Add to orders array (at beginning for newest first)
    orders.unshift(newOrder);
    
    // Save to localStorage
    saveData();
    
    console.log('✅ ORDER ADDED SUCCESSFULLY!');
    console.log('   Order ID:', newOrder.id);
    console.log('   Customer:', newOrder.username);
    console.log('   Total:', newOrder.total, 'Birr');
    console.log('   Total orders now:', orders.length);
    
    // Dispatch event for admin to refresh
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('orders-updated', { 
            detail: { orderId: newOrder.id, totalOrders: orders.length }
        }));
    }
    
    // Also trigger a storage event for cross-tab sync
    localStorage.setItem('orders_updated', Date.now().toString());
    
    return newOrder;
}

// ✅ Function to update existing order (Admin uses this)
export function updateOrder(orderId, updates) {
    console.log('🔄 Updating order:', orderId, updates);
    
    const index = orders.findIndex(o => o.id === orderId);
    if (index === -1) {
        console.error('❌ Order not found:', orderId);
        return false;
    }
    
    // Only allow updating specific fields
    const allowedUpdates = ['status', 'orderStatus', 'paymentStatus'];
    let hasUpdates = false;
    
    allowedUpdates.forEach(field => {
        if (updates[field] !== undefined) {
            orders[index][field] = updates[field];
            hasUpdates = true;
        }
    });
    
    if (hasUpdates) {
        saveData();
        console.log('✅ Order updated successfully:', orders[index]);
        
        // Dispatch event for UI refresh
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('orders-updated', { 
                detail: { orderId: orderId, action: 'update' }
            }));
        }
        
        return true;
    }
    
    console.log('⚠️ No valid updates provided');
    return false;
}

// ✅ Function to get all orders (Admin uses this)
export function getAllOrders() {
    return [...orders]; // Return a copy
}

// ✅ Function to get orders by user
export function getUserOrders(username) {
    return orders.filter(order => order.username === username);
}

// ✅ Function to get pending orders
export function getPendingOrders() {
    return orders.filter(order => order.status === 'Pending' || order.orderStatus === 'Pending');
}

// ✅ Debug function to log all orders
export function logAllOrders() {
    console.log('=== ALL ORDERS IN STORAGE ===');
    console.log(`Total orders: ${orders.length}`);
    
    if (orders.length === 0) {
        console.log('No orders found.');
        return;
    }
    
    orders.forEach((order, index) => {
        console.log(`${index + 1}. Order #${order.id}:`);
        console.log(`   Customer: ${order.username}`);
        console.log(`   Total: ${order.total} Birr`);
        console.log(`   Status: ${order.status || order.orderStatus}`);
        console.log(`   Date: ${order.date}`);
        console.log(`   Items: ${order.cart ? Object.keys(order.cart).length : order.items?.length || 0}`);
        console.log('---');
    });
}

// ✅ Force refresh orders from localStorage (for sync)
export function refreshOrders() {
    const storedOrders = getItem("orders");
    if (storedOrders) {
        orders.length = 0;
        storedOrders.forEach(o => orders.push(o));
        console.log('🔄 Orders refreshed from localStorage:', orders.length);
    }
    return orders;
}

/* ================= MENU UPDATE FUNCTION (Preserves Category) ================= */

// ✅ Safe update for menu items - NEVER changes category
export function updateMenuItem(itemId, updates) {
    const item = menuItems.find(i => i.id === itemId);
    if (!item) {
        console.error('Menu item not found:', itemId);
        return false;
    }
    
    const originalCategory = item.category;
    
    // Only allow updating these fields
    if (updates.name !== undefined) item.name = updates.name;
    if (updates.price !== undefined) item.price = updates.price;
    if (updates.description !== undefined) item.description = updates.description;
    if (updates.image !== undefined) item.image = updates.image;
    if (updates.available !== undefined) item.available = updates.available;
    
    // ENSURE category never changes
    if (item.category !== originalCategory) {
        console.warn('⚠️ Attempt to change category detected! Reverting...');
        item.category = originalCategory;
    }
    
    saveData();
    console.log('✅ Menu item updated. Category preserved:', item.category);
    return true;
}

// Global Tab Switcher Helper — defined in index.html main module
// (kept here as fallback only)
if (typeof window !== 'undefined' && !window.switchTab) {
    window.switchTab = (role, tabName) => {
        document.querySelectorAll(`#${role}-dashboard .tab-content`).forEach(t => {
            t.style.display = 'none';
            t.classList.remove('active');
        });
        
        document.querySelectorAll(`#${role}-dashboard .nav-item`).forEach(n => {
            n.classList.remove('active');
        });

        const tab = document.getElementById(`${role}-${tabName}-tab`);
        if (tab) {
            tab.style.display = 'block';
            setTimeout(() => tab.classList.add('active'), 10);
        }
    };
}

// Auto-refresh orders every 3 seconds (for admin) — reads from DB directly
if (typeof window !== 'undefined') {
    setInterval(() => {
        const adminDashboard = document.getElementById('admin-dashboard');
        if (adminDashboard && adminDashboard.style.display !== 'none') {
            // Dispatch event so admin.js re-fetches from DB
            window.dispatchEvent(new CustomEvent('orders-updated', { detail: { autoRefresh: true } }));
        }
    }, 5000);

    // Listen for storage events from other tabs (rider marks delivered)
    window.addEventListener('storage', (e) => {
        if (e.key === 'orders' || e.key === 'orders_updated' || e.key === 'payment_completed') {
            const freshOrders = getItem("orders");
            if (freshOrders) {
                orders.length = 0;
                freshOrders.forEach(o => orders.push(o));
            }
            window.dispatchEvent(new CustomEvent('orders-updated', { detail: { crossTab: true } }));
        }
    });
}