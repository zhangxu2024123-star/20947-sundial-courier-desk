'use strict';
// Small RFC 4180-style record reader. It is deliberately platform-neutral:
// LF, CRLF and lone CR record terminators are all recognised, as is a UTF-8
// BOM written by spreadsheet tools. Quoted fields may contain commas, escaped
// double quotes and embedded line breaks.

const MANIFEST_COLUMNS = Object.freeze(['id', 'zone', 'customer', 'window', 'parcels', 'kg', 'note']);
const ZONES = Object.freeze(['North Quay', 'Old Mill', 'Glasshouse', 'Lantern Hill']);

class CsvSyntaxError extends Error {
  constructor(message, line, column) {
    super(message);
    this.name = 'CsvSyntaxError';
    this.code = 'CSV_SYNTAX';
    this.line = line;
    this.column = column;
  }
}

/**
 * @param {string} text
 * @param {{delimiter?: string}} [options]
 * @returns {{records: string[][], lineCount: number}}
 */
function readCsvRecords(text, options = {}) {
  if (typeof text !== 'string') throw new TypeError('CSV input must be a string');
  const delimiter = options.delimiter || ',';
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const records = [];
  let record = [];
  let field = '';
  let inQuotes = false;
  let justClosedQuote = false;
  let atFieldStart = true;
  let line = 1;
  let recordLine = 1;
  let column = 0;
  let i = 0;

  const finishField = () => {
    record.push(field);
    field = '';
    justClosedQuote = false;
    atFieldStart = true;
    column += 1;
  };
  const finishRecord = () => {
    finishField();
    // Ignore rows that are physically blank (one empty, unquoted field).
    if (!(record.length === 1 && record[0] === '' && !justClosedQuote)) {
      records.push({ line: recordLine, fields: record });
    }
    record = [];
    recordLine = line;
    column = 0;
  };
  const bumpLine = () => {
    line += 1;
    recordLine = line;
  };

  while (i < input.length) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        justClosedQuote = true;
        atFieldStart = false;
        i += 1;
        continue;
      }
      if (ch === '\r' && input[i + 1] === '\n') {
        field += '\n';
        line += 1;
        i += 2;
        continue;
      }
      if (ch === '\r' || ch === '\n') {
        field += '\n';
        line += 1;
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      if (field.length !== 0 || justClosedQuote) {
        throw new CsvSyntaxError(`Unexpected quote in unquoted field at line ${line}, column ${column + 1}`, line, column + 1);
      }
      inQuotes = true;
      atFieldStart = false;
      i += 1;
      continue;
    }
    if (justClosedQuote && ch !== delimiter && ch !== '\r' && ch !== '\n') {
      throw new CsvSyntaxError(`Unexpected text after closing quote at line ${line}, column ${column + 1}`, line, column + 1);
    }
    if (ch === delimiter) {
      finishField();
      i += 1;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && input[i + 1] === '\n') {
        i += 2;
      } else {
        i += 1;
      }
      finishRecord();
      line += 1;
      recordLine = line;
      continue;
    }
    field += ch;
    atFieldStart = false;
    i += 1;
  }

  if (inQuotes) {
    throw new CsvSyntaxError(`Unterminated quoted field starting on line ${recordLine}`, recordLine, column + 1);
  }
  // Flush the last record. A trailing record terminator leaves an empty row,
  // which must not be treated as data.
  if (field.length !== 0 || record.length !== 0 || justClosedQuote) {
    finishField();
    if (!(record.length === 1 && record[0] === '')) records.push({ line: recordLine, fields: record });
  }
  const lines = [];
  for (const entry of records) {
    Object.defineProperty(entry.fields, '__line', { value: entry.line, enumerable: false });
    lines.push(entry.fields);
  }
  return { records: lines, lineCount: line };
}

/** Parse just the CSV grammar, returning records plus their source line. */
function parseCsv(text) {
  const { records } = readCsvRecords(text);
  return records.map((fields) => ({ line: fields.__line, fields: Array.from(fields) }));
}

