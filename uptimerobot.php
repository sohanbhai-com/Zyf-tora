<?php
// start.sh এটাকে ব্যাকগ্রাউন্ডে চালায়। প্রতি ৫ মিনিটে নিজের ওয়েবসাইট পিং করে।
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }

$base = getenv('RENDER_EXTERNAL_URL');   // রেন্ডার নিজেই এটা সেট করে
if (!$base) exit("uptimerobot: RENDER_EXTERNAL_URL নেই, পিং বন্ধ\n");
$url = rtrim($base, '/') . '/health.php';
$ctx = stream_context_create(['http' => ['timeout' => 30]]);

while (true) {
    sleep(300);
    $ok = @file_get_contents($url, false, $ctx) === 'OK';
    echo date('Y-m-d H:i:s') . ' uptimerobot: ' . ($ok ? 'OK' : 'FAILED') . "\n";
}
