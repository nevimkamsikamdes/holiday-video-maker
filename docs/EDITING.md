# The edit list

One JSON file describes a whole film. It lives in the work folder of a trip, for example `trips/2026-08-greece/work/edit-short.json`. A small complete one is [example.json](example.json), `node tools/demo.mjs` makes a film out of it.

| Command | What it does |
|---|---|
| `node tools/build.mjs LIST --plan` | checks the whole list, shows every scene with its number and time, tells whether the music is long enough. Takes a second, so use it after every change |
| `node tools/build.mjs LIST --part 5-12` | draws only scenes 5 to 12 into `work/part.mp4` |
| `node tools/build.mjs LIST finished/NAME-short-1.mp4` | the whole film |
| `node tools/build.mjs LIST finished/NAME-short-2.mp4 --sound` | keeps the picture from last time and mixes only the sound again |
| `node tools/check.mjs FILM trips/NAME/work/check-short-1` | sheets with two frames a second, loudness, silent, black and frozen places. `--transitions`, `--time` and `--frame` look closer |

Never run two builds at the same time. A finished film is never overwritten, every version gets a new name. A fast computer draws a film in about the time it lasts, an older one needs several times as long, so run it in the background. Prepared shots stay in `work/film` and are not prepared again.

Mistakes in the list are reported all at once, with the name that was probably meant. Lines that start with `CHECK:` are hints: the film would work, but look at the place. The check of the finished film writes `MISTAKE:` when something went wrong while drawing, then draw the film again under a new name.

A long film is easier to write in chapters: `"scenes": ["edit/start.json", "edit/islands.json"]`, each file holds a list of scenes.

## Time is counted in beats

Every length is in beats of the song that is playing, so a new song moves the whole cut to its own rhythm. Without music a beat is half a second. A scene without a length takes 2 beats. `"seconds": 3` is rounded to half a beat, `"exact": true` takes it literally. Where the song has its strong places shows `node tools/beats.mjs`.

## The top of the list

| Key | Meaning |
|---|---|
| `title` | saved inside the film |
| `format` | `portrait` 1080 x 1920 (usual), `landscape` 1920 x 1080, `square` 1080 x 1080, `feed` 1080 x 1350 |
| `language` | `en`, `de`, `cs`, `sk`, `pl`, `es`, `fr`, `it`, `nl`, `pt`: the few words that scenes write themselves (next stop, incoming call …) and the way numbers are written |
| `words` | the same words in another language or tone: `incoming`, `ended`, `decline`, `accept`, `message`, `nextStop`, `route` |
| `colors` | `main`, `second`, `third`, `dark`, `light` as `#rrggbb`. Take them from the holiday: the sea, a shirt, the flag |
| `pulse` | 1 = the picture jumps a little with the beat (usual), 0 = calm. See Calm films |
| `style` | `fun` (usual) or `film`, which adds the grain of a cinema film |
| `filter` | colours of all shots, written for ffmpeg: `eq=contrast=1.05:saturation=1.15` |
| `soundEffects` | `false` leaves out all automatic sounds. What stands in `sounds` still plays |
| `route` | all stops in order: `[{"name", "place" or "gps", "flag", "by", "via", "scenery"}]` |
| `crew`, `crewHeight` | people cut out of photos: `[{"file", "name", "height", "seat", "head"}]` |
| `music`, `scenes`, `layers`, `sounds` | below |

**Route.** `place` is a place from `work/shots.json` ("L3"), `gps` is `[latitude, longitude]`. `by` says how the people came to this stop: `ship` (also `ferry`, `boat`, `cruise`), `plane` (`flight`), `train`, `bus` (`coach`), `van` (`camper`, `motorhome`), `car` (`taxi`). `via` bends the line towards a point, so that a ship does not sail over land. `scenery` is what stands there: `island`, `beach`, `city`, `mountains`, `countryside`.

**Crew.** `file` is a picture in `work/people` without its ending. `name` may be missing when nobody wants names. `height` 1 is usual, a small child 0.6. `head` is `[middle, width]` of the head in percent, for hats. `crewHeight` is the height of the people on board, usually 304.

