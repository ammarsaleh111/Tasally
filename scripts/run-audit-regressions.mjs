import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { suites } = JSON.parse(readFileSync(new URL('../tests/audit/manifest.json',import.meta.url),'utf8'));
const selected = suites.filter(suite => !process.argv.includes('--required') || suite.required);
if (!selected.length) { console.log('No fixed audit suites have been promoted yet.'); process.exit(0); }
const files = selected.map(suite => 'tests/audit/' + suite.file);
console.log('Audit suites:', selected.map(suite => suite.ids.join(', ')).join('; '));
const run = spawnSync(process.execPath,[require.resolve('tsx/cli'),'--test','--test-force-exit',...files],{stdio:'inherit',env:{...process.env,NODE_ENV:'test'},timeout:120000});
if (run.error) { console.error(run.error.message); process.exit(1); }
process.exit(run.status ?? 1);
