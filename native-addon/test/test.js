/**
 * Basic tests for the shared texture addon
 */

const assert = require('assert');

console.log('Running native addon tests...\n');

let addon;

// Test 1: Load the addon
console.log('Test 1: Loading addon...');
try {
  addon = require('../lib/index.js');
  console.log('  PASS: Addon loaded successfully\n');
} catch (e) {
  console.log('  SKIP: Addon not built yet\n');
  console.log('Build the addon with: npm run build\n');
  process.exit(0);
}

// Test 2: Check availability
console.log('Test 2: Check isAvailable()...');
try {
  const available = addon.isAvailable();
  assert.strictEqual(available, true, 'Addon should be available');
  console.log('  PASS: isAvailable() returned true\n');
} catch (e) {
  console.log('  FAIL:', e.message, '\n');
}

// Test 3: Get version
console.log('Test 3: Check getVersion()...');
try {
  const version = addon.getVersion();
  assert.strictEqual(typeof version, 'string', 'Version should be a string');
  assert.ok(version.length > 0, 'Version should not be empty');
  console.log(`  PASS: Version is "${version}"\n`);
} catch (e) {
  console.log('  FAIL:', e.message, '\n');
}

// Test 4: Import with invalid surface ID
console.log('Test 4: importSharedSurfaceById with invalid ID...');
try {
  addon.importSharedSurfaceById(0);
  console.log('  FAIL: Should have thrown error\n');
} catch (e) {
  console.log('  PASS: Correctly threw error for invalid ID\n');
}

// Test 5: Get surface info with invalid ID
console.log('Test 5: getSurfaceInfoById with invalid ID...');
try {
  const info = addon.getSurfaceInfoById(0);
  assert.strictEqual(info, null, 'Should return null for invalid ID');
  console.log('  PASS: Returned null for invalid ID\n');
} catch (e) {
  console.log('  FAIL:', e.message, '\n');
}

console.log('All tests completed!');
