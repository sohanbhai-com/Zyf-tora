<?php
/* অ্যাডমিন প্যানেল — শুধু অ্যাডমিন টেলিগ্রাম আইডি */
define('APP', 1);
require __DIR__ . '/core.php';
header('Cache-Control: no-store');
header("Content-Security-Policy: frame-ancestors 'self' https://web.telegram.org");
Db::lock();
$ok = is_admin(session_user());
Db::unlock();
if (!$ok) { header('Location: /', true, 302); exit; }
header('Content-Type: text/html; charset=utf-8');
echo str_replace('{{V}}', (string)@filemtime(__DIR__ . '/admin-store.js'), file_get_contents(__DIR__ . '/panel.html'));
