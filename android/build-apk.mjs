import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const androidDir = fileURLToPath(new URL('.', import.meta.url));
const password = readFileSync(resolve(androidDir, '.signing-password'), 'utf8').trim();
if (!password) throw new Error('Android signing password is empty.');

const result = spawnSync('npx', ['--yes', '@bubblewrap/cli@1.28.1', 'build'], {
  cwd: resolve(androidDir, 'twa'),
  env: {
    ...process.env,
    BUBBLEWRAP_KEYSTORE_PASSWORD: password,
    BUBBLEWRAP_KEY_PASSWORD: password,
  },
  stdio: 'inherit',
});

if (result.error) throw result.error;
process.exit(result.status ?? 1);
