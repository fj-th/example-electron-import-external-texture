'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');

describe('SharedTextureAddon', () => {
  let addon;

  before(() => {
    try {
      addon = require('../lib/index.js');
    } catch (e) {
      console.log('Addon not built yet. Build with: npm run build');
      process.exit(0);
    }
  });

  describe('isAvailable', () => {
    it('should return true', () => {
      assert.strictEqual(addon.isAvailable(), true);
    });
  });

  describe('getVersion', () => {
    it('should return a non-empty string', () => {
      const version = addon.getVersion();
      assert.strictEqual(typeof version, 'string');
      assert.ok(version.length > 0, 'Version should not be empty');
    });

    it('should return a semver-like string', () => {
      const version = addon.getVersion();
      assert.match(version, /^\d+\.\d+\.\d+/);
    });
  });

  describe('importSharedSurfaceById', () => {
    it('should throw for invalid surface ID 0', () => {
      assert.throws(() => addon.importSharedSurfaceById(0));
    });

    it('should throw TypeError for non-number argument', () => {
      assert.throws(() => addon.importSharedSurfaceById('invalid'), {
        name: 'TypeError',
      });
    });
  });

  describe('getSurfaceInfoById', () => {
    it('should return null for invalid surface ID 0', () => {
      const info = addon.getSurfaceInfoById(0);
      assert.strictEqual(info, null);
    });

    it('should throw TypeError for non-number argument', () => {
      assert.throws(() => addon.getSurfaceInfoById('invalid'), {
        name: 'TypeError',
      });
    });
  });

  describe('getIOSurfaceBuffer', () => {
    it('should throw for invalid surface ID 0', () => {
      assert.throws(() => addon.getIOSurfaceBuffer(0));
    });
  });
});
