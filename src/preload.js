'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fuguang', {
  // overlay scene
  onState(callback) {
    ipcRenderer.on('ss:state', (_event, state) => callback(state));
  },
  onArm(callback) {
    ipcRenderer.on('ss:arm', () => callback());
  },
  ready() {
    ipcRenderer.send('ss:ready');
  },
  exit() {
    ipcRenderer.send('ss:exit');
  },
  openSettings() {
    ipcRenderer.send('ss:open-settings');
  },

  // settings window
  getInfo() {
    return ipcRenderer.invoke('settings:get');
  },
  saveSettings(patch) {
    return ipcRenderer.invoke('settings:save', patch);
  },
  preview() {
    ipcRenderer.send('settings:preview');
  },
  installScreensaver() {
    return ipcRenderer.invoke('settings:install-scr');
  },
  uninstallScreensaver() {
    return ipcRenderer.invoke('settings:uninstall-scr');
  },
  testWeather() {
    return ipcRenderer.invoke('settings:test-weather');
  },
  resetWeatherCache() {
    return ipcRenderer.invoke('settings:reset-weather-cache');
  },
  closeSettings() {
    ipcRenderer.send('settings:close');
  },
  openDataFolder() {
    ipcRenderer.send('settings:open-data-folder');
  },
  openTodoFolder() {
    ipcRenderer.send('settings:open-todo-folder');
  },
  onStateUpdate(callback) {
    ipcRenderer.on('settings:state', (_event, state) => callback(state));
  },
});