function validateManifestRow(fields, line) {
  const problems = [];
  const [id, zone, customer, window, parcelsRaw, kgRaw, note] = fields;
  if (!/^SD-\d{4}$/.test(id)) problems.push({ line, field: 'id', message: 'Order id must look like SD-1401.' });
  if (!ZONES.includes(zone)) problems.push({ line, field: 'zone', message: `Zone must be one of: ${ZONES.join(', ')}.` });
  const name = (customer || '').trim();
  if (name.length < 2 || name.length > 80) problems.push({ line, field: 'customer', message: 'Customer must be 2-80 characters.' });
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(window || '');
  if (!timeMatch) {
    problems.push({ line, field: 'window', message: 'Window must be HH:MM-HH:MM in 24-hour time.' });
  } else if (Number(timeMatch[1]) * 60 + Number(timeMatch[2]) >= Number(timeMatch[3]) * 60 + Number(timeMatch[4])) {
    problems.push({ line, field: 'window', message: 'Window must end after it starts.' });
  }
  if (!/^[1-6]$/.test(parcelsRaw || '')) problems.push({ line, field: 'parcels', message: 'Parcels must be a whole number from 1 to 6.' });
  const kg = Number(kgRaw);
  if (!/^\d+(\.\d{1,2})?$/.test(kgRaw || '') || !Number.isFinite(kg) || kg <= 0 || kg > 60) {
    problems.push({ line, field: 'kg', message: 'Weight must be a positive number up to 60 with at most two decimals.' });
  }
  if (!note || note.length > 280 || note.trim() !== note) problems.push({ line, field: 'note', message: 'Note is required, up to 280 characters, without leading/trailing spaces.' });
  if (problems.length) return { ok: false, problems };
  return {
    ok: true,
    order: {
      id,
      zone,
      customer: name,
      window,
      parcels: Number(parcelsRaw),
      kg,
      note,
      assignedCourierId: null,
      dispatched: false,
      dispatchOrder: null,
    },
  };
}

/**
 * Validate a courier manifest. Any malformed row rejects the whole manifest;
 * duplicate ids within the manifest are harmless and only the first is kept.
 */
function parseManifest(text) {
  let records;
  try {
    records = parseCsv(text);
  } catch (error) {
    if (error instanceof CsvSyntaxError) {
      return { ok: false, problems: [{ line: error.line, field: 'csv', message: error.message }] };
    }
    throw error;
  }
  if (records.length === 0) {
    return { ok: false, problems: [{ line: 1, field: 'header', message: 'The manifest is empty. Paste the header row and at least one order.' }] };
  }
  const header = records[0].fields;
  const normalizedHeader = header.map((name) => String(name).trim().toLowerCase());
  if (normalizedHeader.length !== MANIFEST_COLUMNS.length || normalizedHeader.some((name, index) => name !== MANIFEST_COLUMNS[index])) {
    return {
      ok: false,
      problems: [{ line: records[0].line, field: 'header', message: `Header must be exactly: ${MANIFEST_COLUMNS.join(',')}` }],
    };
  }
  if (records.length === 1) {
    return { ok: false, problems: [{ line: records[0].line, field: 'rows', message: 'The manifest contains a header but no orders.' }] };
  }
  const problems = [];
  const orders = [];
  const seen = new Set();
  const inFileDuplicates = [];
  let maxParcels = 6;
  let maxKg = 60;
  for (const record of records.slice(1)) {
    const fields = record.fields;
    if (fields.length !== MANIFEST_COLUMNS.length) {
      problems.push({ line: record.line, field: 'row', message: `Expected ${MANIFEST_COLUMNS.length} columns, received ${fields.length}.` });
      continue;
    }
    const result = validateManifestRow(fields, record.line);
    if (!result.ok) {
      problems.push(...result.problems);
      continue;
    }
    const order = result.order;
    if (order.parcels > maxParcels) {
      problems.push({ line: record.line, field: 'parcels', message: 'Parcels must be a whole number from 1 to 6.' });
      continue;
    }
    if (order.kg > maxKg) {
      problems.push({ line: record.line, field: 'kg', message: 'Weight must be a positive number up to 60 with at most two decimals.' });
      continue;
    }
    if (seen.has(order.id)) {
      inFileDuplicates.push(order.id);
      continue;
    }
    seen.add(order.id);
    orders.push(order);
  }
  if (problems.length) return { ok: false, problems };
  return { ok: true, orders, inFileDuplicates };
}

module.exports = { MANIFEST_COLUMNS, ZONES, CsvSyntaxError, parseCsv, readCsvRecords, parseManifest };
