'use strict';

// Initialize the database (runs schema, prints status)
const db = require('./index');

const tables = db.prepare(
  "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
).all();

console.log('RustBuddy DB initialized at', require('../config').db.path);
console.log('Tables:', tables.map(t => t.name).join(', '));
