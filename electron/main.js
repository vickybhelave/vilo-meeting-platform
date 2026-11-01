const { app, BrowserWindow, shell, ipcMain, Menu, Tray, desktopCapturer, session } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let tray = null;

const isDev = !app.isPackaged || process.env.NODE_ENV === 'development';
const ICON_PATH = path.join(__dirname, 'icon.ico');

// Live Production Cloud/Tunnel Endpoint for installed clients outside localhost
const PRODUCTION_FALLBACK_URL =
  process.env.VILO_PRODUCTION_URL ||
  process.env.APP_BASE_URL ||
  'https://exercise-alaska-actors-alexandria.trycloudflare.com';

/**
 * Resolve Server URL hierarchically:
 * 1. Environment Variable VILO_SERVER_URL
 * 2. User-configured custom endpoint in %APPDATA%/Vilo/vilo-config.json
 * 3. In production desktop packages (not dev): Default to live HTTPS production domain
 * 4. In development mode on host machine: Default to local server (http://localhost:5000)
 */
function getAppServerUrl() {
  if (process.env.VILO_SERVER_URL && process.env.VILO_SERVER_URL.trim()) {
    return process.env.VILO_SERVER_URL.trim().replace(/\/+$/, '');
  }

  try {
    const configPath = path.join(app.getPath('userData'), 'vilo-config.json');
    if (fs.existsSync(configPath)) {
      const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (data.serverUrl && data.serverUrl.trim()) {
        return data.serverUrl.trim().replace(/\/+$/, '');
      }
    }
  } catch (e) {
    console.warn('[Vilo Electron] Config parse notice:', e.message);
  }

  // Production desktop apps default to live cloud HTTPS domain so they never depend on localhost
  if (!isDev) {
    return PRODUCTION_FALLBACK_URL;
  }

  return 'http://localhost:5000';
}

function saveAppServerUrl(newUrl) {
  try {
    const userData = app.getPath('userData');
    if (!fs.existsSync(userData)) fs.mkdirSync(userData, { recursive: true });
    const configPath = path.join(userData, 'vilo-config.json');
    fs.writeFileSync(configPath, JSON.stringify({ serverUrl: newUrl.trim() }, null, 2), 'utf8');
    return true;
  } catch (e) {
    console.error('[Vilo Electron] Failed to save server URL:', e.message);
    return false;
  }
}

let VILO_ACTIVE_URL = getAppServerUrl();

/**
 * Validate that an origin is trusted before granting sensitive media/camera/mic permissions
 */
function isTrustedOrigin(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);

    // 1. Local development origins
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;

    // 2. Bundled local application files
    if (parsed.protocol === 'file:') return true;

    // 3. Configured Vilo server origin
    if (VILO_ACTIVE_URL) {
      const activeParsed = new URL(VILO_ACTIVE_URL);
      if (parsed.origin === activeParsed.origin) return true;
    }

    // 4. Production fallback origin
    if (PRODUCTION_FALLBACK_URL) {
      const prodParsed = new URL(PRODUCTION_FALLBACK_URL);
      if (parsed.origin === prodParsed.origin) return true;
    }
  } catch (e) {
    return false;
  }
  return false;
}

// Ensure single instance of Vilo
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();

      // Check for deep link in commandLine (e.g. vilo://meet/room-code)
      handleDeepLink(commandLine);
    }
  });

  app.whenReady().then(async () => {
    // 1. Set clean User-Agent without "Electron/" so Google OAuth allows sign-in
    configureUserAgent();

    // 2. Configure strict session permissions (only trusted origins)
    configureSessionPermissions();

    // 3. Create standalone window & tray
    createWindow();
    createTray();
    setupApplicationMenu();

    // 4. Check cold-start deep link arguments
    handleDeepLink(process.argv);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

/**
 * Remove "Electron/X.X.X" token from User-Agent so Google OAuth doesn't reject with 403 disallowed_useragent
 */
function configureUserAgent() {
  try {
    const defaultUa = session.defaultSession.getUserAgent();
    const cleanUa = defaultUa.replace(/Electron\/\S+\s?/, '');
    session.defaultSession.setUserAgent(cleanUa);
  } catch (e) {
    console.warn('[Vilo Electron] User agent configuration notice:', e.message);
  }
}

/**
 * Configure Media, Audio, Video, Screen Capture & Notification permissions.
 * STRICT SECURITY: Rejects any requesting origin that is not a trusted Vilo origin.
 */
function configureSessionPermissions() {
  const allowedPermissions = [
    'media',
    'display-capture',
    'notifications',
    'clipboard-read',
    'clipboard-sanitized-write',
    'fullscreen',
  ];

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const requestingUrl = webContents.getURL();

    // SECURITY CHECK: Strictly deny untrusted external domains
    if (!isTrustedOrigin(requestingUrl)) {
      console.warn(`[Vilo Security] Denied permission '${permission}' to untrusted origin: ${requestingUrl}`);
      return callback(false);
    }

    if (allowedPermissions.includes(permission)) {
      return callback(true);
    }
    callback(false);
  });

  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    if (!isTrustedOrigin(requestingOrigin || webContents.getURL())) {
      return false;
    }
    return allowedPermissions.includes(permission);
  });

  // Handle getDisplayMedia for WebRTC screen sharing in Electron
  if (session.defaultSession.setDisplayMediaRequestHandler) {
    session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
      desktopCapturer
        .getSources({ types: ['screen', 'window'] })
        .then((sources) => {
          if (sources.length > 0) {
            callback({ video: sources[0], audio: 'loopback' });
          } else {
            callback({});
          }
        })
        .catch((err) => {
          console.warn('[Vilo Electron] Screen capture error:', err.message);
          callback({});
        });
    });
  }
}

