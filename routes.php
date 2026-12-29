<?php
if (!defined('APP')) { http_response_code(403); exit; }

class R { static $routes = array(); }
function route($method, $pattern, $fn) {
    R::$routes[] = array($method, '#^' . preg_replace('/:(\w+)/', '(?P<$1>[^/]+)', $pattern) . '$#', $fn);
}
function post_val($c, $k, $d = '') { return isset($c['body'][$k]) ? $c['body'][$k] : $d; }

/* ---------- views of data ---------- */
function public_user($u) {
    $tg = !empty($u['telegramId']);
    if ($tg) {   // প্রোফাইলে ফোনের জায়গায় আইডি, ইমেইলের জায়গায় username
        $u['phone'] = $u['telegramId'];
        $u['email'] = !empty($u['username']) ? '@' . $u['username'] : 'username নেই';
    }
    return array('isAdmin' => is_admin($u),'uid' => $u['id'], 'id' => $u['id'], 'name' => isset($u['name']) ? $u['name'] : '', 'email' => isset($u['email']) ? $u['email'] : '',
        'phone' => isset($u['phone']) ? $u['phone'] : '', 'balance' => (int)(isset($u['balance']) ? $u['balance'] : 0), 'photoURL' => isset($u['photoURL']) ? $u['photoURL'] : '');
}
function user_order($o) { unset($o['usedUniPinCode'], $o['autoCompleteAt']); return $o; }
function general() { $g = Db::get('settings', 'general'); return $g ? $g : array(); }
function public_settings() {
    $g = general();
    $out = array('exists' => true, 'autoPayEnabled' => (isset($g['autoPayEnabled']) && $g['autoPayEnabled'] === true));
    foreach (array('logoUrl', 'siteName', 'notice', 'whatsapp', 'telegram', 'appLink', 'facebook', 'youtube', 'email', 'tutorialLink', 'supportLink', 'promoImageUrl', 'promoImageLink') as $k)
        if (isset($g[$k])) $out[$k] = $g[$k];
    $pc = pay_cfg(); $out['coinsPerTaka'] = $pc['rate']; $out['instantPay'] = (bool)pay_ready();
    $out['siteName'] = site_name();   // config.php এর site_name সবসময় প্রাধান্য পায়
    $gid = google_client_id(); if ($gid !== '') $out['googleClientId'] = $gid;
    $v = Db::get('settings', 'videos');
    $out['howToAddMoney'] = ($v && isset($v['howToAddMoney'])) ? $v['howToAddMoney'] : '';
    return $out;
}
function recount_stock($pid) {
    $p = Db::get('products', $pid);
    if (!$p) return;
    $n = count(rows('stock', function ($s) use ($pid) { return $s['productId'] === $pid && (isset($s['status']) ? $s['status'] : '') === 'available'; }));
    if (isset($p['stockCount']) && is_int($p['stockCount']) || $n > 0) { $p['stockCount'] = $n; Db::put('products', $pid, $p); }
}
/* auto top-up orders finish a few seconds after the provider call */
function sweep() {
    $at = meta_get('sweepAt', 0);
    if (!$at || $at > now_ms()) return;
    $t = now_ms(); $next = 0;
    foreach (Db::all('orders') as $id => $o) {
        if (!empty($o['autoCompleteAt'])) {
            if ($o['autoCompleteAt'] <= $t) {
                if ($o['status'] === 'pending') { $o['status'] = 'success'; $o['updatedAt'] = $t; }
                unset($o['autoCompleteAt']);
                Db::put('orders', $id, $o);
            } else if (!$next || $o['autoCompleteAt'] < $next) $next = $o['autoCompleteAt'];
        }
    }
    meta_set('sweepAt', $next);
}

/* ================= public ================= */
route('GET', '/api/settings', function ($c) { return public_settings(); });

