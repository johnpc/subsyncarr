import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { delimiter, join } from 'path';
import { generateAlassSubtitles } from '../generateAlassSubtitles';
import { generateAutosubsyncSubtitles } from '../generateAutosubsyncSubtitles';
import { generateFfsubsyncSubtitles } from '../generateFfsubsyncSubtitles';

// Stands in for each engine: records the arguments it received, one per line.
const FAKE_ENGINE = '#!/bin/sh\nprintf \'%s\\n\' "$@" > "$ARGS_FILE"\n';

const FILE_NAMES = [
  ['command substitution', 'Movie $(touch marker)'],
  ['backticks', 'Movie `touch marker`'],
  ['a double quote that closes the quoting', 'Movie" ; touch marker ; "'],
  ['a semicolon', 'Movie; touch marker'],
  ['single quotes', "Movie 'It's'"],
  ['spaces', 'Movie  with  spaces'],
  ['a variable reference', 'Movie $HOME'],
  ['a leading dash', '-Movie --help'],
];

const ENGINES = [
  {
    name: 'ffsubsync',
    generate: generateFfsubsyncSubtitles,
    args: (video: string, srt: string, output: string) => [video, '-i', srt, '-o', output],
  },
  {
    name: 'autosubsync',
    generate: generateAutosubsyncSubtitles,
    args: (video: string, srt: string, output: string) => [video, srt, output],
  },
  {
    name: 'alass',
    generate: generateAlassSubtitles,
    args: (video: string, srt: string, output: string) => [video, srt, output],
  },
];

describe.each(ENGINES)('$name with special characters in file names', ({ name, generate, args }) => {
  const originalEnv = process.env;
  const originalCwd = process.cwd();
  let scratch: string;
  let cwd: string;

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    scratch = mkdtempSync(join(tmpdir(), 'injection-test-'));
    const bin = join(scratch, 'bin');
    cwd = join(scratch, 'cwd');
    mkdirSync(bin);
    mkdirSync(cwd);
    writeFileSync(join(bin, name), FAKE_ENGINE);
    chmodSync(join(bin, name), 0o755);
    process.env = {
      ...originalEnv,
      PATH: `${bin}${delimiter}${originalEnv.PATH}`,
      ARGS_FILE: join(scratch, 'args'),
    };
    // An injected `touch marker` would land here.
    process.chdir(cwd);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    process.env = originalEnv;
    rmSync(scratch, { recursive: true, force: true });
    jest.restoreAllMocks();
  });

  it.each(FILE_NAMES)('passes %s through literally', async (_description, baseName) => {
    const video = join(scratch, `${baseName}.mkv`);
    const srt = join(scratch, `${baseName}.srt`);
    const output = join(scratch, `${baseName}.${name}.srt`);

    const result = await generate(srt, video);

    expect(readdirSync(cwd)).toEqual([]);
    expect(result.success).toBe(true);
    expect(existsSync(join(scratch, 'args'))).toBe(true);
    expect(readFileSync(join(scratch, 'args'), 'utf8')).toBe(`${args(video, srt, output).join('\n')}\n`);
  });
});
