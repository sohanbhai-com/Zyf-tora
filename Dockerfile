FROM php:8.2-apache

RUN a2enmod rewrite \
 && sed -ri 's/AllowOverride None/AllowOverride All/g' /etc/apache2/apache2.conf \
 && printf 'memory_limit=256M\npost_max_size=32M\ndisplay_errors=Off\nlog_errors=On\n' > /usr/local/etc/php/conf.d/app.ini \
 && printf '<IfModule mpm_prefork_module>\nStartServers 2\nMinSpareServers 2\nMaxSpareServers 5\nMaxRequestWorkers 20\n</IfModule>\n' > /etc/apache2/conf-available/small.conf \
 && a2enconf small

COPY . /var/www/html/

# প্রাথমিক ডাটা ও সেটআপ ফাইল ওয়েব ফোল্ডারের বাইরে রাখা
RUN mkdir -p /opt/seed \
 && cd /var/www/html \
 && mv db_services.php db_settings.php /opt/seed/ \
 && mv start.sh /usr/local/bin/start.sh \
 && rm -f Dockerfile render.yaml README.md .gitignore .dockerignore

ENV DATA_DIR=/var/data
CMD ["sh", "/usr/local/bin/start.sh"]
