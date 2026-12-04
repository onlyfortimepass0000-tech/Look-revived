#!/usr/bin/env bash
# Deploy the app + API to Cloudflare Workers (D1 database "look-revived").
#   CF_ACCOUNT=<account id> D1_ID=<database uuid> ./deploy.sh
# Needs a Cloudflare API credential in the environment (the agent proxy injects one in Claude Code sessions).
set -euo pipefail
: "${CF_ACCOUNT:?set CF_ACCOUNT}" "${D1_ID:?set D1_ID}"
NAME=${WORKER_NAME:-look-revived}
node build.mjs
API=https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT/workers/scripts/$NAME
printf '{"main_module":"worker.js","compatibility_date":"2025-01-01","bindings":[{"type":"d1","name":"DB","id":"%s"}]}' "$D1_ID" > dist/meta.json
curl -sS -X PUT "$API" -F 'metadata=@dist/meta.json;type=application/json' -F 'worker.js=@dist/worker.js;type=application/javascript+module'
echo
curl -sS -X POST "$API/subdomain" -H 'content-type: application/json' -d '{"enabled":true,"previews_enabled":false}'
echo