route('GET', '/api/catalog', function ($c) {
    
    return array('services' => rows('services'));
});
route('GET', '/api/services/:id/products', function ($c) {
    $sid = $c['params']['id'];
    $list = rows('products', function ($p) use ($sid) { return isset($p['serviceId']) && $p['serviceId'] === $sid; });
    sort_by($list, 'price');
    $out = array();
    foreach ($list as $p) {
        $o = array('id' => $p['id'], 'name' => isset($p['name']) ? $p['name'] : '', 'price' => isset($p['price']) ? $p['price'] : 0);
        if (!empty($p['fileId'])) $o['hasFile'] = true;
        if (array_key_exists('inStock', $p)) $o['inStock'] = $p['inStock'];
        if (array_key_exists('stockCount', $p)) $o['stockCount'] = $p['stockCount'];
        $out[] = $o;
    }
    return $out;
});
route('GET', '/api/banners', function ($c) {
    $out = array();
    foreach (rows('banners') as $b) $out[] = array('id' => $b['id'], 'image' => isset($b['image']) ? $b['image'] : '', 'targetLink' => isset($b['targetLink']) ? $b['targetLink'] : '');
    return $out;
});
route('GET', '/api/extra-links', function ($c) { $l = rows('extraLinks'); sort_by($l, 'createdAt'); return $l; });
route('GET', '/api/tutorials', function ($c) { return rows('tutorials'); });
route('GET', '/api/orders/recent', function ($c) {
    $l = rows('orders'); sort_by($l, 'date', -1);
    $out = array();
    foreach (array_slice($l, 0, 5) as $o) {
        $who = isset($o['userEmail']) ? $o['userEmail'] : (isset($o['userName']) ? $o['userName'] : 'Customer');
        $out[] = array('id' => $o['id'], 'userName' => explode('@', $who)[0], 'userPhoto' => isset($o['userPhoto']) ? $o['userPhoto'] : '',
            'productName' => isset($o['productName']) ? $o['productName'] : '', 'price' => isset($o['price']) ? $o['price'] : 0,
            'status' => isset($o['status']) ? $o['status'] : '', 'date' => isset($o['date']) ? $o['date'] : 0);
    }
    return $out;
});

