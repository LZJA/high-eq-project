#!/usr/bin/env bash
set -euo pipefail

ZONE="higheq.top"
ENV_FILE="/opt/high-eq-project/high-eq-backend/.env.production"
ALIYUN_CLI="/usr/local/bin/aliyun"

read_env_value() {
    awk -F= -v key="$1" '$1 == key { sub(/^[^=]*=/, ""); print; exit }' "$ENV_FILE"
}

if [[ -z "${CERTBOT_DOMAIN:-}" || -z "${CERTBOT_VALIDATION:-}" ]]; then
    echo "Certbot DNS hook variables are missing" >&2
    exit 1
fi

access_key_id="$(read_env_value ALIYUN_OSS_ACCESS_KEY_ID)"
access_key_secret="$(read_env_value ALIYUN_OSS_ACCESS_KEY_SECRET)"

if [[ -z "$access_key_id" || -z "$access_key_secret" ]]; then
    echo "Aliyun credentials are missing from production environment" >&2
    exit 1
fi

if [[ "$CERTBOT_DOMAIN" == *."$ZONE" ]]; then
    relative_domain="${CERTBOT_DOMAIN%.$ZONE}"
    rr="_acme-challenge.$relative_domain"
else
    rr="_acme-challenge"
fi

response="$($ALIYUN_CLI --region cn-hangzhou alidns AddDomainRecord \
    --DomainName "$ZONE" \
    --RR "$rr" \
    --Type TXT \
    --Value "$CERTBOT_VALIDATION" \
    --Line default \
    --access-key-id "$access_key_id" \
    --access-key-secret "$access_key_secret" 2>&1)" || {
    echo "Failed to create the ACME DNS record" >&2
    exit 1
}

record_id="$(printf '%s\n' "$response" | sed -n 's/.*"RecordId"[[:space:]]*:[[:space:]]*"\{0,1\}\([0-9][0-9]*\)"\{0,1\}.*/\1/p' | tail -1)"
if [[ ! "$record_id" =~ ^[0-9]+$ ]]; then
    echo "Aliyun DNS did not return a record ID" >&2
    exit 1
fi

fqdn="$rr.$ZONE"
for _ in $(seq 1 30); do
    if command -v dig >/dev/null 2>&1; then
        values="$(dig +short TXT "$fqdn" @8.8.8.8 2>/dev/null | tr -d '"')"
        if printf '%s\n' "$values" | grep -Fqx "$CERTBOT_VALIDATION"; then
            echo "$record_id"
            exit 0
        fi
    fi
    sleep 2
done

# Let the public resolvers converge even when dig is unavailable locally.
sleep 10
echo "$record_id"
