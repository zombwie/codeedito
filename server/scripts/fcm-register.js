#!/usr/bin/env node
'use strict';

/**
 * Helper script for users to obtain Rust+ FCM credentials.
 * Wraps the upstream rustplus.js fcm-register tool. The output is a
 * JSON file that the user uploads (or pastes) into RustBuddy settings.
 */
const { spawn } = require('child_process');

const child = spawn('npx', ['--yes', '@liamcottle/rustplus.js', 'fcm-register'], {
  stdio: 'inherit',
});
child.on('exit', (code) => process.exit(code || 0));
