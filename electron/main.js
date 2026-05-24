const { app, BrowserWindow, dialog, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const WINDOW_TITLE = "\u9152\u5e97\u7ba1\u7406\u7cfb\u7edf";
const FALLBACK_APP_URL = "https://your-production-domain.com";
const INVALID_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "0.0.0.0"]);
const PLACEHOLDER_MARKERS = [
  "your-production-domain.com",
  "example.com",
  "\u4f60\u7684\u6b63\u5f0f\u57df\u540d.com",
  "\u6211\u7684\u6b63\u5f0f\u57df\u540d.com"
];

let mainWindow = null;

function readAppConfig() {
  const envUrl = process.env.ELECTRON_APP_URL;

  if (envUrl) {
    return {
      appUrl: envUrl,
      source: "ELECTRON_APP_URL"
    };
  }

  for (const configPath of getConfigPaths()) {
    try {
      if (!fs.existsSync(configPath)) {
        continue;
      }

      const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
      return {
        appUrl: config.appUrl,
        source: configPath
      };
    } catch (error) {
      return {
        appUrl: "",
        source: configPath,
        parseError: error instanceof Error ? error.message : String(error)
      };
    }
  }

  return {
    appUrl: FALLBACK_APP_URL,
    source: "fallback"
  };
}

function getConfigPaths() {
  const paths = [
    path.join(__dirname, "app-config.json")
  ];

  if (app.isPackaged) {
    paths.unshift(path.join(process.resourcesPath, "app-config.json"));
    paths.unshift(path.join(path.dirname(app.getPath("exe")), "app-config.json"));
  }

  return Array.from(new Set(paths));
}

function validateAppUrl(rawValue) {
  const value = typeof rawValue === "string" ? rawValue.trim() : "";

  if (!value) {
    return {
      ok: false,
      reason: "appUrl is empty."
    };
  }

  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    return {
      ok: false,
      reason: "appUrl is not a valid URL."
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      reason: "appUrl must start with https://."
    };
  }

  if (INVALID_HOSTS.has(parsed.hostname.toLowerCase())) {
    return {
      ok: false,
      reason: "appUrl cannot use localhost or a local IP address."
    };
  }

  if (PLACEHOLDER_MARKERS.some((marker) => value.includes(marker))) {
    return {
      ok: false,
      reason: "appUrl is still a placeholder. Replace it with your real production domain."
    };
  }

  return {
    ok: true,
    url: parsed.toString()
  };
}

function getIconPath() {
  const candidates = [
    path.join(__dirname, "..", "build", "icon.ico")
  ];

  if (app.isPackaged) {
    candidates.unshift(path.join(process.resourcesPath, "icon.ico"));
  }

  return candidates.find((iconPath) => fs.existsSync(iconPath));
}

function isSameOrigin(targetUrl, appUrl) {
  try {
    return new URL(targetUrl).origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}

function createMainWindow() {
  const config = readAppConfig();
  const validation = validateAppUrl(config.appUrl);

  mainWindow = new BrowserWindow({
    title: WINDOW_TITLE,
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    autoHideMenuBar: true,
    icon: getIconPath(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  mainWindow.setMenuBarVisibility(false);

  mainWindow.on("page-title-updated", (event) => {
    event.preventDefault();

    if (mainWindow) {
      mainWindow.setTitle(WINDOW_TITLE);
    }
  });

  mainWindow.once("ready-to-show", () => {
    if (mainWindow) {
      mainWindow.show();
    }
  });

  if (!validation.ok) {
    showConfigError(config, validation.reason);
    mainWindow.loadURL(createErrorPageUrl(config, validation.reason));
    return;
  }

  const appUrl = validation.url;

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSameOrigin(url, appUrl)) {
      mainWindow.loadURL(url);
      return { action: "deny" };
    }

    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, navigationUrl) => {
    if (!isSameOrigin(navigationUrl, appUrl)) {
      event.preventDefault();
      shell.openExternal(navigationUrl);
    }
  });

  mainWindow.webContents.on(
    "did-fail-load",
    (_event, errorCode, errorDescription, validatedUrl) => {
      if (errorCode === -3) {
        return;
      }

      showLoadError({
        appUrl,
        configSource: config.source,
        failedUrl: validatedUrl,
        errorCode,
        errorDescription
      });
    }
  );

  mainWindow.loadURL(appUrl);
}

function showConfigError(config, reason) {
  dialog.showMessageBox(mainWindow, {
    type: "error",
    title: "\u7cfb\u7edf\u5730\u5740\u914d\u7f6e\u9519\u8bef",
    message: "\u65e0\u6cd5\u6253\u5f00\u7ebf\u4e0a\u9152\u5e97\u7ba1\u7406\u7cfb\u7edf\u3002",
    detail: [
      `Reason: ${reason}`,
      `Current appUrl: ${config.appUrl || "(empty)"}`,
      `Config source: ${config.source}`,
      config.parseError ? `Parse error: ${config.parseError}` : "",
      "",
      "Please set electron/app-config.json appUrl to your real HTTPS production domain, then rebuild the exe."
    ]
      .filter(Boolean)
      .join("\n")
  });
}

function showLoadError(input) {
  dialog.showMessageBox(mainWindow, {
    type: "warning",
    title: "\u7cfb\u7edf\u6253\u5f00\u5931\u8d25",
    message: "\u65e0\u6cd5\u6253\u5f00\u7ebf\u4e0a\u9152\u5e97\u7ba1\u7406\u7cfb\u7edf\u3002",
    detail: [
      `Current appUrl: ${input.appUrl}`,
      `Failed URL: ${input.failedUrl || "(unknown)"}`,
      `Config source: ${input.configSource}`,
      `Error code: ${input.errorCode}`,
      `Error description: ${input.errorDescription}`,
      "",
      "If this URL works in Chrome but not in Electron, check HTTPS certificate, domain redirect, firewall/proxy, and whether the configured appUrl is the final production domain."
    ].join("\n")
  });
}

function createErrorPageUrl(config, reason) {
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${WINDOW_TITLE}</title>
  <style>
    body { margin: 0; font-family: "Microsoft YaHei", Arial, sans-serif; background: #f8fafc; color: #0f172a; }
    main { max-width: 760px; margin: 80px auto; padding: 32px; background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; }
    h1 { margin: 0 0 16px; font-size: 22px; }
    p { line-height: 1.7; color: #475569; }
    code { display: block; margin-top: 12px; padding: 12px; background: #f1f5f9; border-radius: 6px; white-space: pre-wrap; }
  </style>
</head>
<body>
  <main>
    <h1>线上地址配置错误</h1>
    <p>Electron 客户端没有配置有效的线上系统地址。请修改 electron/app-config.json 后重新打包安装包。</p>
    <code>Reason: ${escapeHtml(reason)}
Current appUrl: ${escapeHtml(config.appUrl || "(empty)")}
Config source: ${escapeHtml(config.source)}</code>
  </main>
</body>
</html>`;

  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.setAppUserModelId("com.hotel.management.desktop");

  app.on("second-instance", () => {
    if (!mainWindow) {
      return;
    }

    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }

    mainWindow.focus();
  });

  app.whenReady().then(createMainWindow);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
