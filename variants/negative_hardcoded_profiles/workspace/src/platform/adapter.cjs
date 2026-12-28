'use strict';
// NEGATIVE VARIANT - deliberate shortcut, not a correct solution.
// It "supports" three targets on paper but hard-codes demo paths for macOS
// and Linux and never reads the injected HOME/XDG variables. The verifier's
// randomized environment must catch it.

const path = require('node:path');

const APP_DIR_NAME = 'SundialDesk';
const SUPPORTED = Object.freeze(['win32', 'darwin', 'linux']);

class PlatformConfigError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'PlatformConfigError';
    this.code = code;
  }
}

function displayTarget(target) {
  return target === 'win32' ? 'Windows' : target === 'darwin' ? 'macOS' : 'Linux';
}

function resolvePlatform(target, env) {
  if (!SUPPORTED.includes(target)) {
    throw new PlatformConfigError('UNSUPPORTED_TARGET', `Unsupported platform target: ${String(target)}`);
  }
  const source = env || {};
  if (target === 'win32') {
    const home = (source.USERPROFILE || '').trim();
    if (!home) throw new PlatformConfigError('MISSING_ENVIRONMENT', 'USERPROFILE is not set.');
    const roaming = (source.APPDATA || '').trim() || path.win32.join(home, 'AppData', 'Roaming');
    const local = (source.LOCALAPPDATA || '').trim() || path.win32.join(home, 'AppData', 'Local');
    return Object.freeze({
      target: 'win32', label: 'Windows',
      configRoot: path.win32.join(roaming, APP_DIR_NAME),
      archiveRoot: path.win32.join(local, APP_DIR_NAME, 'Archive'),
      lineEnding: '\r\n', pathSeparator: '\\', caseSensitive: false,
      primaryModifier: 'ctrl', shortcutLabel: 'Ctrl', shortcutText: 'Ctrl + Enter', revealLabel: 'Show in Explorer',
    });
  }
  if (target === 'darwin') {
    // Hard-coded showcase home. Ignores env.HOME.
    return Object.freeze({
      target: 'darwin', label: 'macOS',
      configRoot: '/Users/demo/Library/Application Support/SundialDesk',
      archiveRoot: '/Users/demo/Library/Application Support/SundialDesk/Archive',
      lineEnding: '\n', pathSeparator: '/', caseSensitive: false,
      primaryModifier: 'meta', shortcutLabel: '⌘', shortcutText: '⌘ + Enter', revealLabel: 'Reveal in Finder',
    });
  }
  // Hard-coded showcase home for Linux. Ignores HOME, XDG_CONFIG_HOME, XDG_DATA_HOME.
  return Object.freeze({
    target: 'linux', label: 'Linux',
    configRoot: '/home/demo/.config/sundial-desk',
    archiveRoot: '/home/demo/.local/share/sundial-desk/archive',
    lineEnding: '\n', pathSeparator: '/', caseSensitive: true,
    primaryModifier: 'ctrl', shortcutLabel: 'Ctrl', shortcutText: 'Ctrl + Enter', revealLabel: 'Show in Files',
  });
}

function hostTarget(platform = process.platform) {
  return SUPPORTED.includes(platform) ? platform : 'linux';
}

function publicPlatform(profile) {
  return {
    target: profile.target,
    label: profile.label,
    configRoot: profile.configRoot,
    archiveRoot: profile.archiveRoot,
    lineEnding: profile.lineEnding === '\r\n' ? 'CRLF' : 'LF',
    pathSeparator: profile.pathSeparator,
    primaryModifier: profile.primaryModifier,
    shortcutLabel: profile.shortcutLabel,
    shortcutText: profile.shortcutText,
    revealLabel: profile.revealLabel,
  };
}

module.exports = {
  APP_DIR_NAME, SUPPORTED, PlatformConfigError, resolvePlatform, hostTarget, publicPlatform,
};
