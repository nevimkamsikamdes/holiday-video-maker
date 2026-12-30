// Extras that only a Mac has: Apple's on-device recognition of people and sounds. Nothing leaves the computer.
import fs from 'node:fs';
import path from 'node:path';
import {MAC, TOOLS, run} from './core.mjs';

let ready;
/** True on a Mac with Apple's command line tools. Asking xcode-select never opens the "install developer tools" window. */
export const hasSwift = () =>
  (ready ??= (async () => {
    if (!MAC) return false;
    const {code, stdout} = await run('xcode-select', ['-p'], {check: false}).catch(() => ({code: 1}));
    return code === 0 && fs.existsSync(stdout.trim());
  })());
export const swift = async (script, args) => (await run('xcrun', ['swift', path.join(TOOLS, 'mac', script), ...args])).stdout;
