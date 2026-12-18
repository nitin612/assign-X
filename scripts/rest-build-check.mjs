#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const OUT = join(process.cwd(), '.rest-check');
const MARKERS = ['http://localhost:3000', 'Demo mode', 'Demo credentials', 'assignx.demo', 'rzp_test_demo'];

rmSync(OUT, { recursive: true, force: true });
execSync(`npx vite build --mode rest --outDir "${OUT}" --emptyOutDir --logLevel error`, {
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_BACKEND_MODE: 'rest',
    VITE_API_BASE_URL: 'https://api.example.test/api/v1',
  },
});

const findings = [];
function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full);
      continue;
    }
    if (entry.endsWith('.map')) {
      findings.push(`${entry}: source map must not ship`);
      continue;
    }
    if (!/\.(js|html)$/.test(entry)) continue;
    const text = readFileSync(full, 'utf8');
    for (const marker of MARKERS) {
      if (text.includes(marker)) findings.push(`${entry}: contains "${marker}"`);
    }
  }
}
if (existsSync(OUT)) walk(OUT);
rmSync(OUT, { recursive: true, force: true });

if (findings.length) {
  console.error('rest-build-check failed:\n  ' + findings.join('\n  '));
  process.exit(1);
}
console.log('rest-build-check: clean');
