import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

test('generates the PWA favicon and both app icon sizes', () => {
  const directory = mkdtempSync(join(tmpdir(), 'pulse-pwa-'));
  const script = fileURLToPath(
    new URL('../../../scripts/generate-pwa-icons.mjs', import.meta.url)
  );

  try {
    execFileSync(process.execPath, [script], { cwd: directory });

    const generatedSvg = readFileSync(
      join(directory, 'public', 'favicon.svg'),
      'utf8'
    );
    const committedSvg = readFileSync(
      new URL('../../../public/favicon.svg', import.meta.url),
      'utf8'
    );
    expect(generatedSvg).toBe(committedSvg.replace(/\r\n/g, '\n'));

    for (const size of [192, 512]) {
      const generated = readFileSync(
        join(directory, 'public', `icon-${size}.png`)
      );
      expect(generated.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(generated.readUInt32BE(16)).toBe(size);
      expect(generated.readUInt32BE(20)).toBe(size);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
