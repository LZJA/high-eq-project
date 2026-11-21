#!/usr/bin/env python3
"""Deploy a renewed Certbot certificate to the OSS custom domain."""

import os
import sys
from pathlib import Path

sys.path.insert(0, "/opt/high-eq-certbot/lib")

import oss2


ENV_FILE = Path("/opt/high-eq-project/high-eq-backend/.env.production")
DOMAIN = "image.higheq.top"


def load_env(path):
    values = {}
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key] = value.strip().strip("\"").strip("'")
    return values


def main():
    values = load_env(ENV_FILE)
    access_key_id = values["ALIYUN_OSS_ACCESS_KEY_ID"]
    access_key_secret = values["ALIYUN_OSS_ACCESS_KEY_SECRET"]
    endpoint = values.get("ALIYUN_OSS_ENDPOINT", "https://oss-cn-hangzhou.aliyuncs.com")
    bucket_name = values["ALIYUN_OSS_BUCKET_NAME"]
    lineage = Path(os.environ.get("RENEWED_LINEAGE", sys.argv[1] if len(sys.argv) > 1 else ""))

    certificate = (lineage / "fullchain.pem").read_text()
    private_key = (lineage / "privkey.pem").read_text()

    auth = oss2.Auth(access_key_id, access_key_secret)
    bucket = oss2.Bucket(auth, endpoint, bucket_name)
    cert_info = oss2.models.CertInfo(
        certificate=certificate,
        private_key=private_key,
        force=True,
    )
    request = oss2.models.PutBucketCnameRequest(DOMAIN, cert_info)
    result = bucket.put_bucket_cname(request)
    if result.status != 200:
        raise RuntimeError("OSS certificate deployment returned HTTP %s" % result.status)

    print("Deployed renewed certificate to OSS for %s" % DOMAIN)


if __name__ == "__main__":
    main()