/* ================= auth ================= */
route('POST', '/api/auth/register', function ($c) {
    fail(403, 'telegram_only', 'Please open this app in Telegram.');
    rate_limit('reg:' . $c['ip'], 10, 3600000);
    $name = str(post_val($c, 'name'), 80); $email = strtolower(str(post_val($c, 'email'), 120)); $phone = str(post_val($c, 'phone'), 20);
    $password = (string)post_val($c, 'password');
    if ($name === '' || $email === '' || $password === '') fail(400, 'invalid', 'Please fill all fields');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail(400, 'invalid', 'Please enter a valid email address.');
    if (strlen($password) < 6) fail(400, 'weak_password', 'Password should be at least 6 characters.');
    if (strlen($password) > 200) fail(400, 'invalid', 'Password is too long.');
    if (count(rows('users', function ($u) use ($email) { return isset($u['email']) && $u['email'] === $email; }))) fail(409, 'email_taken', 'This email is already registered. Please login.');
    $id = new_id();
    Db::put('users', $id, array('name' => $name, 'email' => $email, 'phone' => $phone, 'balance' => 0, 'createdAt' => now_ms(), 'passHash' => password_hash($password, PASSWORD_DEFAULT)));
    create_session('sid', array('userId' => $id));
    return array('user' => public_user(array_merge(array('id' => $id), Db::get('users', $id))));
});
route('POST', '/api/auth/login', function ($c) {
    fail(403, 'telegram_only', 'Please open this app in Telegram.');
    rate_limit('login:' . $c['ip'], 15, 600000);
    $email = strtolower(str(post_val($c, 'email'), 120)); $password = (string)post_val($c, 'password');
    $found = rows('users', function ($u) use ($email) { return isset($u['email']) && $u['email'] === $email; });
    if (!count($found) || empty($found[0]['passHash']) || !password_verify($password, $found[0]['passHash'])) fail(401, 'bad_credentials', 'Incorrect email or password.');
    create_session('sid', array('userId' => $found[0]['id']));
    return array('user' => public_user($found[0]));
});
route('POST', '/api/auth/google', function ($c) {
    fail(403, 'telegram_only', 'Please open this app in Telegram.');
    rate_limit('google:' . $c['ip'], 20, 600000);
    $cid = google_client_id();
    if ($cid === '') fail(400, 'disabled', 'Google login is not enabled.');
    $tok = (string)post_val($c, 'credential');
    if ($tok === '' || strlen($tok) > 4096) fail(400, 'invalid', 'Invalid Google token.');
    $g = http_get_json('https://oauth2.googleapis.com/tokeninfo?id_token=' . urlencode($tok));
    if (!$g || empty($g['email']) || !isset($g['aud']) || $g['aud'] !== $cid
        || !in_array(isset($g['iss']) ? $g['iss'] : '', array('accounts.google.com', 'https://accounts.google.com'), true)
        || (isset($g['exp']) && (int)$g['exp'] < time())
        || !(isset($g['email_verified']) && ($g['email_verified'] === true || $g['email_verified'] === 'true')))
        fail(401, 'google', 'Google sign-in could not be verified. Please try again.');
    $email = strtolower(str($g['email'], 120));
    $pic = (isset($g['picture']) && preg_match('#^https://#i', $g['picture'])) ? str($g['picture'], 500) : '';
    $found = rows('users', function ($u) use ($email) { return isset($u['email']) && $u['email'] === $email; });
    if (count($found)) {
        $uid = $found[0]['id']; $u = Db::get('users', $uid);
        $u['googleId'] = str(isset($g['sub']) ? $g['sub'] : '', 40);
        if (empty($u['photoURL']) && $pic !== '') $u['photoURL'] = $pic;
        Db::put('users', $uid, $u);
    } else {
        $uid = new_id();
        $name = str(isset($g['name']) ? $g['name'] : '', 80); if ($name === '') $name = explode('@', $email)[0];
        Db::put('users', $uid, array('name' => $name, 'email' => $email, 'phone' => '', 'balance' => 0, 'createdAt' => now_ms(),
            'googleId' => str(isset($g['sub']) ? $g['sub'] : '', 40), 'photoURL' => $pic, 'passHash' => ''));
    }
    create_session('sid', array('userId' => $uid));
    return array('user' => public_user(array_merge(array('id' => $uid), Db::get('users', $uid))));
});
route('POST', '/api/auth/telegram', function ($c) {
    global $CONFIG;
    rate_limit('tg:' . $c['ip'], 60, 600000);
    $botToken = trim((string)(isset($CONFIG['telegram_bot_token']) ? $CONFIG['telegram_bot_token'] : ''));
    if ($botToken === '') fail(400, 'disabled', 'Telegram login is not enabled.');
    $raw = (string)post_val($c, 'initData');
    if ($raw === '' || strlen($raw) > 8192) fail(400, 'invalid', 'Invalid Telegram data.');
    parse_str($raw, $d);
    $hash = isset($d['hash']) ? (string)$d['hash'] : '';
    unset($d['hash']);
    ksort($d);
    $lines = array();
    foreach ($d as $k => $v) $lines[] = $k . '=' . (is_string($v) ? $v : '');
    $secret = hash_hmac('sha256', $botToken, 'WebAppData', true);
    $tg = json_decode(isset($d['user']) && is_string($d['user']) ? $d['user'] : '', true);
    if (!hash_equals(hash_hmac('sha256', implode("\n", $lines), $secret), $hash)
        || !isset($d['auth_date']) || time() - (int)$d['auth_date'] > 86400 || empty($tg['id']))
        fail(401, 'telegram', 'Telegram login could not be verified. Please reopen the app.');
    $tid = (string)$tg['id'];
    $found = rows('users', function ($u) use ($tid) { return isset($u['telegramId']) && $u['telegramId'] === $tid; });
    $uname = str(isset($tg['username']) ? $tg['username'] : '', 40);
    if (count($found)) {   // প্রতিবার টেলিগ্রামের নতুন নাম/ছবি নেবে
        $uid = $found[0]['id']; $u = Db::get('users', $uid);
        $n = str((isset($tg['first_name']) ? $tg['first_name'] : '') . ' ' . (isset($tg['last_name']) ? $tg['last_name'] : ''), 80);
        if ($n !== '') $u['name'] = $n;
        $u['username'] = $uname;
        if (isset($tg['photo_url']) && preg_match('#^https://#i', $tg['photo_url'])) $u['photoURL'] = str($tg['photo_url'], 500);
        Db::put('users', $uid, $u);
    } else {
        $uid = new_id();
        $name = str((isset($tg['first_name']) ? $tg['first_name'] : '') . ' ' . (isset($tg['last_name']) ? $tg['last_name'] : ''), 80);
        $pic = (isset($tg['photo_url']) && preg_match('#^https://#i', $tg['photo_url'])) ? str($tg['photo_url'], 500) : '';
        Db::put('users', $uid, array('name' => $name !== '' ? $name : 'User', 'email' => 'tg' . $tid . '@telegram.user', 'phone' => '',
            'balance' => 0, 'createdAt' => now_ms(), 'telegramId' => $tid, 'username' => $uname, 'photoURL' => $pic, 'passHash' => ''));
    }
    $cur = session_user();
    if (!$cur || $cur['id'] !== $uid) create_session('sid', array('userId' => $uid, 'tg' => true));
    return array('user' => public_user(array_merge(array('id' => $uid), Db::get('users', $uid))));
});
route('POST', '/api/auth/logout', function ($c) { destroy_session('sid'); return array('ok' => true); });
route('GET', '/api/auth/me', function ($c) { $u = session_user(); return array('user' => $u ? public_user($u) : null); });

