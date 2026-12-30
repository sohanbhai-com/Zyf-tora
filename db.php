<?php
define('ADMIN_PASSWORD', (string)getenv('ADMIN_PASSWORD'));   // Render > Environment এ সেট করুন

$dir = getenv('DATA_DIR') ?: __DIR__ . '/data';
if (!is_dir($dir)) { mkdir($dir, 0755, true); file_put_contents("$dir/.htaccess", "Require all denied\n"); }
$db = new PDO("sqlite:$dir/games.sqlite");
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
$db->exec('PRAGMA foreign_keys = ON');
$db->exec('CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS games(id INTEGER PRIMARY KEY, name TEXT NOT NULL, cat INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE, img TEXT NOT NULL, link TEXT NOT NULL)');

function run($sql, $args = []) { global $db; $s = $db->prepare($sql); $s->execute($args); return $s; }
function e($v) { return htmlspecialchars((string)$v, ENT_QUOTES, 'UTF-8'); }
