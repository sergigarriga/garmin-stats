#!/usr/bin/env bash
# Despliega la web privada en AWS (cuenta personal, perfil `default`) con un único stack.
# Uso: infra/deploy.sh            (idempotente: se puede relanzar para actualizar)
# Todo corre en AWS: la Lambda de sincronización (cada hora) descarga de Garmin y publica la web.
set -euo pipefail
cd "$(dirname "$0")/.."
export AWS_PROFILE=${AWS_PROFILE:-default} AWS_REGION=${AWS_REGION:-eu-west-1} AWS_PAGER=""
STACK=garmin-stats
# Datos personales (email del dueño y cuenta de AWS esperada) en un archivo local, fuera del repositorio:
#   ~/.config/garmin/deploy.env  con  OWNER_EMAIL=tu@gmail.com  y  AWS_ACCOUNT_ID=123456789012
#   (y CATALOG_POSTCODE=<código postal> para los precios de la lista de la compra)
CONF=~/.config/garmin/deploy.env
[ -f "$CONF" ] || { echo "Falta $CONF (OWNER_EMAIL y AWS_ACCOUNT_ID)." >&2; exit 1; }
# shellcheck disable=SC1090
. "$CONF"
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
[ "$ACCOUNT" = "$AWS_ACCOUNT_ID" ] || { echo "Cuenta inesperada ($ACCOUNT): no es la de $CONF." >&2; exit 1; }
ARTIFACTS="garmin-stats-artifacts-$ACCOUNT"
SECRETS=~/.config/garmin/aws-secrets.json
EMAIL=$OWNER_EMAIL

# 1) Secretos propios (se crean una vez y se reutilizan)
if [ ! -f "$SECRETS" ]; then
  umask 077
  python3 -c "import json,secrets; print(json.dumps({'session': secrets.token_hex(32), 'origin': secrets.token_hex(32)}))" > "$SECRETS"
fi
SESSION=$(python3 -c "import json; print(json.load(open('$SECRETS'))['session'])")
ORIGIN=$(python3 -c "import json; print(json.load(open('$SECRETS'))['origin'])")

# 2) Clave de Anthropic en SSM (SecureString), sin mostrarla. Las de Garmin las pone cada persona desde la web.
aws ssm put-parameter --name /garmin-stats/anthropic-key --type SecureString --overwrite \
  --value "file://$HOME/.config/anthropic/garmin-stats-key" >/dev/null
# Cliente OAuth de Google, si ya está guardado en local. Acepta el JSON tal cual lo descarga Google
# ({"web": {"client_id", "client_secret", ...}}) o uno simple {"client_id", "client_secret"}.
GJSON=~/.config/garmin/google-oauth.json
if [ -f "$GJSON" ]; then
  chmod 600 "$GJSON"
  gfield() { python3 -c "import json,sys; d=json.load(open(sys.argv[1])); d=d.get('web', d); print(d[sys.argv[2]], end='')" "$GJSON" "$1"; }
  aws ssm put-parameter --name /garmin-stats/google-client-id --type String --overwrite --value "$(gfield client_id)" >/dev/null
  umask 077; gfield client_secret > /tmp/.gs-gsec
  aws ssm put-parameter --name /garmin-stats/google-client-secret --type SecureString --overwrite --value file:///tmp/.gs-gsec >/dev/null
  rm -f /tmp/.gs-gsec
  echo "Cliente OAuth de Google guardado en SSM."
fi

# Stripe (pagos), si ya está configurado en local: {"secret", "webhook", "prices": {"monthly", "yearly", "founder"}}.
# Lo crea tools/stripe_setup.py. Sin el archivo, la app funciona igual y los pagos salen como «muy pronto».
SJSON=~/.config/garmin/stripe.json
if [ -f "$SJSON" ]; then
  chmod 600 "$SJSON"
  aws ssm put-parameter --name /garmin-stats/stripe --type SecureString --overwrite --value "file://$SJSON" >/dev/null
  echo "Configuración de Stripe guardada en SSM."
fi

# Claves VAPID para las notificaciones push (se crean una vez)
VAPID=~/.config/garmin/vapid.json
if [ ! -f "$VAPID" ]; then
  umask 077
  uv run --quiet --no-project --with cryptography python - "$VAPID" <<'PY'