/* ================= logged-in user ================= */
route('GET', '/api/me', function ($c) { return public_user(require_user()); });
route('GET', '/api/me/orders', function ($c) {
    $u = require_user(); $uid = $u['id'];
    $l = rows('orders', function ($o) use ($uid) { return isset($o['userId']) && $o['userId'] === $uid; });
    sort_by($l, 'date', -1);
    if (empty($c['query']['all'])) $l = array_slice($l, 0, 50);
    return array_map('user_order', $l);
});
route('GET', '/api/me/deposits', function ($c) {
    $u = require_user(); $uid = $u['id'];
    $l = rows('deposits', function ($d) use ($uid) { return isset($d['userId']) && $d['userId'] === $uid; });
    sort_by($l, 'date', -1);
    return array_slice($l, 0, 100);
});
route('GET', '/api/orders/:id', function ($c) {
    $u = require_user();
    $o = Db::get('orders', $c['params']['id']);
    if (!$o || $o['userId'] !== $u['id']) fail(404, 'not_found', 'Order not found.');
    return user_order(array_merge(array('id' => $c['params']['id']), $o));
});
route('GET', '/api/payment-numbers', function ($c) {
    require_user();
    $p = Db::get('admin', 'payment'); if (!$p) $p = array();
    return array('bkash' => isset($p['bkash']) ? $p['bkash'] : '', 'nagad' => isset($p['nagad']) ? $p['nagad'] : '', 'rocket' => isset($p['rocket']) ? $p['rocket'] : '');
});

/* ---- place an order (wallet) ---- */
/* অর্ডার যাচাই (ওয়ালেট ও Instant Pay দুটোই ব্যবহার করে) */
function check_order($c) {
    $serviceId = str(post_val($c, 'serviceId'), 40); $productId = str(post_val($c, 'productId'), 40);
    $svc = Db::get('services', $serviceId); $prod = Db::get('products', $productId);
    $type = $svc && isset($svc['type']) ? $svc['type'] : 'uid';
    if (!$svc || $type === 'link' || !$prod || !isset($prod['serviceId']) || $prod['serviceId'] !== $serviceId) fail(404, 'not_found', 'Files not found.');
    $isStock = ($type === 'code' || $type === 'auto-topup');
    if (isset($prod['inStock']) && $prod['inStock'] === false) fail(409, 'out_of_stock', 'Sorry, these files are currently unavailable.');

    $playerId = 'N/A';
    if ($type === 'subscription') {
        $playerId = preg_replace('/[\s-]/', '', str(post_val($c, 'playerId'), 40));
        if (!preg_match('/^\+?\d{10,15}$/', $playerId)) fail(400, 'invalid', 'Please enter a valid WhatsApp number!');
    } else if ($type === 'uid' || $type === 'auto-topup') {
        $playerId = str(post_val($c, 'playerId'), 100);
        if ($playerId === '') fail(400, 'invalid', 'Please enter Player ID!');
    } else $playerId = 'Voucher Request';

    $price = (int)(isset($prod['price']) ? $prod['price'] : 0);
    if ($price <= 0) fail(400, 'invalid', 'Invalid files price.');
    return array('serviceId' => $serviceId, 'productId' => $productId, 'svc' => $svc, 'prod' => $prod, 'type' => $type,
        'playerId' => $playerId, 'input' => str(post_val($c, 'playerId'), 100), 'price' => $price, 'isStock' => $isStock);
}
function place_order($user, $o) {
    extract($o);
    if ((int)$user['balance'] < $price) fail(402, 'low_balance', 'কয়েন যথেষ্ট নেই। আগে কয়েন ক্লেইম করুন।');

    $cfg = null;
    if ($type === 'auto-topup') {
        $g = general();
        if (empty($g['autoTopUpApiKey']) || empty($g['autoTopUpApiUrl']) || empty($g['autoTopUpCallbackUrl']) || !preg_match('#^https?://#i', $g['autoTopUpApiUrl']))
            fail(500, 'config', 'Auto TopUp is not configured correctly. Please contact support.');
        $cfg = $g;
    }
    $stockId = null; $code = null;
    if (!empty($prod['fileId'])) $isStock = false;
    if ($isStock) {
        $avail = rows('stock', function ($s) use ($productId) { return $s['productId'] === $productId && (isset($s['status']) ? $s['status'] : '') === 'available'; });
        sort_by($avail, 'addedAt');
        if (!count($avail)) fail(409, 'out_of_stock', 'Sorry, this product is currently unavailable.');
        $stockId = $avail[0]['id']; $code = isset($avail[0]['code']) ? $avail[0]['code'] : '';
    }

    $uDoc = Db::get('users', $user['id']);
    $uDoc['balance'] = (int)$user['balance'] - $price;
    Db::put('users', $user['id'], $uDoc);
    ref_spend($user['id'], $price);
    if ($stockId) { Db::del('stock', $stockId); recount_stock($productId); }
    $seq = (int)meta_get('orderSeq', 100000) + 1; meta_set('orderSeq', $seq);
    $id = new_id(); $t = now_ms();
    $order = array('userId' => $user['id'], 'userName' => $user['email'], 'userEmail' => $user['email'], 'userPhoto' => isset($user['photoURL']) ? $user['photoURL'] : '',
        'gameName' => isset($svc['name']) ? $svc['name'] : '', 'gameId' => $serviceId, 'productId' => $productId, 'productName' => isset($prod['name']) ? $prod['name'] : '',
        'price' => $price, 'playerId' => $playerId, 'orderId' => (string)$seq, 'date' => $t, 'updatedAt' => $t);
    if (!empty($prod['fileId'])) { $order['type'] = 'file'; $order['status'] = 'success'; $order['fileId'] = $prod['fileId']; $order['fileName'] = $prod['fileName']; }
    else if ($type === 'code') { $order['type'] = 'code'; $order['status'] = 'success'; $order['redeemCode'] = $code; }
    else if ($type === 'auto-topup') {
        $order['type'] = 'auto-topup'; $order['status'] = 'pending'; $order['usedUniPinCode'] = $code; $order['autoCompleteAt'] = $t + 7000;
        $sw = meta_get('sweepAt', 0); if (!$sw || $sw > $t + 7000) meta_set('sweepAt', $t + 7000);
    } else {
        $order['type'] = 'uid'; $order['status'] = 'pending';
        if ($type === 'subscription') { $order['whatsappNumber'] = $playerId; $order['serviceType'] = 'subscription'; }
    }
    Db::put('orders', $id, $order);

    if ($type === 'auto-topup') {
        $payload = array('api' => $cfg['autoTopUpApiKey'], 'playerid' => $playerId, 'code' => $code, 'orderid' => $id, 'url' => $cfg['autoTopUpCallbackUrl']);
        $url = $cfg['autoTopUpApiUrl'];
        After::$jobs[] = function () use ($url, $payload) { http_post_json($url, $payload, 20); };
    }
    return array('order' => user_order(array_merge(array('id' => $id), $order)), 'balance' => $uDoc['balance']);
}
route('POST', '/api/orders', function ($c) {
    $user = require_user();
    return place_order($user, check_order($c));
});