Whoever sits in the photo or is not on it down to the shoes gets a `seat`, for example `[48, 72]`: the point where they sit, in percent of the cut-out from its left and top edge. They then wait on a suitcase and sit on board. The suitcase is as high as the part of the picture under this point, so do not take the lower edge: 72 to 74 from the top is right for most. Such a picture shows less of a person, so make it smaller, otherwise the head is twice as large as the others: `height` 0.62 when it ends at the hips, 0.85 when it ends at the thighs.

## Music

`{"file", "fromScene", "toScene", "fromBeat", "volume", "fadeIn", "fadeOut", "phoneUntil"}`

- `file` is a name in the music folder of the trip, or a song of iMovie on a Mac (`node tools/beats.mjs imovie --min 60` lists those that last at least a minute). The name is enough, without its ending.
- `fromScene` and `toScene` are ids of scenes. Without `toScene` a song plays until the next one or to the end.
- `fromBeat`: songs often start quietly, begin where they get going.
- `phoneUntil`: until the end of that scene the music sounds like from a phone, then it opens up.
- `volume` in dB, fades in seconds. One song can stand in the list twice with different places.

## What all scenes have in common

`id`, `type` (`shot` when missing), `media`, `beats` or `seconds`, `transition`, `texts`, `pulse` and three keys for the sound: `sound` 0 to 1 plays what the camera recorded, `music` 0 to 1 says how loud the music stays meanwhile (0.2 when `sound` is 0.5 or more), `silence: true` stops the music. When somebody starts to speak only after a moment, `"music": 0.5` leaves no hole before it.

`media` is a number (`"P012"`, `"V003"`), an object, or a list of both. In the scenes `shot` and `kaleidoscope` these keys can also stand directly in the scene:

| Key | Meaning |
|---|---|
| `from`, `to` | which seconds of the video. Without them the best moment from the notes of the helpers |
| `speed`, `ramp` | speed 0.5 = slow motion. `ramp`: `even` (usual), `brake` starts fast and calms down, `launch` the other way round, `wave` fast at both ends |
| `trick` | `boomerang` (there and back, `span` seconds), `stutter` (a short piece three times), `freeze` (stands still at the end, `hold` = part of the scene), `reverse` |
| `center` | `[from the left, from the top]` in percent: what has to stay in the picture. Without it the place from the notes |
| `zoom` | 1.5 = closer. `rotate` 90, 180, 270 turns clockwise |
| `still` | one frame of the video at this second, used like a photo |
| `filter`, `sound` | only for this shot |

## Scenes

| Type | What it does |
|---|---|
| `shot` | one photo or video. `move`: `in`, `out`, `still`, `breathe`, `punch`, `left`, `right`, `up`, `down`; a wide photo with `left` or `right` is crossed from one side to the other. `frame: true` shows the whole photo in a white frame on its blurred copy. `textBehind` puts a large word behind the person (`textY`, `textColor`), `depth: true` lets the person step out of the photo |
| `montage` | quick shots in a row, `step` is the length of one (0.5). A text over all of it belongs into `layers` |
| `split` | 2 to 9 shots at once. `layout`: `rows`, `columns`, `grid`, `big`. With `step` they come one after the other |
| `polaroids` | up to 5 pictures on a pile, `captions`, `step`, `color` |
| `wall` | a moving wall of photos, best with 10 to 40. `darken` 0 to 1, `speed`, `move: "out"` |
| `sticker` | the person from the photo cut out on turning rays, `text`, `color`, `color2` |
| `title` | huge letters, the shots are visible only through them. `text` with `\n`, `sub`, `subColor`, `color` = the board, `step` = beats between lines, `flyThrough: false` = no flight through a letter at the end |
| `card` | a coloured card or a picture under texts, for chapters. `color`, `rays: true` |
| `stripes` | running stripes with a word, `text`, `icon` (an emoji between the words), `color`, `textColor`. Good for one beat of a new chapter |
| `travel` | **everybody jumps on board and the ship, plane, train, bus, van or car leaves for the next stop**, see below |
| `route` | the map of the whole trip with the vehicle, kilometres and all stops, see below |
| `map` | a quick flight between places: `stops` = names from `route`, places ("L3") or objects with `gps`; `by` can be any emoji. `hold`, `zoom`, `legBeats` |
| `cast` | everybody one after the other with a huge name. `keep` 62 = how much of the figure is visible in percent, 100 = all of it. `lines` `{"Mia": "…"}` only when the person asked for it |
| `call` | the screen of a phone call. `state`: `incoming` (accepted at the end), `ringing`, `decline`, `ended`. `name`, `sub`, `icon` or a second shot as the round picture; the first shot is the blurred background |
| `chat` | messages: `"messages": [{"text", "at", "who": "me"}]`, `name`, `sub`, `icon` |
| `kaleidoscope` | a colourful dream over a video. `pattern` 0 = waves, 3 to 6 = kaleidoscope, `strength`, `saturation`, `emoji`, `fadeIn`, `fadeOut` in beats |
| `rewind` | the film runs back like a video cassette. `moments` `[{"shot" or "scene", "from", "to", "weight"}]`, otherwise it chooses itself. The music has to play up to it |

