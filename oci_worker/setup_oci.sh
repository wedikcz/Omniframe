#!/usr/bin/env bash
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/opt/nexus-worker}"
APP_USER="${APP_USER:-nexus}"
PYTHON_BIN="${PYTHON_BIN:-python3}"
SWAP_GB="${SWAP_GB:-4}"

if [[ "${EUID}" -ne 0 ]]; then echo 'Run this script with sudo/root.' >&2; exit 1; fi
. /etc/os-release
if [[ "${ID:-}" != ubuntu ]]; then echo 'This setup supports Ubuntu 22.04+.' >&2; exit 1; fi
if [[ "${VERSION_ID%%.*}" -lt 22 ]]; then echo 'Ubuntu 22.04 or newer is required.' >&2; exit 1; fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends python3 python3-venv python3-pip ffmpeg libgl1 git curl ca-certificates iptables ufw xz-utils

ARCH="$(dpkg --print-architecture)"
case "$ARCH" in
  arm64|amd64) ;;
  *) echo "Unsupported architecture: $ARCH (expected ARM64 or x86_64)." >&2; exit 1 ;;
esac

# Small OCI instances benefit from swap. Keep the file persistent and avoid changing existing swap.
if ! swapon --show=NAME --noheadings | grep -q '^/swapfile$'; then
  if [[ ! -e /swapfile ]]; then fallocate -l "${SWAP_GB}G" /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=$((SWAP_GB * 1024)) status=progress; fi
  chmod 600 /swapfile; mkswap /swapfile >/dev/null
fi
swapon /swapfile || true
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
cat >/etc/sysctl.d/90-nexus-memory.conf <<'SYSCTL'
vm.swappiness=10
vm.vfs_cache_pressure=50
SYSCTL
sysctl --system >/dev/null

# Install cloudflared from Cloudflare's signed apt repository. It makes outbound-only tunnel connections;
# do not open port 8000 on OCI security lists or the host firewall.
install -d -m 0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg
echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' >/etc/apt/sources.list.d/cloudflared.list
apt-get update
apt-get install -y cloudflared

if ! id -u "$APP_USER" >/dev/null 2>&1; then useradd --system --create-home --home-dir "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"; fi
install -d -o "$APP_USER" -g "$APP_USER" "$APP_DIR" "$APP_DIR/renders"
"$PYTHON_BIN" -m venv "$APP_DIR/.venv"
"$APP_DIR/.venv/bin/pip" install --upgrade pip wheel
"$APP_DIR/.venv/bin/pip" install fastapi 'uvicorn[standard]' 'moviepy>=2.0,<3' pillow psutil python-multipart
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

# Install the checked-in service units. Worker listens only on loopback; tunnel is the sole public ingress.
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
install -m 0644 "$SCRIPT_DIR/nexus-worker.service" /etc/systemd/system/nexus-worker.service
install -m 0644 "$SCRIPT_DIR/nexus-tunnel.service" /etc/systemd/system/nexus-tunnel.service
install -d -m 0755 /etc/nexus
if [[ ! -f /etc/nexus/worker.env ]]; then
  cat >/etc/nexus/worker.env <<'ENV'
NEXUS_API_KEY=replace-with-a-long-random-secret
CLOUDFLARE_TUNNEL_TOKEN=
NEXUS_WORKER_DIR=/opt/nexus-worker
ENV
  chmod 0600 /etc/nexus/worker.env
fi
# Retain a restrictive host firewall policy without opening worker access externally.
if command -v ufw >/dev/null && ufw status | grep -q 'Status: active'; then ufw deny 8000/tcp || true; fi
systemctl daemon-reload
systemctl enable nexus-worker.service nexus-tunnel.service
systemctl restart nexus-worker.service
if grep -q '^CLOUDFLARE_TUNNEL_TOKEN=$' /etc/nexus/worker.env; then
  echo 'Set CLOUDFLARE_TUNNEL_TOKEN in /etc/nexus/worker.env, then run: systemctl restart nexus-tunnel' >&2
else
  systemctl restart nexus-tunnel.service
fi
printf 'NEXUS worker setup completed (%s). No inbound firewall port was opened.\n' "$ARCH"
