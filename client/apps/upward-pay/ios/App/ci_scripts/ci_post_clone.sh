#!/bin/sh

# Exit immediately if a command fails
set -e

echo "=========================================="
echo "  Xcode Cloud: Running Post-Clone Setup   "
echo "=========================================="

# Prevent Homebrew from spending minutes updating formulas during CI
export HOMEBREW_NO_AUTO_UPDATE=1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

# Resolve repository root
if [ -n "$CI_PRIMARY_REPOSITORY_PATH" ]; then
    REPO_ROOT="$CI_PRIMARY_REPOSITORY_PATH"
elif [ -n "$CI_WORKSPACE" ]; then
    REPO_ROOT="$CI_WORKSPACE"
else
    SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
    REPO_ROOT="$(cd "$SCRIPT_DIR/../../../../.." && pwd)"
fi

echo "Repository Root: $REPO_ROOT"
cd "$REPO_ROOT"

# Ensure Node.js is available, runnable, and meets Capacitor 8 requirements (>=22.0.0)
# Avoid Homebrew node@22 on Xcode Cloud because bottles can abort with dyld errors
# (e.g. missing libsimdjson.39.dylib). Use the official self-contained tarball instead.
NODE_VERSION_OUT="$(node -v 2>/dev/null || true)"
NODE_MAJOR="$(printf '%s' "$NODE_VERSION_OUT" | sed -n 's/^v\([0-9][0-9]*\).*/\1/p')"

if [ -z "$NODE_MAJOR" ] || [ "$NODE_MAJOR" -lt 22 ]; then
    echo "Installing standalone portable Node.js 22 binary (found: ${NODE_VERSION_OUT:-none})..."
    NODE_VERSION="v22.14.0"
    ARCH="$(uname -m)"
    if [ "$ARCH" = "arm64" ]; then
        NODE_DIST="node-${NODE_VERSION}-darwin-arm64"
    else
        NODE_DIST="node-${NODE_VERSION}-darwin-x64"
    fi
    rm -rf "/tmp/${NODE_DIST}"
    curl -fsSL "https://nodejs.org/dist/${NODE_VERSION}/${NODE_DIST}.tar.gz" | tar -xz -C /tmp
    export PATH="/tmp/${NODE_DIST}/bin:$PATH"
fi

echo "Node version: $(node -v)"

# Ensure pnpm is installed and runnable
if ! pnpm -v >/dev/null 2>&1; then
    echo "Installing pnpm@10.29.1..."
    npm install -g pnpm@10.29.1
fi

echo "pnpm version: $(pnpm -v)"

# Install dependencies specifically for upward-pay and its workspace dependencies
echo "Installing JS dependencies for upward-pay..."
pnpm install --filter upward-pay... --frozen-lockfile || pnpm install --filter upward-pay...

# Validate required environment variables configured in Xcode Cloud workflow
echo "Validating environment configuration for upward-pay build..."
export NEXT_OUTPUT="export"

if [ -z "$NEXT_PUBLIC_API_URL" ]; then
    echo "================================================================================"
    echo "❌ ERROR: NEXT_PUBLIC_API_URL is not set in the CI workflow environment!"
    echo "Because this is a static iOS export, Next.js requires NEXT_PUBLIC_API_URL"
    echo "to be defined at build time so the app can communicate with the server."
    echo ""
    echo "Please set NEXT_PUBLIC_API_URL in:"
    echo "  App Store Connect > Xcode Cloud > Workflows > Edit Workflow > Environment"
    echo "================================================================================"
    exit 1
fi

echo "✅ NEXT_PUBLIC_API_URL is set: $NEXT_PUBLIC_API_URL"

PAY_DIR="$REPO_ROOT/client/apps/upward-pay"

# Clear any stale or corrupted SwiftPM caches from previous runs
echo "Cleaning SwiftPM caches..."
rm -rf ~/Library/Caches/org.swift.swiftpm
rm -rf ~/Library/Developer/Xcode/DerivedData

# Build static web export
echo "Building Next.js static export for upward-pay..."
cd "$PAY_DIR"
NEXT_OUTPUT=export pnpm exec next build

# Copy web assets to iOS without triggering xcodebuild clean
echo "Copying web assets to Capacitor iOS..."
pnpm exec cap copy ios

# Resilient package resolution with retries for binary targets
echo "Resolving Swift Package dependencies (with retries for network resilience)..."
cd "$PAY_DIR/ios/App"
MAX_RETRIES=4
attempt=1
resolved=0

while [ $attempt -le $MAX_RETRIES ]; do
    echo "Attempt $attempt of $MAX_RETRIES: resolving Swift packages..."
    if xcodebuild -resolvePackageDependencies -project App.xcodeproj; then
        echo "✅ Swift package dependencies resolved successfully."
        resolved=1
        break
    else
        echo "⚠️ Attempt $attempt failed (network timeout). Retrying in 5s..."
        sleep 5
        attempt=$((attempt + 1))
    fi
done

if [ $resolved -eq 0 ]; then
    echo "❌ Failed to resolve Swift packages after $MAX_RETRIES attempts."
    exit 1
fi

echo "=========================================="
echo "  Xcode Cloud Setup Completed Successfully"
echo "=========================================="
