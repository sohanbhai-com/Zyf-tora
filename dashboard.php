<?php
/* Front controller: clean URLs (/addmoney, /orders ...) -> user panel pages */
define('APP', 1);
require __DIR__ . '/core.php';

$PAGES = array(
    '/' => 'home', '/login' => 'auth', '/orders' => 'history', '/claim-coin' => 'addmoney', '/codes' => 'codes',
    '/account' => 'account', '/games' => 'gamelist', '/transactions' => 'transaction', '/referral' => 'referral', '/topup' => 'topup',
    '/tutorial' => 'tutorial', '/about' => 'about', '/terms' => 'terms', '/privacy' => 'privacy',
    '/refund' => 'refund', '/deleteaccount' => 'delete', '/contact' => 'contact'
);
$PROTECTED = array('/orders', '/claim-coin', '/codes', '/account', '/transactions', '/referral');
$LEGACY = array(
    '/add-money' => '/claim-coin', '/addmoney' => '/claim-coin', '/my-orders' => '/orders', '/my-codes' => '/codes', '/my-account' => '/account',
    '/about-us' => '/about', '/terms-and-conditions' => '/terms', '/privacy-policy' => '/privacy',
    '/refund-policy' => '/refund', '/delete-account' => '/deleteaccount', '/contact-us' => '/contact',
    '/top-up' => '/topup', '/index.html' => '/', '/index.php' => '/', '/admin.html' => '/admin'
);

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: frame-ancestors 'self' https://web.telegram.org");
header('Cache-Control: no-store');

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$path = preg_replace('#/{2,}#', '/', $path);
if (strlen($path) > 1) $path = rtrim($path, '/');
$p = strtolower($path);
if ($p === '/dashboard.php') $p = '/';

// গেমের লিংক: /topup/(গেমের-নাম)/(স্লট নাম্বার)
require __DIR__ . '/gameurl.php';
$gameName = '';
if (preg_match('#^/topup/([^/]+)/(\d+)$#i', $path, $m)) {
    $gameName = game_name_from_url($m[1], (int)$m[2]);
    $p = '/topup';
}

if (isset($LEGACY[$p])) {
    $qs = isset($_SERVER['QUERY_STRING']) && $_SERVER['QUERY_STRING'] !== '' ? '?' . $_SERVER['QUERY_STRING'] : '';
    header('Location: ' . $LEGACY[$p] . $qs, true, 301);
    exit;
}

if (isset($PAGES[$p])) {
    $user = session_user();
    if (!$user) {   // টেলিগ্রাম লগইন ছাড়া কোনো পেজ দেখাবে না
        header('Content-Type: text/html; charset=utf-8');
        readfile(__DIR__ . '/gate.html');
        exit;
    }
    if (in_array($p, $PROTECTED, true) && !$user) { header('Location: /login', true, 302); exit; }
    if ($p === '/login' && $user) { header('Location: /', true, 302); exit; }

    $dir = __DIR__;
    $layout = file_get_contents($dir . '/layout.html');
    $sections = '';
    foreach (array_unique(array_values($PAGES)) as $name) $sections .= file_get_contents($dir . '/page_' . $name . '.html') . "\n";
    $v = (string)max((int)@filemtime(__DIR__ . '/app.js'), (int)@filemtime(__DIR__ . '/theme.css'));
    $scripts = '<script src="/api.js?v=' . $v . '"></script>' . "\n" . '<script src="/app.js?v=' . $v . '"></script>';
    $layout = str_replace(array('<!--SECTIONS-->', '<!--SCRIPTS-->', '{{V}}'), array($sections, $scripts, $v), $layout);
    if ($gameName !== '') {
        $title = htmlspecialchars(trim(site_name() . ' ' . $gameName . ''), ENT_QUOTES, 'UTF-8');
        $layout = str_replace('<title>{{SITE_NAME}}</title>', '<title>' . $title . '</title>', $layout);
    }
    $layout = str_replace('{{SITE_NAME}}', htmlspecialchars(site_name(), ENT_QUOTES, 'UTF-8'), $layout);
    $head = '<script src="https://telegram.org/js/telegram-web-app.js"></script>' . "\n";
    $zone = preg_replace('/\D/', '', (string)(isset($CONFIG['monetag_zone_id']) ? $CONFIG['monetag_zone_id'] : ''));
    if ($zone !== '') $head .= '<script src="https://libtl.com/sdk.js" data-zone="' . $zone . '" data-sdk="show_' . $zone . '"></script>' . "\n";
    $head .= '<script src="/tg.js" data-zone="' . $zone . '" defer></script>' . "\n";
    $layout = str_replace('</head>', $head . '</head>', $layout);
    header('Content-Type: text/html; charset=utf-8');
    echo $layout;
    exit;
}

http_response_code(404);
header('Content-Type: text/html; charset=utf-8');
echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404</title>'
   . '<style>body{font-family:Poppins,Arial,sans-serif;background:#f8fafc;color:#0b1220;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;text-align:center}'
   . 'a{display:inline-block;margin-top:16px;background:#001b2e;color:#fff;padding:10px 22px;border-radius:999px;text-decoration:none;font-weight:700}</style></head>'
   . '<body><div><h1 style="font-size:64px;margin:0">404</h1><p>Page not found</p><a href="/">Go Home</a></div></body></html>';
