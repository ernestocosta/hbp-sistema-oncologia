#!/bin/sh
set -e

echo "[entrypoint] Aguardando PostgreSQL em ${DB_HOST}:${DB_PORT}..."
i=0
until node -e "
const c=new (require('pg').Client)({host:process.env.DB_HOST,port:+process.env.DB_PORT,user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME});
c.connect().then(()=>c.end()).then(()=>process.exit(0)).catch(()=>process.exit(1));
" 2>/dev/null; do
  i=$((i+1))
  if [ $i -ge 60 ]; then
    echo "[entrypoint] PostgreSQL não respondeu após 60 tentativas. Abortando."
    exit 1
  fi
  echo "[entrypoint] Postgres não pronto ainda (tentativa $i)... aguardando 2s"
  sleep 2
done
echo "[entrypoint] PostgreSQL OK."

echo "[entrypoint] Executando migrations..."
npx knex --knexfile dist/db/knexfile.js migrate:latest

echo "[entrypoint] Executando seeds (idempotentes)..."
npx knex --knexfile dist/db/knexfile.js seed:run

echo "[entrypoint] Iniciando backend..."
exec "$@"