/* ---- deposits ---- */
function deposit_input($c) {
    $amount = toint(post_val($c, 'amount')); $trx = strtoupper(str(post_val($c, 'trxId'), 64)); $sender = str(post_val($c, 'senderNumber'), 11);
    $methods = array('bkash' => 'bKash', 'nagad' => 'Nagad', 'rocket' => 'Rocket');
    $mk = strtolower(str(post_val($c, 'method'), 20));
    if ($amount === null || $amount < 10 || $amount > 1000000) fail(400, 'invalid', 'Please enter a valid amount (Min 10 Tk)');
    if (!preg_match('/^01\d{9}$/', $sender)) fail(400, 'invalid', 'যে নম্বর থেকে টাকা পাঠিয়েছেন সেই ১১ ডিজিটের নম্বরটি দিন।');
    if ($trx === '') fail(400, 'invalid', 'Please enter the Transaction ID.');
    if (!isset($methods[$mk])) fail(400, 'invalid', 'Invalid payment method.');
    return array('amount' => $amount, 'trxId' => $trx, 'senderNumber' => $sender, 'method' => $methods[$mk]);
}
function trx_used($trx) {
    return count(rows('deposits', function ($d) use ($trx) { return isset($d['trxId']) && $d['trxId'] === $trx && (isset($d['status']) ? $d['status'] : '') !== 'rejected'; })) > 0;
}
route('POST', '/api/deposits', function ($c) {
    fail(410, 'gone', 'Claim Coin is disabled.');
    $user = require_user();
    rate_limit('dep:' . $user['id'], 20, 3600000);
    $d = deposit_input($c);
    if (trx_used($d['trxId'])) fail(409, 'used', 'This Transaction ID has already been used.');
    $id = new_id();
    Db::put('deposits', $id, array_merge(array('userId' => $user['id'], 'userEmail' => $user['email']), $d, array('status' => 'pending', 'date' => now_ms())));
    return array('ok' => true, 'id' => $id);
});
route('POST', '/api/deposits/verify', function ($c) {
    fail(410, 'gone', 'Claim Coin is disabled.');
    $user = require_user();
    rate_limit('verify:' . $user['id'], 30, 3600000);
    $g = general();
    if (!(isset($g['autoPayEnabled']) && $g['autoPayEnabled'] === true)) fail(400, 'disabled', 'Automatic payment is not enabled.');
    $d = deposit_input($c);
    if (trx_used($d['trxId'])) fail(409, 'used', 'This Transaction ID has already been used.');
    $trx = $d['trxId'];
    $found = rows('payments', function ($p) use ($trx) { return strtoupper((string)$p['txid']) === $trx; });
    if (!count($found)) fail(404, 'not_found', 'Transaction ID not found. Please try again or contact support.');
    $pay = $found[0];
    if (!empty($pay['used'])) fail(409, 'used', 'This Transaction ID has already been used.');
    if ((int)$pay['amount'] !== $d['amount']) fail(409, 'mismatch', 'Amount mismatch! You entered ' . $d['amount'] . ' but system found ' . $pay['amount'] . '.');
    $pid = $pay['id']; unset($pay['id']);
    $pay['used'] = true; $pay['usedBy'] = $user['id'];
    Db::put('payments', $pid, $pay);
    $uDoc = Db::get('users', $user['id']);
    $uDoc['balance'] = (int)$user['balance'] + $d['amount'];
    Db::put('users', $user['id'], $uDoc);
    Db::put('deposits', new_id(), array('userId' => $user['id'], 'userEmail' => $user['email'], 'amount' => $d['amount'], 'trxId' => $trx, 'status' => 'approved',
        'senderNumber' => $d['senderNumber'], 'method' => $d['method'] . ' (Auto)', 'date' => now_ms()));
    return array('ok' => true, 'added' => $d['amount'], 'balance' => $uDoc['balance']);
});

