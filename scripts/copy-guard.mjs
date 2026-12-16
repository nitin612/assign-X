#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(process.cwd(), 'src');
const findings = [];

const BAD_PATTERNS = [
  { name: 'em-dash', re: /\u2014/ },
  { name: 'escrow', re: /\bescrow\b/i },
  { name: 'ticket-code', re: /\b(?:PRJ|PAY|CR|SUP|AUTH|ACC|SUB|FR|NFR|SP|AX)-\d{2,4}\b/ },
  { name: 'internal-role-ui', re: /\b(?:Supervisor|QQD|doer|doers)\b/ },
];

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^\s*\/\/.*$/gm, ' ');
}

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(entry)) continue;
    // Skip wire/type definitions & service mappers where backend role enums (SUPERVISOR, DOER) or comments live
    if (full.includes('services\\types.ts') || full.includes('services/types.ts') || full.includes('services\\authService.ts') || full.includes('services/authService.ts')) continue;
    const raw = stripComments(readFileSync(full, 'utf8'));
    const lines = raw.split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const pat of BAD_PATTERNS) {
        if (pat.re.test(line)) {
          // Only flag internal-role-ui inside quoted strings or JSX text
          if (pat.name === 'internal-role-ui' && !/['"`>].*\b(?:Supervisor|QQD|doer|doers)\b/.test(line)) continue;
          findings.push(`${full.replace(process.cwd() + '\\', '').replace(process.cwd() + '/', '')}:${idx + 1} [${pat.name}] ${line.trim().slice(0, 90)}`);
        }
      }
    });
  }
}

walk(SRC);
if (findings.length) {
  console.error('copy-guard failed:\n' + findings.join('\n'));
  process.exit(1);
}
console.log('copy-guard: clean');
