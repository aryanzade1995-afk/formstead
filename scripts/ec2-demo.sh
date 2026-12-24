#!/usr/bin/env bash
# Run from the uploaded Formstead project on Ubuntu x86_64.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(uname -m) == x86_64 && -f Dockerfile ]] || { echo 'Requires Ubuntu x86_64 and the Formstead Dockerfile'; exit 1; }
if ! command -v docker >/dev/null; then
  sudo apt-get update
  sudo apt-get install -y docker.io
fi
sudo systemctl start docker
sudo docker build -t formstead:demo .
sudo docker run -d --name formstead-demo --restart unless-stopped \
  -p 127.0.0.1:10000:10000 -v formstead-output:/app/output \
  --log-opt max-size=10m --log-opt max-file=3 formstead:demo
for i in {1..45}; do
  if curl -fsS http://127.0.0.1:10000/ -o /dev/null; then
    echo 'Formstead ready on localhost:10000. Use an SSH tunnel to view.'
    exit 0
  fi
  sleep 2
done
sudo docker logs --tail 30 formstead-demo
exit 1
