#!/usr/bin/env bash
# =====================================================================
# Propi · configuración del servidor en un solo comando
#   bash scripts/configurar.sh
#
# Antes de correrlo necesitas (ver README, sección "Puesta en marcha"):
#   - Un proyecto en supabase.com y su "Project ref"
#   - Tus llaves de Wompi (empieza con las de PRUEBAS)
# El script es seguro de repetir: si algo falla, arréglalo y vuelve a correrlo.
# =====================================================================
set -euo pipefail
cd "$(dirname "$0")/.."

verde() { printf '\033[32m%s\033[0m\n' "$*"; }
paso()  { printf '\n\033[1m▸ %s\033[0m\n' "$*"; }
pedir() { local var="$1" msg="$2" val; read -r -p "$msg: " val; printf -v "$var" '%s' "$val"; }

ENV_FILE=supabase/.env

paso "1/6  Sesión en Supabase"
npx --yes supabase@latest login

paso "2/6  Vincular el proyecto"
if [ ! -f supabase/.temp/project-ref ]; then
  pedir REF "Project ref (Supabase → Project Settings → General, ej. abcdefghijklmnop)"
  npx --yes supabase@latest link --project-ref "$REF"
  # Lo guardamos también nosotros por si la CLI cambia dónde lo deja
  [ -f supabase/.temp/project-ref ] || { mkdir -p supabase/.temp; echo "$REF" > supabase/.temp/project-ref; }
fi
REF=$(cat supabase/.temp/project-ref)
verde "Proyecto: $REF"

paso "3/6  Crear tablas y reglas de seguridad"
npx --yes supabase@latest db push

paso "4/6  Secretos de Wompi y de administración"
if [ ! -f "$ENV_FILE" ]; then
  cp supabase/.env.example "$ENV_FILE"
fi
set_secret() { # set_secret NOMBRE VALOR  → escribe en supabase/.env sin duplicar
  local k="$1" v="$2"
  if grep -q "^$k=" "$ENV_FILE"; then
    local tmp; tmp=$(mktemp)
    awk -v k="$k" -v v="$v" -F= 'BEGIN{OFS="="} $1==k{print k, v; next} {print}' "$ENV_FILE" > "$tmp" && mv "$tmp" "$ENV_FILE"
  else
    echo "$k=$v" >> "$ENV_FILE"
  fi
}
valor() { grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2-; }

for k in WOMPI_PUBLIC_KEY WOMPI_INTEGRITY_SECRET WOMPI_EVENTS_SECRET; do
  actual=$(valor "$k")
  if [ -z "$actual" ] || [[ "$actual" == *xxxxx* ]]; then
    pedir NUEVO "$k (Wompi → Desarrolladores)"
    set_secret "$k" "$NUEVO"
  fi
done
[ -n "$(valor WOMPI_REDIRECT_URL)" ] || set_secret WOMPI_REDIRECT_URL "https://propi.app/pago-listo"
[ -n "$(valor PROPI_FEE_PERCENT)" ] || set_secret PROPI_FEE_PERCENT "0"
if [ -z "$(valor ADMIN_KEY)" ]; then
  set_secret ADMIN_KEY "$(openssl rand -hex 24)"
  verde "Generé tu ADMIN_KEY (guárdala: está en $ENV_FILE)"
fi
# No subimos variables vacías (p. ej. EXPO_ACCESS_TOKEN si no lo usas)
grep -E '^[A-Z_]+=.+' "$ENV_FILE" > "$ENV_FILE.subir"
npx --yes supabase@latest secrets set --env-file "$ENV_FILE.subir"
rm -f "$ENV_FILE.subir"

paso "5/6  Desplegar funciones"
npx --yes supabase@latest functions deploy crear-propina
npx --yes supabase@latest functions deploy wompi-webhook --no-verify-jwt
npx --yes supabase@latest functions deploy admin-retiros --no-verify-jwt

paso "6/6  Archivo .env de la app"
if [ ! -f .env ]; then
  cp .env.example .env
  sed -i.bak "s#https://TU-PROYECTO.supabase.co#https://$REF.supabase.co#" .env && rm -f .env.bak
  verde "Creé .env. Falta pegar EXPO_PUBLIC_SUPABASE_ANON_KEY (Project Settings → API)."
fi

cat <<EOF

$(verde "✔ Servidor listo.")
Te falta hacer a mano (son pantallas web de cada servicio):
  1. Wompi → Desarrolladores → URL de eventos:
       https://$REF.supabase.co/functions/v1/wompi-webhook
  2. Supabase → Authentication → URL Configuration → Redirect URLs:  propi://auth
  3. Supabase → Authentication → Providers → Google (Client ID y Secret de Google Cloud)
  4. Supabase → Authentication → Email Templates → Magic Link: incluye {{ .Token }}
  5. Supabase → Database → Extensions: activa pg_cron y ejecuta en el SQL Editor:
       select cron.schedule('limpiar-turnos', '*/5 * * * *', 'select public.cleanup_stale_shifts()');
  6. En .env: EXPO_PUBLIC_SUPABASE_ANON_KEY, llaves de Google Maps y EAS_PROJECT_ID (npx eas-cli init)
EOF