import base64, json, sys
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
k = ec.generate_private_key(ec.SECP256R1())
b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
der = k.private_bytes(serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
pub = k.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
json.dump({"private": b64(der), "public": b64(pub)}, open(sys.argv[1], "w"))
PY
fi
VAPID_PUBLIC=$(python3 -c "import json; print(json.load(open('$VAPID'))['public'])")
python3 -c "import json; print(json.load(open('$VAPID'))['private'], end='')" > /tmp/.gs-vapid && chmod 600 /tmp/.gs-vapid
aws ssm put-parameter --name /garmin-stats/vapid-private --type SecureString --overwrite --value file:///tmp/.gs-vapid >/dev/null
rm -f /tmp/.gs-vapid

# 3) Bucket de artefactos (código de las Lambda)
if ! aws s3api head-bucket --bucket "$ARTIFACTS" 2>/dev/null; then
  aws s3api create-bucket --bucket "$ARTIFACTS" --create-bucket-configuration LocationConstraint="$AWS_REGION" >/dev/null
  aws s3api put-public-access-block --bucket "$ARTIFACTS" \
    --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
fi

# 4) Paquete de la API: dependencias para Lambda (Linux x86_64, Python 3.12) + código del proyecto
rm -rf infra/build && mkdir -p infra/build/api
uv pip install --quiet --target infra/build/api --python-version 3.12 --python-platform x86_64-manylinux_2_28 \
  --only-binary :all: "anthropic>=2.3" "pydantic>=2" "garmin-connect-personal-api-python>=1.0"
cp -r src/garmin_stats infra/build/api/ && find infra/build/api -name __pycache__ -prune -exec rm -rf {} +
cp infra/lambda/api/handler.py infra/lambda/catalog/catalog_job.py infra/build/api/
# Código ya compilado: la Lambda no puede guardarlo y lo compilaría entero en cada arranque (la primera petición tardaba 17 s).
# `unchecked-hash` porque el zip cambia las fechas de los archivos. Tiene que ser la misma versión de Python que la Lambda.
uv run --quiet --no-project --python 3.12 python -m compileall -q -j 0 --invalidation-mode unchecked-hash infra/build/api
# Paquete de la sincronización: todas las dependencias del proyecto (pandas, fitdecode, cliente de Garmin...)
mkdir -p infra/build/sync
# Binarios para Linux siempre que existan; los paquetes de Python puro sin binario (http-ece) se compilan.
uv pip install --quiet --target infra/build/sync --python-version 3.12 --python-platform x86_64-manylinux_2_28 \
  --only-binary pandas --only-binary numpy --only-binary pydantic-core --only-binary cryptography --only-binary cffi \
  "anthropic>=2.3" "pydantic>=2" "pandas>=2.3" "fitdecode>=0.10" "garmin-connect-personal-api-python>=1.0" \
  "pywebpush>=2"
cp -r src/garmin_stats infra/build/sync/ && cp infra/lambda/sync/handler.py infra/lambda/sync/notify.py infra/build/sync/
find infra/build/sync \( -name __pycache__ -o -name tests \) -prune -exec rm -rf {} + 2>/dev/null || true
echo "Tamaño del paquete de sincronización: $(du -sh infra/build/sync | cut -f1)"
cp infra/stack.yaml infra/build/stack.yaml && cp -r infra/lambda infra/build/lambda

# 5) Relevo privado de token de Garmin en us-east-1 (por si el nodo europeo de Garmin devuelve HTTP 500) y stack principal
aws cloudformation deploy --region us-east-1 --stack-name garmin-stats-token-us --template-file infra/token_us.yaml \
  --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset
aws cloudformation package --template-file infra/build/stack.yaml --s3-bucket "$ARTIFACTS" --s3-prefix lambda \
  --output-template-file infra/build/packaged.yaml >/dev/null
# Dominio público (para la vuelta de Google Health). Sale de la distribución ya creada; con dominio propio, PUBLIC_HOST
# en deploy.env. La primera vez que se crea el stack aún no existe: Google Health se activa al volver a desplegar.
if [ -z "${PUBLIC_HOST:-}" ]; then
  PUBLIC_HOST=$(aws cloudformation describe-stacks --stack-name "$STACK" \
    --query "Stacks[0].Outputs[?OutputKey=='Url'].OutputValue" --output text 2>/dev/null || true)
  PUBLIC_HOST=${PUBLIC_HOST#https://}
  if [ "$PUBLIC_HOST" = "None" ]; then PUBLIC_HOST=""; fi
fi
aws cloudformation deploy --stack-name "$STACK" --template-file infra/build/packaged.yaml \
  --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset \
  --parameter-overrides AllowedEmails="$EMAIL" BudgetEmail="$EMAIL" SessionSecret="$SESSION" OriginSecret="$ORIGIN" VapidPublicKey="$VAPID_PUBLIC" \
  CatalogPostcode="${CATALOG_POSTCODE:-}" PublicHost="$(printf '%s' "$PUBLIC_HOST" | tr '[:upper:]' '[:lower:]')"
[ -n "$PUBLIC_HOST" ] || echo "Aviso: sin dominio público todavía; vuelve a lanzar deploy.sh para activar Google Health."

out() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
BUCKET=$(out Bucket); URL=$(out Url)

# 6) Si hay una versión nueva de la web compilada (web → site/index.html), se publica. Los datos (data.js,
#    detalles, estado) solo los escribe la Lambda de sincronización: nunca se suben desde el PC.
if [ -f site/index.html ]; then
  # Primero los archivos de la app y después la página que los pide. Los de versiones anteriores NO se borran: quien tenga la
  # app abierta con la versión vieja aún los necesita (son 2 MB por versión).
  # El código sube ya comprimido al máximo (web/tools/comprimir.mjs); letras e imágenes, tal cual.
  FOREVER="public,max-age=31536000,immutable"
  node web/tools/comprimir.mjs site/assets infra/build/assets
  for kind in "js text/javascript" "css text/css"; do
    aws s3 sync infra/build/assets "s3://$BUCKET/site/assets/" --exclude "*" --include "*.${kind% *}" --content-encoding br \
      --content-type "${kind#* }; charset=utf-8" --cache-control "$FOREVER" --only-show-errors
  done
  aws s3 sync site/assets "s3://$BUCKET/site/assets/" --exclude "*.js" --exclude "*.css" --cache-control "$FOREVER" --only-show-errors
  aws s3 cp site/index.html "s3://$BUCKET/site/index.html" --content-type "text/html; charset=utf-8" \
    --cache-control no-cache --only-show-errors
  # Archivos de la app instalable (manifiesto, service worker, iconos)
  [ -f site/manifest.webmanifest ] && aws s3 cp site/manifest.webmanifest "s3://$BUCKET/site/manifest.webmanifest" \
    --content-type application/manifest+json --cache-control no-cache --only-show-errors
  [ -f site/sw.js ] && aws s3 cp site/sw.js "s3://$BUCKET/site/sw.js" --content-type "text/javascript; charset=utf-8" \
    --cache-control no-cache --only-show-errors
  [ -d site/fonts ] && aws s3 sync site/fonts "s3://$BUCKET/site/fonts/" --cache-control "public,max-age=31536000,immutable" --only-show-errors
  [ -d site/icons ] && aws s3 sync site/icons "s3://$BUCKET/site/icons/" --cache-control "max-age=604800" --only-show-errors
fi
# Portada pública, robots.txt y sitemap.xml (sin sesión). La dirección de la web sale de $URL: con dominio propio no hay que
# tocar nada aquí. La portada lleva la marca `x-amz-meta-portada` para que sw.js no la guarde como si fuera la app.
publish() { sed "s#https://d2jb2cg1ggfsam.cloudfront.net#https://${PUBLIC_HOST:-d2jb2cg1ggfsam.cloudfront.net}#g" "web/public/$1" \
  | aws s3 cp - "s3://$BUCKET/site/$1" --content-type "$2; charset=utf-8" --cache-control "$3" "${@:4}" --only-show-errors; }
publish landing.html text/html "public,max-age=0,must-revalidate" --metadata portada=1
publish robots.txt text/plain "public,max-age=3600"
publish sitemap.xml application/xml "public,max-age=3600"
# Icono de la pantalla de inicio en las rutas estándar (el iPhone las pide por su cuenta)
for f in apple-touch-icon.png apple-touch-icon-precomposed.png favicon.ico; do
  aws s3 cp web/public/icons/apple-touch-icon.png "s3://$BUCKET/site/$f" --content-type image/png \
    --cache-control "max-age=604800" --only-show-errors
done
# La sincronización vuelve a escribir data.js de cada persona con el id de la web nueva (así se recarga sola)
aws lambda invoke --function-name garmin-stats-sync --invocation-type Event --cli-binary-format raw-in-base64-out \
  --payload '{"force": true}' /dev/null >/dev/null
echo "Web publicada; la sincronización actualiza los datos en ~30 s."
echo
echo "Web:              $URL"
echo "Redirección OAuth: $(out GoogleRedirectUri)"