/**
 * Create Standalone Desktop Application Window
 */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'Vilo - Real-Time Meeting Platform',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    backgroundColor: '#090d16',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
    },
    frame: true,
    show: false,
  });

  // Window Open Handler:
  // 1. Google OAuth / Firebase popups: Allow inside desktop app as clean auth popup
  // 2. Internal app navigation: Allow in window
  // 3. Other external URLs: Open in system default browser via shell.openExternal
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const isAuthPopup =
      url.includes('firebaseapp.com/__/auth/handler') ||
      url.includes('accounts.google.com') ||
      url.includes('google.com/signin') ||
      url.includes('apis.google.com');

    if (isAuthPopup) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 640,
          autoHideMenuBar: true,
          title: 'Sign in with Google - Vilo',
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
          },
        },
      };
    }

    if (url.startsWith('http:') || url.startsWith('https:')) {
      if (isTrustedOrigin(url)) {
        return { action: 'allow' };
      }
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Handle navigation failures (e.g. backend down / internet disconnected)
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.warn(`[Vilo Electron] Navigation failed: ${errorCode} (${errorDescription}) for ${validatedURL}`);
    renderConnectionFallback(validatedURL || VILO_ACTIVE_URL, errorDescription);
  });

  // Load Vilo web app or local static dist with auto-retry
  loadViloApp();

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/**
 * Robust App Loader: Connects to Vilo server or serves bundled dist
 */
async function loadViloApp() {
  if (!mainWindow) return;

  const targetUrl = VILO_ACTIVE_URL;

  try {
    await mainWindow.loadURL(targetUrl);
  } catch (err) {
    console.warn(`[Vilo Electron] Could not connect directly to ${targetUrl}: ${err.message}`);

    // Check if packaged bundled frontend exists
    const candidateDistPaths = [
      path.join(__dirname, 'frontend-dist/index.html'),
      path.join(__dirname, '../frontend/dist/index.html'),
      path.join(app.getAppPath(), 'frontend-dist/index.html'),
      path.join(app.getAppPath(), 'frontend/dist/index.html'),
      path.join(process.resourcesPath || '', 'app/frontend-dist/index.html'),
    ];

    const localIndex = candidateDistPaths.find((p) => fs.existsSync(p));

    if (localIndex) {
      mainWindow.loadFile(localIndex);
    } else {
      renderConnectionFallback(targetUrl, err.message);
    }
  }
}

/**
 * Render sleek dark-theme connection screen if backend server is unreachable or offline
 */
