#!/bin/bash
# Build all components

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Build texture producer
log_info "Building texture producer..."
cd "$PROJECT_ROOT/cpp-texture-producer"
mkdir -p build
cd build
cmake ..
make -j$(sysctl -n hw.ncpu)
log_info "Texture producer built successfully"

# Build native addon
log_info "Building native addon..."
cd "$PROJECT_ROOT/native-addon"
npm install
log_info "Native addon built successfully"

# Install electron app dependencies
log_info "Installing Electron app dependencies..."
cd "$PROJECT_ROOT/electron-app"
npm install
log_info "Electron app dependencies installed"

log_info "All components built successfully!"
echo ""
echo "To start the pipeline, run:"
echo "  ./scripts/start_pipeline.sh"