The colours of all maps can be changed with `sea`, `sea2`, `land`.

### `travel`, everybody jumps on board

`{"type": "travel", "leg": 0, "beats": 12, "jump": 5, "heading": "All aboard!", "names": true}`. `leg` 0 is the way from the first stop of the `route` to the second, 1 the next one.

| Key | Meaning |
|---|---|
| `jump` | beats for all jumps together (2). To read the names, everybody needs about half a second |
| `hold` | beats after the arrival (0.75) |
| `heading`, `above`, `headingY` | the headline, a small line over it, their place from the top in percent (9 in a tall film, 4 in a wide one) |
| `names`, `namesAbove` | `true`: every name appears with its jump. A small line over the names |
| `next` | the words over the name of the next stop, instead of "Next stop" |
| `day` | handwriting over the headline, for example "day 3" |
| `sign` | written on the vehicle, for example the real name of the ship |
| `horn`, `hornVolume` | the word that comes out of the horn, its loudness in dB (−13) |
| `jumpers` | an emoji that jumps along: "🐬" |
| `luggage` | an emoji instead of the suitcase under those who have a `seat` |
| `extras` | a list of `night`, `fireworks`, `caps` (Santa hats), `late` (the last one misses the departure and jumps after it) |
| `crew` | other people than at the top of the list, when not everybody travels |

It takes about 7 seconds with names and 5 without. Change something every time: the headline, the words over the next stop, night, a dolphin.

### `route`, the map of the whole trip

`{"type": "route", "heading": "Our trip", "beats": 12, "hold": 4, "numbers": ["8 days", "3 countries"]}`. The vehicle goes through all stops of the `route`, at the end the whole way is visible with all names. The names find free places themselves.

| Key | Meaning |
|---|---|
| `heading`, `numbers` | the headline, lines at the bottom |
| `hold` | beats for the last view (2). With many stops give it 4, so that the names can be read |
| `km` | the whole distance, when the counted one is wrong |
| `closeUp` | how much closer the journey is than the last view (2.1) |
| `placeSize`, `vehicleSize` | how wide the signs of the stops (300) and the vehicle (470) are, in pixels. Smaller when the stops are close to each other |
| `shifts` | moves the sign of a stop during the journey: `{"Lisbon": [40, 0]}`, pixels to the right and down |
| `sign`, `crew` | as in `travel` |

## Texts

`texts` in a scene: `{"text", "style", "x", "y", "size", "color", "rotate", "at", "beats", "sound", "pulse"}`. `x` and `y` are the middle of the text in percent of the picture, `size` multiplies the usual size, `at` and `beats` are counted from the start of the scene. `\n` starts a new line, words in `*stars*` get the second colour. `"sound": null` keeps it silent.

