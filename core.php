<?php
if (!defined('APP')) { http_response_code(403); exit; }

define('ROOT', __DIR__);
$CONFIG = require ROOT . '/config.php';

class HttpError extends Exception {
    public $status; public $errCode;
    public function __construct($status, $code, $message) { parent::__construct($message); $this->status = $status; $this->errCode = $code; }
}
function fail($status, $code, $message) { throw new HttpError($status, $code, $message); }

/* ---------- tiny JSON "database": one file per collection, data/<name>.php ---------- */
class Db {
    private static $cols = array();
    private static $dirty = array();
    private static $lock = null;

    static function dir() { return getenv('DATA_DIR') ?: ROOT; }
    static function lock() {
        if (!is_dir(self::dir())) @mkdir(self::dir(), 0755, true);
        self::$lock = @fopen(self::dir() . '/.lock', 'c');
        if (!self::$lock || !is_writable(self::dir())) fail(500, 'server', 'The "data" folder is not writable. Set its permission to 755 or 775.');
        flock(self::$lock, LOCK_EX);
    }
    static function unlock() { if (self::$lock) { flock(self::$lock, LOCK_UN); fclose(self::$lock); self::$lock = null; } }
    private static function load($c) {
        $f = self::dir() . '/db_' . $c . '.php';
        if (!is_file($f)) return array();
        $raw = file_get_contents($f);
        $nl = strpos($raw, "\n");
        $d = json_decode($nl === false ? '' : substr($raw, $nl + 1), true);
        return is_array($d) ? $d : array();
    }
    static function all($c) { if (!isset(self::$cols[$c])) self::$cols[$c] = self::load($c); return self::$cols[$c]; }
    static function get($c, $id) { $a = self::all($c); return isset($a[$id]) ? $a[$id] : null; }
    static function put($c, $id, $doc) { self::all($c); self::$cols[$c][(string)$id] = $doc; self::$dirty[$c] = true; }
    static function del($c, $id) { self::all($c); unset(self::$cols[$c][$id]); self::$dirty[$c] = true; }
    static function reload() { self::$cols = array(); self::$dirty = array(); }
    static function flush() {
        foreach (self::$dirty as $c => $_) {
            $f = self::dir() . '/db_' . $c . '.php';
            $json = json_encode(self::$cols[$c], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR);
            $tmp = $f . '.tmp';
            // first line keeps the file unreadable from the web even if .htaccess is ignored
            if (@file_put_contents($tmp, "<?php http_response_code(403); exit; ?>\n" . $json) !== false) @rename($tmp, $f);
        }
        self::$dirty = array();
    }
}

