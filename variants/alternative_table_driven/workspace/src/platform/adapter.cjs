'use strict';
// Alternative correct adapter: a table of desktop "dialects" plus two small
// root resolvers. Same public contract as the reference adapter, different
// shape: no long if/else chain over profile fields.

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

const DIALECTS = Object.freeze({
  win32: Object.freeze({
    label: 'Windows', lineEnding: '\r\n', pathSeparator: '\\', caseSensitive: false,
    primaryModifier: 'ctrl', shortcutLabel: 'Ctrl', revealLabel: 'Show in Explorer', dialect: path.win32,
  }),
  darwin: Object.freeze({
    label: 'macOS', lineEnding: '\n', pathSeparator: '/', caseSensitive: false,
    primaryModifier: 'meta', shortcutLabel: '⌘', revealLabel: 'Reveal in Finder', dialect: path.posix,
  }),
  linux: Object.freeze({
    label: 'Linux', lineEnding: '\n', pathSeparator: '/', caseSensitive: true,
    primaryModifier: 'ctrl', shortcutLabel: 'Ctrl', revealLabel: 'Show in Files', dialect: path.posix,
  }),
});

function valueFrom(env, key) {
  const raw = env && typeof env[key] === 'string' ? env[key] : '';
  return raw.trim();
}

function required(env, key, target) {
  const value = valueFrom(env, key);
  if (value === '') {
    throw new PlatformConfigError(
      'MISSING_ENVIRONMENT',
      `Cannot locate desktop folders for ${target}: environment variable ${key} is not set.`
    );
  }
  return value;
}

function rootsFor(target, env) {
  const dialect = DIALECTS[target];
  if (target === 'win32') {
    const home = required(env, 'USERPROFILE', target);
    const roaming = valueFrom(env, 'APPDATA') || path.win32.join(home, 'AppData', 'Roaming');
    const local = valueFrom(env, 'LOCALAPPDATA') || path.win32.join(home, 'AppData', 'Local');
    return {
      configRoot: path.win32.join(roaming, APP_DIR_NAME),
      archiveRoot: path.win32.join(local, APP_DIR_NAME, 'Archive'),
    };
  }
  const home = required(env, 'HOME', target);
  if (target === 'darwin') {
    const configRoot = path.posix.join(home, 'Library', 'Application Support', APP_DIR_NAME);
    return { configRoot, archiveRoot: path.posix.join(configRoot, 'Archive') };
  }
  const xdgConfig = valueFrom(env, 'XDG_CONFIG_HOME');
  const xdgData = valueFrom(env, 'XDG_DATA_HOME');
  const configHome = path.posix.isAbsolute(xdgConfig) ? xdgConfig : path.posix.join(home, '.config');
  const dataHome = path.posix.isAbsolute(xdgData) ? xdgData : path.posix.join(home, '.local', 'share');
  void dialect;
  return {
    configRoot: path.posix.join(configHome, LINUX_DIR_NAME),
    archiveRoot: path.posix.join(dataHome, LINUX_DIR_NAME, 'archive'),
  };
}

function resolvePlatform(target, env) {
  if (!SUPPORTED.includes(target)) {
    throw new PlatformConfigError('UNSUPPORTED_TARGET', `Unsupported platform target: ${String(target)}`);
  }
  const dialect = DIALECTS[target];
  const roots = rootsFor(target, env || {});
  return Object.freeze({
    target,
    label: dialect.label,
    configRoot: roots.configRoot,
    archiveRoot: roots.archiveRoot,
    lineEnding: dialect.lineEnding,
    pathSeparator: dialect.pathSeparator,
    caseSensitive: dialect.caseSensitive,
    primaryModifier: dialect.primaryModifier,
    shortcutLabel: dialect.shortcutLabel,
    shortcutText: `${dialect.shortcutLabel} + Enter`,
    revealLabel: dialect.revealLabel,
  });
}

function hostTarget(platform = process.platform) {
  return SUPPORTED.includes(platform) ? platform : 'linux';
}

const PUBLIC_KEYS = ['target', 'label', 'configRoot', 'archiveRoot', 'pathSeparator', 'primaryModifier', 'shortcutLabel', 'shortcutText', 'revealLabel'];

function publicPlatform(profile) {
  const out = {};
  for (const key of PUBLIC_KEYS) out[key] = profile[key];
  out.lineEnding = profile.lineEnding === '\r\n' ? 'CRLF' : 'LF';
  return out;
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
