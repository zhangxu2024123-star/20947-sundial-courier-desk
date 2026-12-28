'use strict';
// Durable JSON state. Writes are atomic on POSIX and Windows: the previous
// snapshot is kept, the next one lands in a sibling temp file and is renamed
// over the live file. Corrupt snapshots are preserved for inspection and the
// desk starts again from the seed.

const fs = require('node:fs');
const path = require('node:path');

function createFileStore(filePath, options = {}) {
  const fsImpl = options.fs || fs;
  const backupSuffix = options.backupSuffix || '.bak';
  function load() {
    try {
      return JSON.parse(fsImpl.readFileSync(filePath, 'utf8'));
    } catch (error) {
      if (error && error.code === 'ENOENT') return null;
      if (error instanceof SyntaxError) {
        try {
          fsImpl.copyFileSync(filePath, filePath + '.corrupt-' + Date.now());
          fsImpl.renameSync(filePath, filePath + '.corrupt');
        } catch { /* best effort quarantine */ }
        return null;
      }
      throw error;
    }
  }
  function save(state) {
    fsImpl.mkdirSync(path.dirname(filePath), { recursive: true });
    const temp = filePath + '.next';
    fsImpl.writeFileSync(temp, JSON.stringify(state, null, 2), 'utf8');
    try {
      fsImpl.copyFileSync(filePath, filePath + backupSuffix);
    } catch { /* first save has no previous snapshot */ }
    fsImpl.renameSync(temp, filePath);
  }
  return { load, save, filePath };
}

module.exports = { createFileStore };
