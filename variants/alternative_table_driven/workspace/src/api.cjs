'use strict';
// Stable public Node API for Sundial Courier Desk. Tests, the Chromium harness
// and Electron's main process all go through these two factories.

const { createDesk } = require('./core/desk.cjs');
const { resolvePlatform, SUPPORTED } = require('./platform/adapter.cjs');

module.exports = { createDesk, resolvePlatform, SUPPORTED };
