// Decodes one HEIC photo on its own thread. Used where the system cannot open HEIC by itself (Windows, Linux).
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {parentPort, workerData} from 'node:worker_threads';

const {HeifDecoder} = createRequire(import.meta.url)('libheif-js/wasm-bundle');

const [picture] = new HeifDecoder().decode(fs.readFileSync(workerData.file));
if (!picture) throw new Error('no picture inside');
const width = picture.get_width();
const height = picture.get_height();
const {data} = await new Promise((resolve, reject) =>
  picture.display({data: new Uint8ClampedArray(width * height * 4), width, height}, (r) => (r ? resolve(r) : reject(new Error('damaged picture')))),
);

// iPhones store colours in the wider Display P3 range, screens and videos expect sRGB
if (workerData.wideColours) {
  const toLight = Float32Array.from({length: 256}, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
  const toByte = Uint8ClampedArray.from({length: 4097}, (_, i) => 255 * (i / 4096 <= 0.0031308 ? (12.92 * i) / 4096 : 1.055 * (i / 4096) ** (1 / 2.4) - 0.055));
  const byte = (x) => toByte[x <= 0 ? 0 : x >= 1 ? 4096 : Math.round(x * 4096)];
  for (let i = 0; i < data.length; i += 4) {
    const r = toLight[data[i]];
    const g = toLight[data[i + 1]];
    const b = toLight[data[i + 2]];
    data[i] = byte(1.2249 * r - 0.2247 * g);
    data[i + 1] = byte(-0.042 * r + 1.0419 * g);
    data[i + 2] = byte(-0.0197 * r - 0.0786 * g + 1.0979 * b);
  }
}
parentPort.postMessage({data, width, height}, [data.buffer]);
