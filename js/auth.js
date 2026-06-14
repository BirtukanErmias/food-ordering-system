// auth.js - Authentication helpers (signup/login logic is in index.html main script)
// This file is kept for backward compatibility

export async function handleSignup(username, password) {
    try {
        const response = await fetch('api/register.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password, role: 'customer', phone: '' })
        });
        return await response.json();
    } catch (error) {
        console.error('Signup error:', error);
        return { status: 'error', message: 'Server connection failed' };
    }
}

export async function handleLogin(username, password) {
    try {
        const response = await fetch('api/login.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        return await response.json();
    } catch (error) {
        console.error('Login error:', error);
        return { success: false, message: 'Server connection failed' };
    }
}
