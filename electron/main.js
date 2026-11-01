const { app, BrowserWindow, shell, ipcMain, Menu, Tray, desktopCapturer, session } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let tray = null;

const isDev = !app.isPackaged || process.env.NODE_ENV === 'development';
const VILO_DEFAULT_URL = process.env.VILO_SERVER_URL || 'http://localhost:5000';
const ICON_PATH = path.join(__dirname, 'icon.ico');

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
    // Configure default session permissions before creating window
    configureSessionPermissions();

    createWindow();
    createTray();
    setupApplicationMenu();

    // Check cold-start deep link arguments
    handleDeepLink(process.argv);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

/**
 * Configure Media, Audio, Video, Screen Capture & Notification permissions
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
    if (allowedPermissions.includes(permission)) {
      return callback(true);
    }
    callback(false);
  });

  session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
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

  // Open external links (docs, OAuth, etc.) in the user's default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      // Keep internal meeting/app links in the app window
      if (url.includes('localhost:') || url.includes('/meet/') || url.includes('/dashboard')) {
        return { action: 'allow' };
      }
      shell.openExternal(url);
    }
    return { action: 'deny' };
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

  const targetUrl = VILO_DEFAULT_URL;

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
      // Render sleek dark-theme connection helper page
      renderConnectionFallback(targetUrl);
    }
  }
}

/**
 * Render sleek dark-theme connection screen if backend server is starting up
 */
function renderConnectionFallback(targetUrl) {
  if (!mainWindow) return;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Vilo - Connecting to Server</title>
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
    }
    .card {
      background: #111827;
      border: 1px solid #1f2937;
      padding: 40px;
      border-radius: 24px;
      max-width: 480px;
      box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5);
    }
    .logo {
      width: 64px;
      height: 64px;
      margin-bottom: 20px;
    }
    h2 { margin: 0 0 10px; font-size: 22px; font-weight: 800; }
    p { color: #94a3b8; font-size: 13px; line-height: 1.6; margin: 0 0 24px; }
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
    button {
      background: #4f46e5;
      color: white;
      border: none;
      padding: 12px 28px;
      border-radius: 12px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.2s;
    }
    button:hover { background: #4338ca; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">Vilo Desktop Client v1.2.0</div>
    <h2>Connecting to Vilo Platform</h2>
    <p>Waiting for connection to the Vilo server at <strong>${targetUrl}</strong>. Please ensure the Vilo server is running.</p>
    <button onclick="location.href='${targetUrl}'">Retry Connection</button>
  </div>
  <script>
    setTimeout(() => { location.href = '${targetUrl}'; }, 3000);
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
        mainWindow.loadURL(`${VILO_DEFAULT_URL}/meet/${meetingId}`);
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
            mainWindow.loadURL(`${VILO_DEFAULT_URL}/dashboard`);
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
          click: () => mainWindow && mainWindow.loadURL(`${VILO_DEFAULT_URL}/dashboard`),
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

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
