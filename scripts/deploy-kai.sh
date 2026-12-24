#!/usr/bin/env bash
set -Eeuo pipefail

ZIP_PATH="${1:-}"
RELEASE_SHA="${2:-}"

if [[ -z "$ZIP_PATH" || -z "$RELEASE_SHA" ]]; then
  echo "Usage: sudo bash deploy-kai.sh /tmp/kai-standalone-<sha>.zip <short-sha>" >&2
  exit 2
fi

APP_ROOT="/opt/kai"
RELEASE_DIR="$APP_ROOT/releases/$RELEASE_SHA"
CURRENT_LINK="$APP_ROOT/current"
NEXT_LINK="$APP_ROOT/current.next"
ROLLBACK_LINK="$APP_ROOT/current.rollback"
PREVIOUS_RELEASE="$(readlink -f "$CURRENT_LINK" 2>/dev/null || true)"

if [[ ! -s "$ZIP_PATH" ]]; then
  echo "Deployment ZIP not found: $ZIP_PATH" >&2
  exit 1
fi
if [[ -e "$RELEASE_DIR" ]]; then
  echo "Release already exists: $RELEASE_DIR" >&2
  exit 1
fi

echo "[1/7] Verify deployment archive"
unzip -t "$ZIP_PATH" | tail -n 2

echo "[2/7] Extract release"
rm -f "$NEXT_LINK" "$ROLLBACK_LINK"
mkdir -p "$RELEASE_DIR"
unzip -q "$ZIP_PATH" -d "$RELEASE_DIR"
test -f "$RELEASE_DIR/server.js"
test -d "$RELEASE_DIR/.next/static"

echo "[3/7] Set release permissions"
chown -R kai:kai "$RELEASE_DIR"
chmod -R u=rwX,g=rX,o= "$RELEASE_DIR"

echo "[4/7] Atomically switch current release"
ln -s "$RELEASE_DIR" "$NEXT_LINK"
mv -Tf "$NEXT_LINK" "$CURRENT_LINK"

echo "[5/7] Restart KAI only"
if ! systemctl restart kai; then
  echo "Service restart failed; rolling back." >&2
  if [[ -n "$PREVIOUS_RELEASE" && -d "$PREVIOUS_RELEASE" ]]; then
    ln -s "$PREVIOUS_RELEASE" "$ROLLBACK_LINK"
    mv -Tf "$ROLLBACK_LINK" "$CURRENT_LINK"
    systemctl restart kai || true
  fi
  exit 1
fi
sleep 3

echo "[6/7] Verify local and public endpoints"
if ! systemctl is-active --quiet kai || ! curl -fsS --max-time 15 http://127.0.0.1:3100 >/dev/null; then
  echo "Local health check failed; rolling back." >&2
  if [[ -n "$PREVIOUS_RELEASE" && -d "$PREVIOUS_RELEASE" ]]; then
    ln -s "$PREVIOUS_RELEASE" "$ROLLBACK_LINK"
    mv -Tf "$ROLLBACK_LINK" "$CURRENT_LINK"
    systemctl restart kai
  fi
  exit 1
fi

if ! curl -fsS --max-time 20 https://thefind.kr | grep -q "Korea AI Intelligence"; then
  echo "Public health check failed; rolling back." >&2
  if [[ -n "$PREVIOUS_RELEASE" && -d "$PREVIOUS_RELEASE" ]]; then
    ln -s "$PREVIOUS_RELEASE" "$ROLLBACK_LINK"
    mv -Tf "$ROLLBACK_LINK" "$CURRENT_LINK"
    systemctl restart kai
  fi
  exit 1
fi

echo "[7/7] Deployment complete"
echo "Current release: $(readlink -f "$CURRENT_LINK")"
echo "Local:  $(curl -sSI --max-time 10 http://127.0.0.1:3100 | head -n 1 | tr -d '\r')"
echo "Public: $(curl -sSI --max-time 15 https://thefind.kr | head -n 1 | tr -d '\r')"
