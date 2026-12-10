import { expect, test } from 'bun:test';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dir, '..');

const PUNCTUATION = /[\p{P}\p{S}\p{Z}\p{Cf}\p{Co}]/u;

// The files git tracks or would add.
function keptFiles(): string[] {
  const listed = Bun.spawnSync(
    ['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: ROOT },
  );
  return [...new Set(listed.stdout.toString().split('\0'))].filter((path) => {
    try {
      return path !== '' && lstatSync(join(ROOT, path)).isFile();
    } catch {
      return false;
    }
  });
}

// The file as UTF-8 text; undefined for a binary file.
function textOf(path: string): string | undefined {
  const bytes = readFileSync(join(ROOT, path));
  if (bytes.includes(0)) {
    return undefined;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

test('text files use ASCII punctuation: \' and ", -, ... and >', () => {
  const found = keptFiles().flatMap((path) =>
    (textOf(path) ?? '')
      .split('\n')
      .flatMap((line, index) =>
        [...line]
          .filter((char) => char > '\x7F' && PUNCTUATION.test(char))
          .map(
            (char) =>
              `${path}:${String(index + 1)}: U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')} ${char}`,
          ),
      ),
  );
  expect(found).toEqual([]);
});

test('text files end with a newline, without which a patch is malformed', () => {
  const unended = keptFiles().filter((path) => {
    const text = textOf(path);
    return text !== undefined && text !== '' && !text.endsWith('\n');
  });
  expect(unended).toEqual([]);
});
