#!/bin/bash
set -e

DEPLOY_DIR="/servers/sudoku-neon"
REPO_DIR="/home/gemini/repos/kbs-cloud/sudoku-neon"

NODE_EXEC=$(which node || echo "/home/gemini/.nvm/versions/node/v24.16.0/bin/node")
NODE_BIN=$(dirname "$NODE_EXEC")

echo "=== Starting sudoku-neon Deployment ==="
export PATH="$NODE_BIN:$PATH"

cd "$REPO_DIR"

# Run tests before building
echo "Running unit tests..."
npm run test:unit

echo "Building project in $REPO_DIR..."
npm run build

echo "Preparing deploy folder at $DEPLOY_DIR..."
if [ ! -d "$DEPLOY_DIR" ]; then
    sudo mkdir -p "$DEPLOY_DIR"
    sudo chown -R gemini:gemini "$DEPLOY_DIR"
fi

echo "Copying files to $DEPLOY_DIR..."
mkdir -p "$DEPLOY_DIR/src/game/dist"
mkdir -p "$DEPLOY_DIR/dist"

cp -R dist/* "$DEPLOY_DIR/dist/"
cp -R src/game/dist/* "$DEPLOY_DIR/src/game/dist/"
cp server.cjs "$DEPLOY_DIR/"
cp package.json package-lock.json "$DEPLOY_DIR/"
cp register_game.cjs "$DEPLOY_DIR/"

if [ -f "$REPO_DIR/.env" ]; then
    cp -L "$REPO_DIR/.env" "$DEPLOY_DIR/.env"
fi

echo "Installing production node modules..."
cd "$DEPLOY_DIR"
npm ci --omit=dev

echo "Configuring systemd service..."
SERVICE_FILE="/etc/systemd/system/sudoku-neon.service"

sudo tee "$SERVICE_FILE" > /dev/null <<EOF
[Unit]
Description=sudoku-neon Decryption Game Service
After=network.target

[Service]
Type=simple
User=gemini
WorkingDirectory=$DEPLOY_DIR
ExecStart=$NODE_BIN/node server.cjs
Restart=always
Environment=NODE_ENV=production
Environment="PATH=$NODE_BIN:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

[Install]
WantedBy=multi-user.target
EOF

echo "Reloading systemd and restarting service..."
sudo systemctl daemon-reload
sudo systemctl enable sudoku-neon
sudo systemctl restart sudoku-neon

echo "Registering application and achievements in the Hub catalog..."
node register_game.cjs

echo "=== Deployment Finished Successfully ==="
