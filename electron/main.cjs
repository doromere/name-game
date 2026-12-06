const { app, BrowserWindow, shell } = require("electron");
const path = require("node:path");
let service;
app.whenReady().then(async () => {
  try {
    const { startServer } = await import("../server/index.js");
    service = await startServer({
      port: 0,
      production: true,
      dataDir: path.join(app.getPath("userData"), "games"),
    });
    const win = new BrowserWindow({
      width: 1500,
      height: 960,
      minWidth: 1000,
      minHeight: 720,
      backgroundColor: "#101016",
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("http://") || url.startsWith("https://"))
        shell.openExternal(url);
      return { action: "deny" };
    });
    win.webContents.on("will-navigate", (event, url) => {
      if (new URL(url).origin !== `http://localhost:${service.port}`)
        event.preventDefault();
    });
    await win.loadURL(`http://localhost:${service.port}`);
  } catch (e) {
    require("electron").dialog.showErrorBox(
      "Не удалось запустить игру",
      e.message,
    );
    app.quit();
  }
});
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => service?.close());
