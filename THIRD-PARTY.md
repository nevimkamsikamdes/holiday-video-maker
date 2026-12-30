# What this project builds on

The [licence](LICENSE) covers everything in this repository: the tools, the drawings, the animations, the sound effects, the music and the rules for Claude. All of that was made for it.

The programs below are not part of the repository. The setup downloads them to your computer, each one under its own licence.

| What | What for | Licence |
|---|---|---|
| [Remotion](https://remotion.dev) | draws the animations and the finished film | [Remotion licence](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md): free for private people, for companies with up to three people and for non-profits. Larger companies need a paid licence |
| [FFmpeg](https://ffmpeg.org), downloaded by [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static) | reads and writes videos and sound | GPL 3 |
| [sharp](https://sharp.pixelplumbing.com) with libvips | reads and shrinks photos | Apache 2.0, LGPL 3 |
| [libheif-js](https://github.com/catdad-experiments/libheif-js) | reads iPhone photos on Windows and Linux | LGPL 3 |
| [exifr](https://github.com/MikeKovarik/exifr) | reads the date and place of photos | MIT |
| [React](https://react.dev) | describes the animations | MIT |
| [d3-geo](https://github.com/d3/d3-geo), [topojson-client](https://github.com/topojson/topojson-client), [world-atlas](https://github.com/topojson/world-atlas) | the maps, with data from [Natural Earth](https://www.naturalearthdata.com) (public domain) | ISC |
| Fonts from [Fontsource](https://fontsource.org): Unbounded, Dela Gothic One, Titan One, Caveat Brush, VT323, Bricolage Grotesque, Noto Color Emoji | texts in the film | SIL Open Font License 1.1 |

Only when you ask for it with `node tools/setup.mjs --people`:

| What | What for | Licence |
|---|---|---|
| [BiRefNet lite](https://huggingface.co/onnx-community/BiRefNet_lite-ONNX) | cuts people out of photos | MIT |
| [Silero VAD](https://huggingface.co/onnx-community/silero-vad) | finds speech in videos | MIT |
| [ONNX Runtime](https://onnxruntime.ai) | runs both of them on your computer | MIT |

On a Mac with iMovie the tools can use the songs and sounds that belong to iMovie. They stay on that Mac, are never part of this repository, and Apple's licence for iMovie applies to them.
