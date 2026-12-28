'use strict';

/*
 * The only surface the renderer sees. No Node primitives, no ipcRenderer and
 * no arbitrary channel names cross the context bridge: three fixed verbs that
 * mirror the JSON desk API used by the HTTP preview harness.
 */

const { contextBridge, ipcRenderer } = require('electron');

const api = {
  invoke(method, payload) {
    return ipcRenderer.invoke('sundial:invoke', method, payload || {});
  },
  onState(listener) {
    if (typeof listener !== 'function') return () => {};
    const wrapped = (_event, snapshot) => listener(snapshot);
    ipcRenderer.on('sundial:state', wrapped);
    return () => ipcRenderer.removeListener('sundial:state', wrapped);
  },
  revealRoute(filename) {
    return ipcRenderer.invoke('sundial:reveal', filename);
  },
};

contextBridge.exposeInMainWorld('sundialDesktop', Object.freeze(api));
