<?php
/* Instant Pay: গেটওয়েতে পেমেন্ট -> সার্ভার থেকে Verify -> অর্ডার অটো সম্পন্ন */
if (!defined('APP')) exit;

function pay_cfg() {
    $g = Db::get('admin', 'gateway'); $p = Db::get('settings', 'pay');
    $url = rtrim(trim((string)(isset($g['siteUrl']) ? $g['siteUrl'] : '')), '/');
    $url = preg_replace('#/api(/payment(/(create|verify))?)?$#i', '', $url);
    return array('key' => trim((string)(isset($g['brandKey']) ? $g['brandKey'] : '')), 'url' => $url,
        'rate' => (float)(isset($p['coinsPerTaka']) ? $p['coinsPerTaka'] : 0));
}
function pay_ready() { $c = pay_cfg(); return $c['key'] !== '' && preg_match('#^https://#i', $c['url']) && $c['rate'] > 0; }
function pay_call($cfg, $path, $body) {
    if (!function_exists('curl_init')) return null;
    $ch = curl_init($cfg['url'] . $path);
    curl_setopt_array($ch, array(CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode($body), CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20, CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_HTTPHEADER => array('Content-Type: application/json', 'Accept: application/json',
            'API-KEY: ' . $cfg['key'], 'SECRET-KEY: ' . $cfg['key'], 'BRAND-KEY: ' . $cfg['key'])));
    $res = curl_exec($ch); curl_close($ch);
    $j = $res === false ? null : json_decode($res, true);
    return is_array($j) ? $j : null;
}
/* গেটওয়ের অপেক্ষার সময় ডাটাবেস লক ছেড়ে দেওয়া হয়, যাতে সাইট আটকে না থাকে */
function pay_remote($cfg, $path, $body) {
    Db::flush(); Db::unlock();
    $r = pay_call($cfg, $path, $body);
    Db::lock(); Db::reload();
    return $r;
}

route('POST', '/api/pay/create', function ($c) {
    $user = require_user();
    rate_limit('pay:' . $user['id'], 20, 3600000);
    if (!pay_ready()) fail(400, 'disabled', 'Instant Pay এখন চালু নেই।');
    $o = check_order($c);
    $cfg = pay_cfg();
    $taka = (int)ceil($o['price'] / $cfg['rate'] - 0.000001);
    if ($taka < 1) $taka = 1;
    $id = new_id();
    Db::put('gwpay', $id, array('userId' => $user['id'], 'serviceId' => $o['serviceId'], 'productId' => $o['productId'], 'playerId' => $o['input'],
        'taka' => $taka, 'coins' => max($o['price'], (int)floor($taka * $cfg['rate'])), 'status' => 'init', 'date' => now_ms()));
    $base = (is_https() ? 'https://' : 'http://') . $_SERVER['HTTP_HOST'];
    $res = pay_remote($cfg, '/api/payment/create', array(
        'cus_name' => !empty($user['name']) ? $user['name'] : 'Customer',
        'cus_email' => !empty($user['email']) ? $user['email'] : 'customer@example.com',
        'customer_email' => !empty($user['email']) ? $user['email'] : 'customer@example.com',
        'amount' => (string)$taka, 'metadata' => array('pid' => $id),
        'redirect_url' => "$base/api/pay/return/$id", 'success_url' => "$base/api/pay/return/$id", 'cancel_url' => "$base/api/pay/cancel/$id"));
    if (!$res || empty($res['payment_url']) || empty($res['status']) || !preg_match('#^https://#i', $res['payment_url']))
        fail(502, 'gateway', isset($res['message']) ? str($res['message']) : 'পেমেন্ট গেটওয়ে থেকে উত্তর পাওয়া যায়নি।');
    return array('url' => $res['payment_url'], 'taka' => $taka);
});

function pay_go($to) {
    Db::flush(); Db::unlock();
    header('Location: ' . $to, true, 302);
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request(); else flush();
    foreach (After::$jobs as $job) { try { $job(); } catch (Exception $e) {} }
    exit;
}

route('GET', '/api/pay/return/:id', function ($c) {
    $id = $c['params']['id']; $p = Db::get('gwpay', $id);
    if (!$p) pay_go('/?pay=failed');
    if ($p['status'] === 'paid') pay_go('/orders?pay=ok');
    $q = $c['query'];
    $trx = str(isset($q['transactionId']) ? $q['transactionId'] : (isset($q['transaction_id']) ? $q['transaction_id'] : ''), 100);
    if ($trx === '') pay_go('/?pay=failed');
    rate_limit('payret:' . $c['ip'], 60, 600000);

    $v = pay_remote(pay_cfg(), '/api/payment/verify', array('transaction_id' => $trx));
    $st = strtoupper((string)(isset($v['status']) && is_string($v['status']) ? $v['status'] : ''));
    if ($st === 'PENDING') pay_go('/?pay=pending');
    $meta = isset($v['metadata']) ? $v['metadata'] : null;
    if (is_string($meta)) $meta = json_decode($meta, true);
    // শুধু গেটওয়ে যেটা COMPLETED বলবে, এই অর্ডারেরই পেমেন্ট এবং টাকা পুরো থাকলে
    if ($st !== 'COMPLETED' || !is_array($meta) || !isset($meta['pid']) || $meta['pid'] !== $id
        || !isset($v['amount']) || (float)$v['amount'] + 0.001 < $p['taka']) pay_go('/?pay=failed');

    $p = Db::get('gwpay', $id);   // verify চলাকালীন অন্য রিকোয়েস্টে সম্পন্ন হয়েছে কিনা
    if (!$p || $p['status'] === 'paid') pay_go('/orders?pay=ok');
    $used = hash('sha256', strtoupper($trx));
    if (Db::get('gwtrx', $used)) pay_go('/?pay=failed');
    $u = Db::get('users', $p['userId']);
    if (!$u) pay_go('/?pay=failed');

    Db::put('gwtrx', $used, array('pid' => $id));
    $p['status'] = 'paid'; $p['trxId'] = $trx; Db::put('gwpay', $id, $p);
    $u['balance'] = (int)$u['balance'] + (int)$p['coins']; Db::put('users', $p['userId'], $u);
    Db::put('deposits', new_id(), array('userId' => $p['userId'], 'userEmail' => $u['email'], 'amount' => $p['taka'], 'trxId' => $trx,
        'status' => 'approved', 'senderNumber' => '', 'method' => 'Instant Pay', 'date' => now_ms()));
    try {
        place_order(array_merge(array('id' => $p['userId']), $u), check_order(array('body' => $p)));
    } catch (HttpError $e) {
        pay_go('/?pay=wallet');   // অর্ডার করা যায়নি (যেমন স্টক শেষ): কয়েন ওয়ালেটে থাকবে
    }
    pay_go('/orders?pay=ok');
});

route('GET', '/api/pay/cancel/:id', function ($c) { pay_go('/?pay=cancel'); });
