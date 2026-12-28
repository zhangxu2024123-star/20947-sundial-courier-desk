'use strict';
// Sundial Courier Desk - original single-platform adapter.
//
// The desk began life as a Windows-only tool. Folder names, the CRLF route
// sheet, the Ctrl shortcut and "Show in Explorer" are hard-wired here; the
// rest of the code already reads this small profile instead of process.platform.
// Making the other desktop targets work is the task.

const path = require('node:path');

const APP_DIR_NAME = 'SundialDesk';
const SUPPORTED = Object.freeze(['win32']);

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

/**
 * Build the platform profile for a target. Only win32 has a profile today.
 * @param {'win32'} target
 * @param {Record<string,string|undefined>} env
 */
function resolvePlatform(target, env) {
  if (target !== 'win32') {
    throw new PlatformConfigError('UNSUPPORTED_TARGET', `Sundial Courier Desk only supports the Windows desktop target (received ${String(target)}).`);
  }
  const source = env || {};
  const userProfile = (source.USERPROFILE || '').trim();
  if (!userProfile) {
    throw new PlatformConfigError('MISSING_ENVIRONMENT', 'Cannot locate desktop folders for win32: environment variable USERPROFILE is not set.');
  }
  const roaming = (source.APPDATA || '').trim() || path.win32.join(userProfile, 'AppData', 'Roaming');
  const local = (source.LOCALAPPDATA || '').trim() || path.win32.join(userProfile, 'AppData', 'Local');
  return Object.freeze({
    target: 'win32',
    label: displayTarget('win32'),
    configRoot: path.win32.join(roaming, APP_DIR_NAME),
    archiveRoot: path.win32.join(local, APP_DIR_NAME, 'Archive'),
    lineEnding: '\r\n',
    pathSeparator: '\\',
    caseSensitive: false,
    primaryModifier: 'ctrl',
    shortcutLabel: 'Ctrl',
    shortcutText: 'Ctrl + Enter',
    revealLabel: 'Show in Explorer',
  });
}

/** Resolve the current host. Only Windows can host this version of the desk. */
function hostTarget(platform = process.platform) {
  if (platform !== 'win32') {
    throw new PlatformConfigError('UNSUPPORTED_TARGET', `Sundial Courier Desk only supports the Windows desktop target (this host is ${platform}).`);
  }
  return 'win32';
}

/** The subset of the profile that is safe and useful to expose to the UI. */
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
  APP_DIR_NAME,
  SUPPORTED,
  PlatformConfigError,
  resolvePlatform,
  hostTarget,
  publicPlatform,
};
