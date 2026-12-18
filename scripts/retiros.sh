#!/usr/bin/env bash
# =====================================================================
# Propi · retiros de meseros
#
#   bash scripts/retiros.sh                     Ver retiros pendientes
#   bash scripts/retiros.sh csv                 Descargar retiros.csv (para pagos masivos en tu banco/Nequi)
#   bash scripts/retiros.sh pagar ID [ID...]    Marcar como pagados (le llega notificación al mesero)
#   bash scripts/retiros.sh rechazar ID "motivo"  Rechazar (el dinero vuelve a su saldo)
#
# Usa ADMIN_KEY de supabase/.env y el proyecto vinculado con scripts/configurar.sh.
# =====================================================================
set -euo pipefail
cd "$(dirname "$0")/.."

REF=$(cat supabase/.temp/project-ref 2>/dev/null || true)
KEY=$(grep -E '^ADMIN_KEY=' supabase/.env 2>/dev/null | cut -d= -f2- || true)
if [ -z "$REF" ] || [ -z "$KEY" ]; then
  echo "Primero corre: bash scripts/configurar.sh" >&2
  exit 1
fi
URL="https://$REF.supabase.co/functions/v1/admin-retiros"

json_ids() { local out="" id; for id in "$@"; do out+="\"$id\","; done; echo "[${out%,}]"; }

case "${1:-ver}" in
  ver)
    curl -sS -H "x-admin-key: $KEY" "$URL" | (command -v jq >/dev/null && jq . || cat) ;;
  csv)
    curl -sS -H "x-admin-key: $KEY" "$URL?formato=csv" -o retiros.csv
    echo "Guardado en retiros.csv" ;;
  pagar)
    shift; [ $# -gt 0 ] || { echo "Indica uno o más IDs" >&2; exit 1; }
    curl -sS -X POST -H "x-admin-key: $KEY" -H 'Content-Type: application/json' \
      -d "{\"accion\":\"pagado\",\"ids\":$(json_ids "$@")}" "$URL"; echo ;;
  rechazar)
    shift; [ $# -ge 1 ] || { echo "Uso: rechazar ID \"motivo\"" >&2; exit 1; }
    ID="$1"; MOTIVO="${2:-Revisa los datos de tu cuenta.}"
    MOTIVO_JSON=$(printf '%s' "$MOTIVO" | sed 's/\\/\\\\/g; s/"/\\"/g')
    curl -sS -X POST -H "x-admin-key: $KEY" -H 'Content-Type: application/json' \
      -d "{\"accion\":\"rechazado\",\"ids\":$(json_ids "$ID"),\"nota\":\"$MOTIVO_JSON\"}" "$URL"; echo ;;
  *)
    sed -n '2,12p' "$0" ;;
esac
