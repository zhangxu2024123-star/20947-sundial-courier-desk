'use strict';
// Target-aware platform vocabulary. Business code never reads process.platform
// directly: callers inject a target name and an environment snapshot. That
// keeps the desktop main process, the Node harness and unit tests identical.

const path = require('node:path');

const APP_DIR_NAME = 'SundialDesk';
const LINUX_DIR_NAME = 'sundial-desk';
const SUPPORTED = Object.freeze(['win32', 'darwin', 'linux']);

class PlatformConfigError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'PlatformConfigError';
    this.code = code;
  }
}

function requireEnv(env, key, target) {
  const value = env && typeof env[key] === 'string' ? env[key].trim() : '';
  if (!value) {
    throw new PlatformConfigError(
      'MISSING_ENVIRONMENT',
      `Cannot locate desktop folders for ${target}: environment variable ${key} is not set.`
    );
  }
  return value;
}

function displayTarget(target) {
  return target === 'win32' ? 'Windows' : target === 'darwin' ? 'macOS' : 'Linux';
}

/**
 * Build the complete platform profile for a target.
 * @param {'win32'|'darwin'|'linux'} target
 * @param {Record<string,string|undefined>} env
 */
function resolvePlatform(target, env) {
  if (!SUPPORTED.includes(target)) {
    throw new PlatformConfigError('UNSUPPORTED_TARGET', `Unsupported platform target: ${String(target)}`);
  }
  const source = env || {};
  let configRoot;
  let archiveRoot;
  let lineEnding;
  let shortcutLabel;
  let primaryModifier;
  let revealLabel;
  let pathSeparator;
  let caseSensitive;

  if (target === 'win32') {
    const home = requireEnv(source, 'USERPROFILE', target);
    const roaming = (source.APPDATA || '').trim() || path.win32.join(home, 'AppData', 'Roaming');
    const local = (source.LOCALAPPDATA || '').trim() || path.win32.join(home, 'AppData', 'Local');
    configRoot = path.win32.join(roaming, APP_DIR_NAME);
    archiveRoot = path.win32.join(local, APP_DIR_NAME, 'Archive');
    lineEnding = '\r\n';
    shortcutLabel = 'Ctrl';
    primaryModifier = 'ctrl';
    revealLabel = 'Show in Explorer';
    pathSeparator = '\\';
    caseSensitive = false;
  } else if (target === 'darwin') {
    const home = requireEnv(source, 'HOME', target);
    configRoot = path.posix.join(home, 'Library', 'Application Support', APP_DIR_NAME);
    archiveRoot = path.posix.join(configRoot, 'Archive');
    lineEnding = '\n';
    shortcutLabel = '⌘';
    primaryModifier = 'meta';
    revealLabel = 'Reveal in Finder';
    pathSeparator = '/';
    caseSensitive = false;
  } else {
    const home = requireEnv(source, 'HOME', target);
    const xdgConfig = (source.XDG_CONFIG_HOME || '').trim();
    const xdgData = (source.XDG_DATA_HOME || '').trim();
    const configHome = path.posix.isAbsolute(xdgConfig) ? xdgConfig : path.posix.join(home, '.config');
    const dataHome = path.posix.isAbsolute(xdgData) ? xdgData : path.posix.join(home, '.local', 'share');
    configRoot = path.posix.join(configHome, LINUX_DIR_NAME);
    archiveRoot = path.posix.join(dataHome, LINUX_DIR_NAME, 'archive');
    lineEnding = '\n';
    shortcutLabel = 'Ctrl';
    primaryModifier = 'ctrl';
    revealLabel = 'Show in Files';
    pathSeparator = '/';
    caseSensitive = true;
  }

  return Object.freeze({
    target,
    label: displayTarget(target),
    configRoot,
    archiveRoot,
    lineEnding,
    pathSeparator,
    caseSensitive,
    primaryModifier,
    shortcutLabel,
    shortcutText: `${shortcutLabel} + Enter`,
    revealLabel,
  });
}

/** Resolve the current host, mapping unsupported POSIX hosts explicitly. */
function hostTarget(platform = process.platform) {
  return SUPPORTED.includes(platform) ? platform : 'linux';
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
  LINUX_DIR_NAME,
  SUPPORTED,
  PlatformConfigError,
  resolvePlatform,
  hostTarget,
  publicPlatform,
};