| Style | Looks like |
|---|---|
| `big`, `playful`, `bold` | headlines |
| `hand` | handwriting. `arrow: true` or `[to the right, down]` from the middle of the text |
| `label`, `bubble` | a label, a speech bubble (`side`) |
| `place`, `stamp`, `badge` | a place with a pin (`sub`), a stamp (`sub`), a counter (`icon`, `number`) |
| `day` | "DAY 3" in the corner |
| `message` | a notification on a phone (`icon`, `sub` = sender) |
| `caption` | subtitles, every line is one screen and words light up. For what somebody says |
| `camera`, `vhs` | the display of an old camera or of a video recorder |
| `emoji`, `jiggle`, `wavy` | a large emoji, a text that rattles, rainbow letters |

`layers` are texts over several scenes: the same keys and `fromScene`, `toScene` or `beats`.

## Sounds

Transitions, texts and animations bring their own quiet sounds. Others go into `sounds`: `{"sound", "at": id of the scene, "shift": beats, "volume": dB, "length", "fadeIn", "fadeOut"}`, usually −8 dB.

Built in: `swish`, `swishShort`, `whoosh`, `hit`, `riser`, `pop`, `click`, `paper`, `glitch`, `wave`, `stamp`, `breath`, `ring`, `cellphone`, `busy`, `dial`, `horn`, `plane`, `engine`, `train`, `brakes`, `sea`, `splash`, `scratch`, `boing`, `drums`, `till`, `cymbal`, `timpani`. Only on a Mac with iMovie: `gulls`, `applause`, `cheer`, `crowd`, `dog`, `rooster`, `jungle`, `waterfall`.

Own recordings lie in `work/sounds` and are called by their name. `node tools/voice.mjs` turns a recording from a phone into a clean, lively line. A line in the film needs `"volume": 0`, and `"music": 0.2` or `"silence": true` in its scene.

## Transitions

A name, or `{"type", "direction", "length", "center", "color", "sound", "volume"}`. `direction` is where the picture goes: `left`, `right`, `up`, `down`, for `zoom` `in` or `out`. `length` is in frames, 30 are a second.

`whip`, `zoom`, `spin` fast camera; `wave`, `smoke`, `paper`, `page` soft or playful; `circle`, `cube`, `stripes` graphic, good for chapters; `tunnel` flies into the point `center` (a window, a phone, a door); `figure` the person jumps in before the picture behind them; `film`, `flash`, `glitch`, `dark`, `black`, `dissolve`, `cut`.

The best transition is already in the videos: something covers the camera, the picture gets black, somebody jumps into the water, a door opens. The helpers write these moments down as `BRIDGE`. Cut there and use `black`, `tunnel` or `cut`.

## Calm films

`"pulse": 0` at the top: nothing jumps with the beat. A long film should always be calm, a short one may dance. In a calm film leave out `punch`, `spin`, `glitch`, `flash` and the sounds `hit` and `drums`. A single scene can still get `"pulse": 1`, for a jump into the water or fireworks.

## What works

- A photo needs at least 2 seconds, a video 2.5 to 3.5, with a text half a second more. Nobody can see shorter shots. Usual for the others: a title 3.5 seconds, a card 1.5, a split 2.5 to 3, polaroids 1 for each picture and 1 at the end, the last map 6 to 7.
- `to` minus `from` is at most 1.25 times the length of the scene, otherwise the video runs too fast.
- A group of people on a wide photo does not fit into a tall film: `move` left or right, `frame`, `split` or `polaroids`.
- Set `center` so that nobody loses the head, a hand or a foot. Look at the result, not at the numbers.
- The original sound works only with an even speed and without a trick. Use it at no more than about six places where there really is something to hear.
- Never the same transition twice in a row, and never the same shot twice (except in the wall, the title or a recap). Another moment of a long video is another shot.
- A text never covers a face or another text. In landscape and square films a text takes more of the height: keep headings in the upper quarter.
- Clocks of action cameras are often hours off. Before sorting a day, compare the same place on both cameras.
- Check dates, places and distances in `work/shots.json` before writing them into the film.
- One hint about a soft crop does not matter, five do.
- You cannot hear the film. Measure it: about −14 LUFS and no silent holes. Say what was only measured.
