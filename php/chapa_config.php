<?php
// chapa_config.php — Shared Chapa URL + description builder

/**
 * Build valid callback_url and return_url for Chapa.
 *
 * Key rules:
 * 1. Chapa rejects "localhost" hostname → use 127.0.0.1
 * 2. Do NOT encode the path segments — XAMPP needs the raw path
 *    (Apache handles the decoding; encoding breaks the 404)
 * 3. The query string must use & not &amp;
 */
function getChapaUrls(string $scriptFile, string $returnPath, string $callbackFile): array
{
    // Allow full override via env (ngrok / production)
    $envBase = getenv('PUBLIC_BASE_URL');
    if ($envBase) {
        $base = rtrim($envBase, '/') . '/';
        return [
            'base'         => $base,
            'callback_url' => $base . ltrim($callbackFile, '/'),
            'return_url'   => $base . ltrim($returnPath, '/'),
        ];
    }

    $protocol = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host     = $_SERVER['HTTP_HOST'] ?? 'localhost';

    // Build project root from SCRIPT_NAME
    $scriptName  = $_SERVER['SCRIPT_NAME'] ?? "/php/$scriptFile";
    $projectRoot = preg_replace('#/php/[^/]+$#', '/', $scriptName);
    if (!str_ends_with($projectRoot, '/')) $projectRoot .= '/';

    // Detect localhost
    $isLocal = in_array(
        strtolower(explode(':', $host)[0]),
        ['localhost', '127.0.0.1', '::1']
    );

    // For return_url: always use localhost (so XAMPP finds the project correctly)
    // For callback_url on localhost: Chapa can't reach localhost, use no-op
    $hostForReturn = $host; // keep original (localhost) for return_url

    // Build base URL — raw path (no encoding)
    $base = "$protocol://$hostForReturn$projectRoot";

    // callback_url: must be publicly reachable — use no-op on localhost
    $callbackUrl = $isLocal
        ? 'https://chapa.co/'
        : $base . ltrim($callbackFile, '/');

    // return_url: use localhost so XAMPP resolves it correctly
    $returnUrl = $base . $returnPath;

    return [
        'base'         => $base,
        'callback_url' => $callbackUrl,
        'return_url'   => $returnUrl,
    ];
}

/**
 * Sanitize Chapa customization.description
 * Allowed: letters, numbers, hyphens, underscores, spaces, dots only.
 */
function sanitizeChapaDescription(string $desc): string
{
    $clean = preg_replace('/[^a-zA-Z0-9\-_ .]/', '', $desc);
    $clean = preg_replace('/\s+/', ' ', trim($clean));
    return substr($clean, 0, 100);
}
?>
