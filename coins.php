<?php
/* কয়েন: অ্যাড, টাস্ক, ডেইলি বোনাস। কয়েন = ইউজারের balance */
if (!defined('APP')) exit;

function coin_cfg() {
    $c = Db::get('settings', 'coins');
    return array_merge(array('daily' => array('coins' => 0, 'provider' => 'none'), 'ads' => array(), 'tasks' => array()), $c ? $c : array());
}
function coin_day() { $d = new DateTime('now', new DateTimeZone('Asia/Dhaka')); return $d->format('Y-m-d'); }
function coin_state($u) {
    $s = isset($u['coin']) ? $u['coin'] : array();
    $s = array_merge(array('day' => '', 'ads' => array(), 'daily' => '', 'tasks' => array(), 'pend' => array()), $s);
    if ($s['day'] !== coin_day()) { $s['day'] = coin_day(); $s['ads'] = array(); }
    return $s;
}
/* returns [item, min seconds]; fails if not claimable */
function coin_item($type, $id, $s) {
    $cfg = coin_cfg();
    if ($type === 'daily') {
        if ($s['daily'] === coin_day()) fail(409, 'claimed', 'আজকের বোনাস নেওয়া হয়ে গেছে।');
        $d = $cfg['daily'];
        if ((int)$d['coins'] > 0) return array($d, $d['provider'] === 'none' ? 0 : 5);
    }
    foreach ($type === 'ad' ? $cfg['ads'] : ($type === 'task' ? $cfg['tasks'] : array()) as $it) {
        if ($it['id'] !== $id) continue;
        if ($type === 'task') {
            if (!empty($s['tasks'][$id])) fail(409, 'claimed', 'এই টাস্ক আগেই সম্পন্ন করেছেন।');
            return array($it, max(5, (int)$it['wait']));
        }
        if ((isset($s['ads'][$id]) ? $s['ads'][$id] : 0) >= (int)$it['limit']) fail(429, 'limit', 'আজকের লিমিট শেষ।');
        return array($it, 5);
    }
    fail(404, 'not_found', 'পাওয়া যায়নি।');
}

function ref_cfg() { $c = coin_cfg(); return array_merge(array('mode' => 'off', 'coins' => 0, 'spend' => 100), isset($c['referral']) ? $c['referral'] : array()); }
function ref_add($rid, $coins, $from) {
    $r = Db::get('users', $rid); if (!$r || $coins <= 0) return;
    $r['balance'] = (int)$r['balance'] + $coins;
    $r['refEarned'] = (isset($r['refEarned']) ? $r['refEarned'] : 0) + $coins;
    $r['refFrom'][$from] = (isset($r['refFrom'][$from]) ? $r['refFrom'][$from] : 0) + $coins;
    Db::put('users', $rid, $r);
}
function ref_spend($uid, $price) {
    $cfg = ref_cfg(); $u = Db::get('users', $uid);
    if (empty($u['referredBy'])) return;
    $u['refBought'] = true;
    $n = 0;
    if ($cfg['mode'] === 'per_spend' && (int)$cfg['spend'] > 0) {
        $total = (isset($u['refCarry']) ? $u['refCarry'] : 0) + $price;
        $u['refCarry'] = $total % (int)$cfg['spend'];
        $n = (int)floor($total / (int)$cfg['spend']) * (int)$cfg['coins'];
    }
    Db::put('users', $uid, $u);
    ref_add($u['referredBy'], $n, $uid);
}
function ref_name($u) {
    $n = isset($u['name']) && $u['name'] !== '' ? $u['name'] : 'User';
    preg_match('/^.{0,3}/us', $n, $m);
    return $m[0] . '***';
}
route('GET', '/api/referral', function ($c) {
    $u = require_user(); $id = $u['id']; $me = Db::get('users', $id);
    $mine = array(); $counts = array(); $active = 0;
    foreach (rows('users') as $x) {
        if (empty($x['referredBy'])) continue;
        $by = $x['referredBy'];
        $counts[$by] = (isset($counts[$by]) ? $counts[$by] : 0) + 1;
        if ($by !== $id) continue;
        if (!empty($x['refBought'])) $active++;
        $mine[] = array('name' => ref_name($x), 'date' => $x['createdAt'], 'earned' => isset($me['refFrom'][$x['id']]) ? $me['refFrom'][$x['id']] : 0);
    }
    arsort($counts); $top = array();
    foreach (array_slice($counts, 0, 10, true) as $rid => $n) {
        $r = Db::get('users', (string)$rid);
        if ($r) $top[] = array('name' => ref_name($r), 'count' => $n);
    }
    return array_merge(ref_cfg(), array('id' => $id, 'earned' => isset($me['refEarned']) ? $me['refEarned'] : 0,
        'count' => count($mine), 'active' => $active, 'users' => array_reverse($mine), 'top' => $top));
});
route('POST', '/api/referral/apply', function ($c) {
    $u = require_user(); $rid = str(post_val($c, 'ref'), 60); $d = Db::get('users', $u['id']);
    if (!empty($d['referredBy']) || $rid === $u['id'] || !Db::get('users', $rid) || now_ms() - $d['createdAt'] > 600000) fail(400, 'invalid', 'Invalid referral.');
    $d['referredBy'] = $rid; Db::put('users', $u['id'], $d);
    $cfg = ref_cfg(); if ($cfg['mode'] === 'per_refer') ref_add($rid, (int)$cfg['coins'], $u['id']);
    if ($cfg['mode'] !== 'off' && (int)(isset($cfg['welcome']) ? $cfg['welcome'] : 0) > 0) { $d['balance'] = (int)$d['balance'] + (int)$cfg['welcome']; Db::put('users', $u['id'], $d); }
    return array('ok' => true);
});