/* ================= webhooks ================= */
function webhook_auth($c) {
    $k = '';
    if (!empty($_SERVER['HTTP_X_WEBHOOK_KEY'])) $k = $_SERVER['HTTP_X_WEBHOOK_KEY'];
    else if (!empty($c['query']['key'])) $k = $c['query']['key'];
    else if (!empty($c['body']['key'])) $k = $c['body']['key'];
    if (!hash_equals(hash('sha256', webhook_key()), hash('sha256', (string)$k))) fail(401, 'auth', 'Invalid key.');
}
route('POST', '/api/webhook/payment', function ($c) {
    webhook_auth($c);
    $txid = strtoupper(str(isset($c['body']['txid']) ? $c['body']['txid'] : post_val($c, 'trxId'), 64)); $amount = toint(post_val($c, 'amount'));
    if ($txid === '' || $amount === null || $amount <= 0) fail(400, 'invalid', 'txid and amount are required.');
    if (count(rows('payments', function ($p) use ($txid) { return strtoupper((string)$p['txid']) === $txid; }))) return array('ok' => true, 'duplicate' => true);
    $doc = array('txid' => $txid, 'amount' => $amount, 'date' => now_ms());
    foreach (array('sender', 'method', 'message') as $k) if (isset($c['body'][$k])) $doc[$k] = str($c['body'][$k], 300);
    Db::put('payments', new_id(), $doc);
    return array('ok' => true);
});
route('POST', '/api/webhook/autotopup', function ($c) {
    webhook_auth($c);
    $oid = str(post_val($c, 'orderid'), 40);
    $o = Db::get('orders', $oid);
    if (!$o) fail(404, 'not_found', 'Order not found.');
    $st = strtolower(str(post_val($c, 'status'), 20));
    if (in_array($st, array('success', 'completed', 'complete'), true)) $o['status'] = 'success';
    else if (in_array($st, array('failed', 'cancel', 'cancelled'), true)) $o['status'] = 'cancel';
    $o['updatedAt'] = now_ms(); unset($o['autoCompleteAt']);
    Db::put('orders', $oid, $o);
    return array('ok' => true);
});

