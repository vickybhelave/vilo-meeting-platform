import dotenv from 'dotenv';
dotenv.config();

import { spawn } from 'child_process';
import http from 'http';
import os from 'os';
import path from 'path';
import fs from 'fs';

const PORT = process.env.PORT || 5000;

function getLocalIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}

console.log('[Live] Starting MeetFlow Server on port', PORT, '...');

const serverProcess = spawn('node', ['server.js'], {
  stdio: 'inherit',
  shell: true,
  env: process.env,
});

serverProcess.on('error', (err) => {
  console.error('[Live] Failed to start server:', err);
});

let tunnelSpawned = false;

function probeServer(retries = 120) {
  if (retries <= 0 || tunnelSpawned) {
    if (!tunnelSpawned) startPublicTunnel();
    return;
  }
  const req = http.get(`http://127.0.0.1:${PORT}/api/health`, (res) => {
    if (!tunnelSpawned) {
      console.log(`[Live] Server is responding on http://127.0.0.1:${PORT}/api/health! Initializing Cloudflare tunnel...`);
      startPublicTunnel();
    }
  });
  req.on('error', () => {
    setTimeout(() => probeServer(retries - 1), 1000);
  });
}

setTimeout(() => probeServer(), 2000);

function startPublicTunnel() {
  if (tunnelSpawned) return;
  tunnelSpawned = true;

  const localIp = getLocalIp();
  const cfBinary = path.join(os.tmpdir(), 'node-untun', 'cloudflared.2026.7.2.exe');

  console.log('[Live] Spawning cloudflared binary...');
  const cf = spawn(cfBinary, ['tunnel', '--url', `http://localhost:${PORT}`], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let printedUrl = false;

  const handleOutput = (chunk) => {
    const text = chunk.toString();
    const match = text.match(/https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/);
    if (match && !printedUrl) {
      printedUrl = true;
      const publicUrl = match[0];
      try {
        fs.writeFileSync(path.resolve('./scratch/active_tunnel_url.txt'), publicUrl, 'utf8');
      } catch (_) {}
      console.log('\n============================================================');
      console.log('🚀 VILO MEETING PLATFORM IS LIVE!');
      console.log('============================================================');
      console.log(`💻 Localhost (PC):      http://localhost:${PORT}`);
      console.log(`📶 Local Network (LAN): http://${localIp}:${PORT}`);
      console.log(`📱 MOBILE LIVE LINK:    ${publicUrl}`);
      console.log('============================================================');
      console.log('👉 Open the MOBILE LIVE LINK on your phone to join with camera & mic!');
      console.log('============================================================\n');
    }
  };

  cf.stdout.on('data', handleOutput);
  cf.stderr.on('data', handleOutput);

  cf.on('error', (err) => {
    console.error('[Live] Cloudflared error:', err.message);
  });

  cf.on('exit', (code) => {
    console.log('[Live] Cloudflared process exited with code', code, '- auto-restarting in 3s...');
    tunnelSpawned = false;
    setTimeout(() => startPublicTunnel(), 3000);
  });
}

process.on('SIGINT', () => {
  serverProcess.kill();
  process.exit(0);
});
