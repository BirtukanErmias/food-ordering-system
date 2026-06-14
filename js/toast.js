// toast.js — 3-second display using only setTimeout

export function showToast(message, type = 'info') {
    const SHOW_MS = 3000;

    const palette = {
        success: { bg:'#0d2b1a', border:'#4cd964', icon:'✅' },
        error:   { bg:'#2b0d0d', border:'#ff3b30', icon:'❌' },
        warning: { bg:'#2b220d', border:'#ffcc00', icon:'⚠️' },
        info:    { bg:'#1a1a2e', border:'#d4af37', icon:'ℹ️' },
    };
    const p = palette[type] || palette.info;

    let box = document.getElementById('toast-container');
    if (!box) {
        box = document.createElement('div');
        box.id = 'toast-container';
        box.style.cssText = [
            'position:fixed', 'top:20px', 'right:20px', 'z-index:2147483647',
            'display:flex', 'flex-direction:column', 'gap:8px',
            'max-width:400px', 'width:calc(100vw - 40px)', 'pointer-events:none'
        ].join(';');
        document.body.appendChild(box);
    }

    // Outer wrapper (handles slide animation)
    const wrap = document.createElement('div');
    wrap.style.cssText = [
        'pointer-events:all',
        'transform:translateX(120%)',
        'opacity:0',
    ].join(';');

    // Inner card
    const card = document.createElement('div');
    card.style.cssText = [
        'display:flex', 'align-items:flex-start', 'gap:10px',
        'padding:13px 15px', 'border-radius:10px',
        `background:${p.bg}`, 'color:#f0f0f0',
        "font-family:'Outfit',sans-serif", 'font-size:0.9rem', 'font-weight:500',
        'box-shadow:0 6px 24px rgba(0,0,0,0.6)',
        `border-left:4px solid ${p.border}`,
        'position:relative', 'overflow:hidden',
        'word-break:break-word', 'min-width:260px',
    ].join(';');

    card.innerHTML =
        `<span style="font-size:1.1rem;flex-shrink:0;line-height:1.3;">${p.icon}</span>` +
        `<span style="flex:1;line-height:1.45;">${message}</span>`;

    // Close ✕
    const x = document.createElement('span');
    x.textContent = '✕';
    x.style.cssText = 'margin-left:auto;cursor:pointer;opacity:0.4;font-size:0.8rem;flex-shrink:0;padding:1px 4px;line-height:1;';
    x.addEventListener('click', dismiss);
    card.appendChild(x);

    // Progress bar — uses JS interval, NOT CSS transition
    const bar = document.createElement('div');
    bar.style.cssText = [
        'position:absolute', 'bottom:0', 'left:0', 'height:3px',
        `background:${p.border}`, 'opacity:0.55', 'width:100%',
    ].join(';');
    card.appendChild(bar);

    wrap.appendChild(card);
    box.appendChild(wrap);

    // Slide in after 1 frame
    requestAnimationFrame(() => {
        wrap.style.transition = 'transform 0.28s ease, opacity 0.28s ease';
        wrap.style.transform  = 'translateX(0)';
        wrap.style.opacity    = '1';
    });

    // Shrink bar using JS interval (no CSS animation dependency)
    const TICK = 100; // ms per tick
    const steps = SHOW_MS / TICK;
    let step = 0;
    const barInterval = setInterval(() => {
        step++;
        const pct = Math.max(0, 100 - (step / steps) * 100);
        bar.style.width = pct + '%';
        if (step >= steps) clearInterval(barInterval);
    }, TICK);

    // Auto-dismiss after exactly SHOW_MS
    const timer = setTimeout(dismiss, SHOW_MS);

    function dismiss() {
        clearTimeout(timer);
        clearInterval(barInterval);
        wrap.style.transition = 'transform 0.28s ease, opacity 0.28s ease';
        wrap.style.transform  = 'translateX(120%)';
        wrap.style.opacity    = '0';
        setTimeout(() => {
            if (wrap.parentElement) wrap.parentElement.removeChild(wrap);
        }, 300);
    }
}
