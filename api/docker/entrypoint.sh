#!/bin/sh
set -e

case "$1" in
  serve)
    # Attend MySQL puis prépare la base (migrations + 2 semaines de données si vide)
    until php artisan taxiwatch:bootstrap; do
      echo "Base de données indisponible, nouvel essai dans 3 s…"
      sleep 3
    done
    exec php artisan serve --host=0.0.0.0 --port=8000
    ;;
  scheduler)
    # Détection des boîtiers silencieux chaque minute
    exec php artisan schedule:work
    ;;
  *)
    exec "$@"
    ;;
esac
