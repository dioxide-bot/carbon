const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('carbonDesktop', {
  isDesktop: true,
  platform: process.platform,
});
