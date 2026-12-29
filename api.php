<?php
define('APP', 1);
require __DIR__ . '/core.php';
require __DIR__ . '/routes.php';
require __DIR__ . '/coins.php';
require __DIR__ . '/pay.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond($status, $data) {
    http_response_code($status);
    Db::flush();
    Db::unlock();
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR);
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request(); else { @ob_flush(); flush(); }
    foreach (After::$jobs as $job) { try { $job(); } catch (Exception $e) {} }
    exit;
}

try {
    $method = $_SERVER['REQUEST_METHOD'];
    $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    $path = rtrim(preg_replace('#/{2,}#', '/', $path), '/');
    if (strpos($path, '/api/index.php') === 0) fail(404, 'not_found', 'Not found.');

    $body = array(); $ctype = isset($_SERVER['CONTENT_TYPE']) ? $_SERVER['CONTENT_TYPE'] : (isset($_SERVER['HTTP_CONTENT_TYPE']) ? $_SERVER['HTTP_CONTENT_TYPE'] : '');
    $isWebhook = strpos($path, '/api/webhook/') === 0;
    if ($method === 'POST' || $method === 'PUT' || $method === 'DELETE') {
        $raw = file_get_contents('php://input');
        if ($raw !== '' && $raw !== false) {
            if (stripos($ctype, 'application/json') !== false) {
                $body = json_decode($raw, true);
                if (!is_array($body)) fail(400, 'invalid', 'Invalid JSON.');
            } else if ($isWebhook && stripos($ctype, 'application/x-www-form-urlencoded') !== false) parse_str($raw, $body);
            else fail(415, 'invalid', 'Unsupported content type.');
        } else if (!$isWebhook && stripos($ctype, 'application/json') === false && $method !== 'DELETE') {
            fail(415, 'invalid', 'Unsupported content type.');   // simple CSRF protection
        }
    }

    Db::lock();
    sweep();
    foreach (R::$routes as $r) {
        if ($r[0] !== $method) continue;
        if (preg_match($r[1], $path, $m)) {
            $params = array();
            foreach ($m as $k => $v) if (is_string($k)) $params[$k] = urldecode($v);
            $ctx = array('params' => $params, 'query' => $_GET, 'body' => $body, 'ip' => client_ip());
            respond(200, call_user_func($r[2], $ctx));
        }
    }
    fail(404, 'not_found', 'Not found.');
} catch (HttpError $e) {
    respond($e->status, array('error' => $e->getMessage(), 'code' => $e->errCode));
} catch (Throwable $e) {
    error_log('API: ' . $e->getMessage());
    respond(500, array('error' => 'Server error.', 'code' => 'server'));
}
