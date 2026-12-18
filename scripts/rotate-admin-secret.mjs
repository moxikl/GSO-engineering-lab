import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { parseEnv } from 'node:util';

const file = new URL('../.env.local', import.meta.url);
const temp = new URL('../.env.local.rotate', import.meta.url);
const original = readFileSync(file, 'utf8');
const pattern = /^\s*(?:export[ \t]+)?ADMIN_SESSION_SECRET[ \t]*=.*$/gm;
if (original.match(pattern)?.length !== 1) throw Error('Expected one ADMIN_SESSION_SECRET in .env.local');
const secret = randomBytes(48).toString('hex');
const updated = original.replace(pattern, line => line.slice(0, line.indexOf('=') + 1) + secret);
if (parseEnv(updated).ADMIN_SESSION_SECRET !== secret ||
    parseEnv(updated).ADMIN_PASSWORD !== parseEnv(original).ADMIN_PASSWORD) throw Error('Invalid .env.local');
writeFileSync(temp, updated, { mode: 0o600, flag: 'wx' });
renameSync(temp, file);
console.log('Rotated ADMIN_SESSION_SECRET in .env.local. Recreate the API service to apply.');
