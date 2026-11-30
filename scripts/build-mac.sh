#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# macOS 打包脚本（必须在 macOS 上运行）
pnpm install --frozen-lockfile
pnpm build
CSC_IDENTITY_AUTO_DISCOVERY=false pnpm dlx electron-builder@26.18.0 --mac --x64 --arm64

echo
echo "Done. Artifacts:"
ls -lh release/*.dmg release/*.zip 2>/dev/null || true
