#!/bin/sh
set -e
PORT="${PORT:-10000}"
DATA_DIR="${DATA_DIR:-/var/www/html/data}"
sed -i "s/^Listen .*/Listen $PORT/" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:.*>/<VirtualHost *:$PORT>/" /etc/apache2/sites-available/000-default.conf
mkdir -p "$DATA_DIR"
echo "Require all denied" > "$DATA_DIR/.htaccess"
# persistent disk: keep uploaded images inside DATA_DIR too
if [ "$DATA_DIR" != "/var/www/html/data" ]; then
  mkdir -p "$DATA_DIR/uploads"
  rm -rf /var/www/html/uploads
  ln -s "$DATA_DIR/uploads" /var/www/html/uploads
  rm "$DATA_DIR/.htaccess"
else
  mkdir -p /var/www/html/uploads
fi
chown -R www-data:www-data "$DATA_DIR" /var/www/html/uploads
php /var/www/html/uptimerobot.php &
exec apache2-foreground