/* ================= admin ================= */
route('GET', '/api/admin/session', function ($c) { require_admin(); return array('ok' => true); });
route('GET', '/api/admin/stats', function ($c) {
    require_admin();
    $rev = 0; $orders = rows('orders');
    foreach ($orders as $o) if (isset($o['status']) && ($o['status'] === 'success' || $o['status'] === 'completed')) $rev += (int)(isset($o['price']) ? $o['price'] : 0);
    return array('users' => count(Db::all('users')), 'orders' => count($orders), 'revenue' => $rev,
        'pendingDeposits' => count(rows('deposits', function ($d) { return isset($d['status']) && $d['status'] === 'pending'; })));
});
route('GET', '/api/admin/webhook', function ($c) {
    require_admin();
    return array('key' => webhook_key(), 'paymentUrl' => '/api/webhook/payment', 'autoTopupUrl' => '/api/webhook/autotopup');
});
route('POST', '/api/admin/deposits/:id/approve', function ($c) {
    require_admin();
    $id = $c['params']['id']; $d = Db::get('deposits', $id);
    if (!$d) fail(404, 'not_found', 'Deposit not found.');
    if (!isset($d['status']) || $d['status'] !== 'pending') fail(409, 'invalid', 'This deposit is not pending.');
    $u = Db::get('users', $d['userId']);
    if (!$u) fail(404, 'not_found', 'User not found.');
    $u['balance'] = (int)(isset($u['balance']) ? $u['balance'] : 0) + (int)$d['amount'];
    Db::put('users', $d['userId'], $u);
    $d['status'] = 'approved'; $d['updatedAt'] = now_ms();
    Db::put('deposits', $id, $d);
    return array('ok' => true);
});
route('POST', '/api/admin/deposits/:id/reject', function ($c) {
    require_admin();
    $id = $c['params']['id']; $d = Db::get('deposits', $id);
    if (!$d) fail(404, 'not_found', 'Deposit not found.');
    if (!isset($d['status']) || $d['status'] !== 'pending') fail(409, 'invalid', 'This deposit is not pending.');
    $d['status'] = 'rejected'; $d['updatedAt'] = now_ms();
    Db::put('deposits', $id, $d);
    return array('ok' => true);
});