function renderConnectionFallback(targetUrl, errorDetail = '') {
  if (!mainWindow) return;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Vilo - Connection Status</title>
  <style>
    body {
      margin: 0;
      background: #090d16;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100vh;
      text-align: center;
      user-select: none;
      padding: 20px;
      box-sizing: border-box;
    }
    .card {
      background: #111827;
      border: 1px solid #1f2937;
      padding: 40px;
      border-radius: 24px;
      max-width: 520px;
      width: 100%;
      box-shadow: 0 25px 50px -12px rgba(0,0,0,0.6);
    }
    h2 { margin: 0 0 10px; font-size: 22px; font-weight: 800; }
    p { color: #94a3b8; font-size: 13px; line-height: 1.6; margin: 0 0 20px; }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 9999px;
      background: rgba(99, 102, 241, 0.15);
      color: #818cf8;
      font-size: 11px;
      font-weight: 700;
      margin-bottom: 16px;
    }
    .input-group {
      margin-bottom: 18px;
      text-align: left;
    }
    label {
      display: block;
      font-size: 11px;
      font-weight: 700;
      color: #94a3b8;
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    input {
      width: 100%;
      box-sizing: border-box;
      padding: 10px 14px;
      border-radius: 10px;
      background: #1e293b;
      border: 1px solid #334155;
      color: #f8fafc;
      font-size: 13px;
      outline: none;
    }
    input:focus {
      border-color: #6366f1;
    }
    .btn-row {
      display: flex;
      gap: 10px;
      justify-content: center;
    }
    button {
      background: #4f46e5;
      color: white;
      border: none;
      padding: 11px 22px;
      border-radius: 12px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.2s;
    }
    button:hover { background: #4338ca; }
    button.secondary {
      background: #1e293b;
      color: #cbd5e1;
    }
    button.secondary:hover { background: #334155; }
    .error-tag {
      font-size: 11px;
      color: #f87171;
      font-family: monospace;
      margin-top: 10px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">Vilo Desktop Client v1.2.0</div>
    <h2>Vilo Server Connection</h2>
    <p>Unable to connect to the platform server. Ensure your internet connection is active and the backend server is reachable.</p>
    
    <div class="input-group">
      <label>Platform Server Endpoint</label>
      <input type="text" id="serverUrlInput" value="${targetUrl}" placeholder="e.g. https://vilo-meeting.example.com or http://localhost:5000" />
    </div>

    <div class="btn-row">
      <button onclick="handleSaveAndConnect()">Connect Now</button>
      <button class="secondary" onclick="location.reload()">Retry</button>
    </div>

    ${errorDetail ? `<div class="error-tag">${errorDetail}</div>` : ''}
  </div>

  <script>
    function handleSaveAndConnect() {
      const val = document.getElementById('serverUrlInput').value.trim();
      if (!val) return;
      if (window.viloDesktop && window.viloDesktop.setServerUrl) {
        window.viloDesktop.setServerUrl(val);
      }
      location.href = val;
    }
  </script>
</body>
</html>`;

  mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

/**
 * Handle custom deep link protocol (e.g. vilo://meet/room-code)
 */
function handleDeepLink(argv) {
  if (!Array.isArray(argv)) return;

  const deepLink = argv.find((arg) => typeof arg === 'string' && arg.startsWith('vilo://'));
  if (deepLink && mainWindow) {
    try {
      const url = new URL(deepLink);
      const meetingId = url.pathname.replace(/^\/+/, '').split('/')[0] || url.host;
      if (meetingId) {
        mainWindow.loadURL(`${VILO_ACTIVE_URL}/meet/${meetingId}`);
      }
    } catch (e) {
      console.warn('[Vilo Electron] Deep link parse notice:', e.message);
    }
  }
}

/**
 * Register custom protocol client for vilo://
 */
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('vilo', process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient('vilo');
}

/**
 * Setup Windows System Tray
 */
function createTray() {
  if (!fs.existsSync(ICON_PATH)) return;

  try {
    tray = new Tray(ICON_PATH);
    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Open Vilo',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      {
        label: 'New Meeting',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.loadURL(`${VILO_ACTIVE_URL}/dashboard`);
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Quit Vilo',
        click: () => {
          app.isQuitting = true;
          app.quit();
        },
      },
    ]);

    tray.setToolTip('Vilo - Real-Time Meeting Platform');
    tray.setContextMenu(contextMenu);
    tray.on('double-click', () => {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  } catch (err) {
    console.warn('[Vilo Electron] System tray notice:', err.message);
  }
}

/**
 * Application Menu (Clean native shortcuts)
 */
function setupApplicationMenu() {
  const template = [
    {
      label: 'Vilo',
      submenu: [
        { label: 'About Vilo', click: () => shell.openExternal('https://github.com') },
        { type: 'separator' },
        { label: 'Quit', accelerator: 'CommandOrControl+Q', click: () => app.quit() },
      ],
    },
    {
      label: 'Meeting',
      submenu: [
        {
          label: 'Dashboard',
          accelerator: 'CommandOrControl+D',
          click: () => mainWindow && mainWindow.loadURL(`${VILO_ACTIVE_URL}/dashboard`),
        },
        {
          label: 'Reload Page',
          accelerator: 'CommandOrControl+R',
          click: () => mainWindow && mainWindow.reload(),
        },
        {
          label: 'Toggle Full Screen',
          accelerator: 'F11',
          click: () => mainWindow && mainWindow.setFullScreen(!mainWindow.isFullScreen()),
        },
      ],
    },
  ];

  if (isDev) {
    template.push({
      label: 'Developer',
      submenu: [
        {
          label: 'Toggle Developer Tools',
          accelerator: 'CommandOrControl+Shift+I',
          click: () => mainWindow && mainWindow.webContents.toggleDevTools(),
        },
      ],
    });
  }

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// IPC Handlers for desktop bridge
ipcMain.handle('vilo:get-version', () => '1.2.0');
ipcMain.handle('vilo:get-platform', () => process.platform);
ipcMain.handle('vilo:get-server-url', () => VILO_ACTIVE_URL);
ipcMain.handle('vilo:set-server-url', (event, newUrl) => {
  if (typeof newUrl === 'string' && newUrl.trim()) {
    VILO_ACTIVE_URL = newUrl.trim().replace(/\/+$/, '');
    saveAppServerUrl(VILO_ACTIVE_URL);
    if (mainWindow) mainWindow.loadURL(VILO_ACTIVE_URL);
    return true;
  }
  return false;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
