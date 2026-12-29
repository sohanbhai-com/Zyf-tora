<?php
// GitHub-এ কোনো টোকেন রাখবেন না; Render > Environment-এ বসান
return array(
    'site_name'          => getenv('SITE_NAME') ?: 'ZYF TORA',
    'admin_id'           => getenv('ADMIN_ID') ?: '8018198271',   // অ্যাডমিনের টেলিগ্রাম user ID
    'telegram_bot_token' => getenv('TELEGRAM_BOT_TOKEN') ?: '',
    'monetag_zone_id'    => getenv('MONETAG_ZONE_ID') ?: '',
    'webhook_key'        => getenv('WEBHOOK_KEY') ?: '',
    'trust_proxy'        => true,   // Render প্রক্সির পেছনে আসল IP পেতে
    'google_client_id'   => getenv('GOOGLE_CLIENT_ID') ?: '',
);