/* ---- generic admin data access (path style: services/ID/products/ID/stock) ---- */
function resolve_path($p) {
    $s = array_values(array_filter(explode('/', (string)$p), function ($x) { return $x !== ''; }));
    $n = count($s);
    if (!$n) fail(400, 'invalid', 'Bad path.');
    if ($s[0] === 'services' && $n >= 3 && $s[2] === 'products') {
        $sid = $s[1];
        if ($n === 3) return array('coll' => 'products', 'id' => null, 'filter' => array('serviceId' => $sid), 'inject' => array('serviceId' => $sid));
        if ($n === 4) return array('coll' => 'products', 'id' => $s[3], 'filter' => null, 'inject' => null);
        if ($n >= 5 && $s[4] === 'stock') {
            $pid = $s[3];
            if ($n === 5) return array('coll' => 'stock', 'id' => null, 'filter' => array('productId' => $pid), 'inject' => array('productId' => $pid, 'serviceId' => $sid));
            if ($n === 6) return array('coll' => 'stock', 'id' => $s[5], 'filter' => null, 'inject' => null);
        }
        fail(400, 'invalid', 'Bad path.');
    }
    $allowed = array('users', 'orders', 'deposits', 'services', 'banners', 'extraLinks', 'tutorials', 'unpin_codes', 'settings', 'admin', 'payments');
    if (!in_array($s[0], $allowed, true) || $n > 2) fail(400, 'invalid', 'Bad path.');
    return array('coll' => $s[0], 'id' => $n === 2 ? $s[1] : null, 'filter' => null, 'inject' => null);
}
function out_row($coll, $id, $o) {
    if ($coll === 'users') unset($o['passHash'], $o['passSalt']);
    return array_merge(array('id' => (string)$id), $o);
}
route('GET', '/api/admin/data', function ($c) {
    require_admin();
    $r = resolve_path(isset($c['query']['path']) ? $c['query']['path'] : '');
    $q = isset($c['query']['q']) && $c['query']['q'] !== '' ? json_decode($c['query']['q'], true) : array();
    if (!is_array($q)) fail(400, 'invalid', 'Bad query.');
    $filter = $r['filter']; $where = isset($q['where']) && is_array($q['where']) ? $q['where'] : array();
    $list = rows($r['coll'], function ($x) use ($filter, $where) {
        if ($filter) foreach ($filter as $k => $v) if (!isset($x[$k]) || $x[$k] !== $v) return false;
        foreach ($where as $w) if (is_array($w) && count($w) === 3 && $w[1] === '==' && (!array_key_exists($w[0], $x) || $x[$w[0]] !== $w[2])) return false;
        return true;
    });
    if (!empty($q['orderBy']) && is_array($q['orderBy'])) {
        $f = $q['orderBy'][0]; $m = (isset($q['orderBy'][1]) && $q['orderBy'][1] === 'desc') ? -1 : 1;
        usort($list, function ($a, $b) use ($f, $m) {
            $x = isset($a[$f]) ? $a[$f] : null; $y = isset($b[$f]) ? $b[$f] : null;
            if ($x === $y) return 0;
            if ($x === null) return 1;
            if ($y === null) return -1;
            return (($x < $y) ? -1 : 1) * $m;
        });
    }
    if (!empty($q['limit'])) $list = array_slice($list, 0, max(1, min(1000, (int)$q['limit'])));
    $out = array();
    foreach ($list as $x) { $id = $x['id']; unset($x['id']); $out[] = out_row($r['coll'], $id, $x); }
    return $out;
});
route('GET', '/api/admin/doc', function ($c) {
    require_admin();
    $r = resolve_path(isset($c['query']['path']) ? $c['query']['path'] : '');
    if ($r['id'] === null) fail(400, 'invalid', 'Bad path.');
    $o = Db::get($r['coll'], $r['id']);
    return $o ? out_row($r['coll'], $r['id'], $o) : null;
});
function apply_fields($target, $d, $merge) {
    if (!$merge) $target = array();
    foreach ($d as $k => $v) {
        if (is_array($v) && isset($v['__op']) && $v['__op'] === 'inc') $target[$k] = (isset($target[$k]) && is_numeric($target[$k]) ? $target[$k] : 0) + (is_numeric(isset($v['n']) ? $v['n'] : 0) ? $v['n'] : 0);
        else if (is_array($v) && isset($v['__op']) && $v['__op'] === 'del') unset($target[$k]);
        else $target[$k] = $v;
    }
    return $target;
}
function remove_doc($coll, $id) {
    if ($coll === 'services') foreach (rows('products', function ($p) use ($id) { return isset($p['serviceId']) && $p['serviceId'] === $id; }) as $p) remove_doc('products', $p['id']);
    if ($coll === 'products') foreach (rows('stock', function ($s) use ($id) { return isset($s['productId']) && $s['productId'] === $id; }) as $s) Db::del('stock', $s['id']);
    Db::del($coll, $id);
}
route('POST', '/api/admin/write', function ($c) {
    require_admin();
    $ops = isset($c['body']['ops']) && is_array($c['body']['ops']) ? array_slice($c['body']['ops'], 0, 500) : array();
    $plan = array();
    foreach ($ops as $op) {
        $r = resolve_path(isset($op['path']) ? $op['path'] : '');
        $kind = isset($op['op']) ? $op['op'] : '';
        if (!in_array($kind, array('add', 'set', 'update', 'delete'), true)) fail(400, 'invalid', 'Bad op.');
        if ($kind === 'add' && $r['id'] !== null) fail(400, 'invalid', 'Bad path.');
        if ($kind !== 'add' && $r['id'] === null) fail(400, 'invalid', 'Bad path.');
        if (($kind === 'update' || $kind === 'delete') && !Db::get($r['coll'], $r['id'])) fail(404, 'not_found', 'Document not found.');
        $plan[] = array($op, $r, $kind);
    }
    $touched = array(); $ids = array();
    foreach ($plan as $item) {
        $op = $item[0]; $r = $item[1]; $kind = $item[2];
        $d = isset($op['data']) && is_array($op['data']) ? $op['data'] : array();
        if ($r['coll'] === 'users') unset($d['passHash'], $d['passSalt']);
        if ($kind === 'add') {
            $id = new_id();
            $doc = apply_fields(array(), array_merge($d, $r['inject'] ? $r['inject'] : array()), true);
            Db::put($r['coll'], $id, $doc); $ids[] = $id;
            if ($r['coll'] === 'stock' && !empty($doc['productId'])) $touched[$doc['productId']] = true;
        } else if ($kind === 'delete') {
            if ($r['coll'] === 'stock') { $old = Db::get('stock', $r['id']); if ($old && isset($old['productId'])) $touched[$old['productId']] = true; }
            remove_doc($r['coll'], $r['id']);
        } else {
            $cur = Db::get($r['coll'], $r['id']); if (!$cur) $cur = array();
            $doc = apply_fields($cur, $d, $kind === 'update' || (isset($op['merge']) && $op['merge'] === true));
            if ($r['coll'] === 'orders') $doc['updatedAt'] = now_ms();
            Db::put($r['coll'], $r['id'], $doc);
            if ($r['coll'] === 'stock' && !empty($doc['productId'])) $touched[$doc['productId']] = true;
        }
    }
    foreach ($touched as $pid => $_) recount_stock((string)$pid);
    return array('ok' => true, 'ids' => $ids);
});
