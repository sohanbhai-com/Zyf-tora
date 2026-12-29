<?php
/* গেমের লিংকের নাম ও স্লট (app.js-এর gameSlug এর সাথে মিল রেখে) */
function game_slug($name) {
    $name = function_exists('mb_strtolower') ? mb_strtolower((string)$name, 'UTF-8') : strtolower((string)$name);
    $name = (string)preg_replace('/[\x{FE00}-\x{FE0F}\x{200D}]/u', '', $name);
    $slug = trim((string)preg_replace('/[^\p{L}\p{M}\p{N}]+/u', '-', $name), '-');
    return $slug !== '' ? $slug : 'game';
}
function game_name_from_url($slug, $slot) {
    $slug = game_slug(rawurldecode($slug));
    $list = array_values(rows('services'));
    if (isset($list[$slot - 1]) && game_slug($list[$slot - 1]['name']) === $slug) return trim($list[$slot - 1]['name']);
    foreach ($list as $s) if (game_slug($s['name']) === $slug) return trim($s['name']);
    return '';
}
