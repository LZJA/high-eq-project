#!/usr/bin/env bash
set -euo pipefail

ZONE="higheq.top"
ENV_FILE="/opt/high-eq-project/high-eq-backend/.env.production"
ALIYUN_CLI="/usr/local/bin/aliyun"

read_env_value() {
    awk -F= -v key="$1" '$1 == key { sub(/^[^=]*=/, ""); print; exit }' "$ENV_FILE"
}

record_id="$(printf '%s\n' "${CERTBOT_AUTH_OUTPUT:-}" | grep -oE '[0-9]{10,}' | tail -1 || true)"
if [[ ! "$record_id" =~ ^[0-9]+$ ]]; then
    exit 0
fi

access_key_id="$(read_env_value ALIYUN_OSS_ACCESS_KEY_ID)"
access_key_secret="$(read_env_value ALIYUN_OSS_ACCESS_KEY_SECRET)"
if [[ -z "$access_key_id" || -z "$access_key_secret" ]]; then
    echo "Aliyun credentials are missing from production environment" >&2
    exit 1
fi

"$ALIYUN_CLI" --region cn-hangzhou alidns DeleteDomainRecord \
    --RecordId "$record_id" \
    --access-key-id "$access_key_id" \
    --access-key-secret "$access_key_secret" >/dev/null 2>&1 || true