/* ডিজিটাল ফাইল: data/files (ওয়েব থেকে সরাসরি বন্ধ) */
route('POST', '/api/admin/file', function ($c) {
    require_admin();
    $raw = base64_decode((string)post_val($c, 'data'), true);
    if ($raw === false || $raw === '') fail(400, 'invalid', 'ফাইল পাওয়া যায়নি।');
    $dir = Db::dir();
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $id = bin2hex(random_bytes(16));
    if (file_put_contents("$dir/file_$id", $raw) === false) fail(500, 'error', 'ফাইল সেভ হয়নি।');
    return array('fileId' => $id, 'fileName' => basename(str(post_val($c, 'name'), 150)));
});
route('GET', '/api/orders/:id/file', function ($c) {
    $u = require_user();
    $p = explode('/', trim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/'));
    $o = Db::get('orders', $p[count($p) - 2]);
    if (!$o || $o['userId'] !== $u['id'] || empty($o['fileId']) || $o['status'] !== 'success') fail(404, 'not_found', 'Not found.');
    $f = Db::dir() . '/file_' . basename($o['fileId']);
    if (!is_file($f)) fail(404, 'not_found', 'File missing.');
    Db::unlock();
    header('Content-Type: application/octet-stream');
    header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($o['fileName']));
    header('Content-Length: ' . filesize($f));
    readfile($f); exit;
});

route('GET', '/api/coins', function ($c) {
    $u = require_user();
    $s = coin_state($u);
    return array_merge(coin_cfg(), array('balance' => (int)(isset($u['balance']) ? $u['balance'] : 0),
        'watched' => (object)$s['ads'], 'done' => (object)$s['tasks'], 'dailyDone' => $s['daily'] === coin_day()));
});
route('POST', '/api/coins/start', function ($c) {
    $u = require_user();
    $type = str(post_val($c, 'type'), 10); $id = str(post_val($c, 'id'), 40);
    $s = coin_state($u);
    coin_item($type, $id, $s);
    $s['pend'][$type . ':' . $id] = time();
    $doc = Db::get('users', $u['id']); $doc['coin'] = $s; Db::put('users', $u['id'], $doc);
    return array('ok' => true);
});
route('POST', '/api/coins/claim', function ($c) {
    $u = require_user();
    $type = str(post_val($c, 'type'), 10); $id = str(post_val($c, 'id'), 40);
    $s = coin_state($u);
    list($it, $min) = coin_item($type, $id, $s);
    $k = $type . ':' . $id;
    if (!isset($s['pend'][$k]) || time() - $s['pend'][$k] < $min) fail(400, 'early', 'অ্যাড/টাস্ক সম্পূর্ণ করে তারপর ক্লেইম করুন।');
    unset($s['pend'][$k]);
    if ($type === 'daily') $s['daily'] = coin_day();
    else if ($type === 'task') $s['tasks'][$id] = 1;
    else $s['ads'][$id] = (isset($s['ads'][$id]) ? $s['ads'][$id] : 0) + 1;
    $doc = Db::get('users', $u['id']);
    $doc['coin'] = $s;
    $doc['balance'] = (int)(isset($doc['balance']) ? $doc['balance'] : 0) + (int)$it['coins'];
    Db::put('users', $u['id'], $doc);
    return array('ok' => true, 'added' => (int)$it['coins']);
});
