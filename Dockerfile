FROM php:8.3-apache
COPY . /var/www/html/
COPY start.sh /usr/local/bin/start.sh
RUN chmod +x /usr/local/bin/start.sh && rm /var/www/html/start.sh && echo "ServerName localhost" >> /etc/apache2/apache2.conf
CMD ["start.sh"]