/* ---------- helpers ---------- */
function now_ms() { return (int)round(microtime(true) * 1000); }
function str($v, $max = 200) {
    $s = trim((string)($v === null ? '' : (is_scalar($v) ? $v : '')));
    if ($s === '') return '';
    preg_match('/^.{0,' . (int)$max . '}/su', $s, $m);
    return trim(isset($m[0]) ? $m[0] : '');
}
function toint($v) { return (is_int($v) || (is_string($v) && preg_match('/^-?\d+(\.\d+)?$/', trim($v))) || is_float($v)) ? (int)$v : null; }
function new_id() {
    $a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    $b = random_bytes(20);
    $s = $a[ord($b[0]) % 52];
    for ($i = 1; $i < 20; $i++) $s .= $a[ord($b[$i]) % 62];
    return $s;
}
function rows($col, $filter = null) {
    $out = array();
    foreach (Db::all($col) as $id => $doc) {
        $r = array_merge(array('id' => (string)$id), $doc);
        if ($filter === null || call_user_func($filter, $r)) $out[] = $r;
    }
    return $out;
}
function sort_by(&$list, $field, $dir = 1) {
    usort($list, function ($a, $b) use ($field, $dir) {
        $x = isset($a[$field]) ? $a[$field] : 0; $y = isset($b[$field]) ? $b[$field] : 0;
        return ($x <=> $y) * $dir;
    });
}
function meta_get($k, $d = null) { $m = Db::get('meta', 'main'); return ($m && array_key_exists($k, $m)) ? $m[$k] : $d; }
function meta_set($k, $v) { $m = Db::get('meta', 'main'); if (!$m) $m = array(); $m[$k] = $v; Db::put('meta', 'main', $m); }
function webhook_key() {
    global $CONFIG;
    if (!empty($CONFIG['webhook_key'])) return (string)$CONFIG['webhook_key'];
    $k = meta_get('webhookKey');
    if (!$k) { $k = bin2hex(random_bytes(18)); meta_set('webhookKey', $k); }
    return $k;
}
function admin_pin() { global $CONFIG; return (string)(isset($CONFIG['admin_pin']) ? $CONFIG['admin_pin'] : '2626'); }
function client_ip() {
    global $CONFIG;
    if (!empty($CONFIG['trust_proxy'])) {
        if (!empty($_SERVER['HTTP_CF_CONNECTING_IP'])) return $_SERVER['HTTP_CF_CONNECTING_IP'];
        if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) return trim(explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'])[0]);
    }
    return isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : 'unknown';
}
function is_https() { return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https'); }

/* ---------- rate limit ---------- */
function rate_limit($key, $max, $windowMs) {
    $t = now_ms();
    $h = Db::get('rl', $key);
    if (!$h || $h['reset'] < $t) $h = array('n' => 0, 'reset' => $t + $windowMs);
    $h['n']++;
    Db::put('rl', $key, $h);
    if ($h['n'] > $max) { Db::flush(); fail(429, 'rate_limited', 'Too many attempts. Please try again later.'); }
}

/* ---------- sessions ---------- */
function set_cookie($name, $value, $ttl) {
    setcookie($name, $value, array('expires' => $ttl > 0 ? time() + $ttl : time() - 3600, 'path' => '/', 'httponly' => true, 'samesite' => ($name === 'sid' && is_https()) ? 'None' : 'Lax', 'secure' => is_https()));
}
function create_session($cookie, $extra) {
    $token = bin2hex(random_bytes(32));
    $extra['exp'] = now_ms() + 30 * 86400000;
    foreach (Db::all('sessions') as $k => $s) if (isset($s['exp']) && $s['exp'] < now_ms()) Db::del('sessions', $k);
    Db::put('sessions', hash('sha256', $token), $extra);
    set_cookie($cookie, $token, 30 * 86400);
}
function read_session($cookie) {
    if (empty($_COOKIE[$cookie])) return null;
    $k = hash('sha256', (string)$_COOKIE[$cookie]);
    $s = Db::get('sessions', $k);
    if (!$s) return null;
    if ($s['exp'] < now_ms()) { Db::del('sessions', $k); return null; }
    return $s;
}
function destroy_session($cookie) {
    if (!empty($_COOKIE[$cookie])) Db::del('sessions', hash('sha256', (string)$_COOKIE[$cookie]));
    set_cookie($cookie, '', 0);
}
function session_user() {
    $s = read_session('sid');
    if (!$s || empty($s['userId']) || empty($s['tg'])) return null;   // শুধু টেলিগ্রাম সেশন
    $u = Db::get('users', $s['userId']);
    return $u ? array_merge(array('id' => $s['userId']), $u) : null;
}
function require_user() { $u = session_user(); if (!$u) fail(401, 'auth', 'Please login first.'); return $u; }
function is_admin($u) { global $CONFIG; return $u && !empty($u['telegramId']) && (string)$u['telegramId'] === (string)$CONFIG['admin_id']; }
function require_admin() { if (!is_admin(session_user())) fail(401, 'auth', 'Admin only.'); }

/* ---------- work that runs after the response was sent ---------- */
class After { static $jobs = array(); }
function http_post_json($url, $payload, $timeout = 15) {
    $body = json_encode($payload);
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, array(CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => array('Content-Type: application/json'),
            CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 8));
        curl_exec($ch); curl_close($ch);
    } else {
        $ctx = stream_context_create(array('http' => array('method' => 'POST', 'header' => "Content-Type: application/json\r\n", 'content' => $body, 'timeout' => $timeout, 'ignore_errors' => true)));
        @file_get_contents($url, false, $ctx);
    }
}

function http_get_json($url, $timeout = 10) {
    $res = false;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, array(CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 6));
        $res = curl_exec($ch); curl_close($ch);
    } else {
        $ctx = stream_context_create(array('http' => array('timeout' => $timeout, 'ignore_errors' => true)));
        $res = @file_get_contents($url, false, $ctx);
    }
    $j = ($res === false) ? null : json_decode($res, true);
    return is_array($j) ? $j : null;
}
function site_name() { global $CONFIG; return trim((string)(isset($CONFIG['site_name']) ? $CONFIG['site_name'] : '')); }
function google_client_id() { global $CONFIG; return trim((string)(isset($CONFIG['google_client_id']) ? $CONFIG['google_client_id'] : '')); }
