#!/bin/sh
set -e
PORT="${PORT:-10000}"
DATA_DIR="${DATA_DIR:-/var/data}"

# Render যে পোর্ট দেয় Apache সেটাতেই চলবে
sed -i "s/^Listen .*/Listen $PORT/" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:[0-9]*>/<VirtualHost *:$PORT>/" /etc/apache2/sites-available/000-default.conf

mkdir -p "$DATA_DIR"
# শুধু প্রথমবার কপি হবে, পরে অ্যাডমিনের পরিবর্তন মুছবে না
for f in db_services.php db_settings.php; do
    [ -f "$DATA_DIR/$f" ] || cp "/opt/seed/$f" "$DATA_DIR/$f"
done
chown -R www-data:www-data "$DATA_DIR"

exec apache2-foreground
