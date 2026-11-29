#!/bin/sh
set -eu

# The image digest pins Chromium, its fonts and the Linux rasterizer on every host.
image=mcr.microsoft.com/playwright@sha256:766137e2d9caad4744187e53cdc89320ba6f2eb57cff097374020944b44dd0a9
mode=${1:-check}
case "$mode" in
  check) mount_mode=ro ;;
  update) mount_mode=rw ;;
  *) echo "Expected check or update" >&2; exit 2 ;;
esac

build_dir=$(mktemp -d)
trap 'rm -rf "$build_dir"' EXIT
VITE_GOOGLE_DRIVE_OFFLINE=true npm run build -- --outDir "$build_dir" --emptyOutDir
docker run --rm --init --platform linux/amd64 --network none --shm-size=256m \
  --user "$(id -u):$(id -g)" --env HOME=/tmp --workdir /repo \
  -v "$PWD:/repo:ro" -v "$build_dir:/build:ro" -v "$PWD/public/img:/repo/public/img:$mount_mode" \
  "$image" node scripts/readme-screenshots.mjs "$mode"
