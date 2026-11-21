import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const testRoot = process.env.CLASS_ALBUM_TEST_ROOT ||= mkdtempSync(path.join(os.tmpdir(), 'class-album-e2e-'));
process.env.CLASS_ALBUM_DATA = path.join(testRoot, 'data');
process.env.CLASS_ALBUM_EXPORTS = path.join(testRoot, 'exports');

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 45_000,
  use: { channel: 'chrome', baseURL: 'http://127.0.0.1:43188', viewport: { width: 1440, height: 1000 }, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  webServer: {
    command: 'node --import tsx scripts/prepare-test.ts && node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 43188',
    url: 'http://127.0.0.1:43188',
    reuseExistingServer: false,
    timeout: 60_000,
    env: { CLASS_ALBUM_DATA: process.env.CLASS_ALBUM_DATA, CLASS_ALBUM_EXPORTS: process.env.CLASS_ALBUM_EXPORTS, CLASS_ALBUM_TEST_ROOT: testRoot },
  },
});
