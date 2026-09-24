# Contexte de build : racine du dépôt (pour inclure shared/)

# 1) Dépendances PHP
FROM composer:2 AS vendor
WORKDIR /app
COPY api/composer.json api/composer.lock ./
RUN composer install --no-dev --no-interaction --no-scripts --no-autoloader --prefer-dist --ignore-platform-reqs

# 2) Image d'exécution
FROM php:8.4-cli-bookworm
RUN docker-php-ext-install pdo_mysql
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app/api
COPY --from=vendor /app/vendor ./vendor
COPY api/ ./
COPY shared/ /app/shared/
RUN composer dump-autoload --optimize --no-dev --no-scripts \
 && php artisan package:discover \
 && mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
 && chmod +x docker/entrypoint.sh

ENV TAXIWATCH_SHARED_DIR=/app/shared \
    PHP_CLI_SERVER_WORKERS=8

EXPOSE 8000
ENTRYPOINT ["docker/entrypoint.sh"]
CMD ["serve"]
