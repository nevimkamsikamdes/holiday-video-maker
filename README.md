# Holiday video maker

**Drop in the photos and videos from a trip. Claude picks, cuts, animates and hands you the finished film.**

*[Česky](README.cs.md)*

<img src="docs/images/all-aboard.gif" alt="Four friends jump on board a ship one after the other and sail from Lisbon to Madeira" width="240" align="right">

After every holiday there are hundreds of photos and videos on the phones, and nobody ever makes a film out of them. This project does it for you. You put everything into one folder, unsorted. You answer four questions and write two sentences about what happened. [Claude Code](https://claude.com/claude-code) does the rest on your own computer.

You don't need to know anything about editing films or about programming.

**[Watch the demo film](#the-demo-film)** (45 seconds, with sound).

## What you get

- **A real film, not a slide show.** The best moments cut to the beat of the music, with slow motion, split screens, polaroids, maps and texts in your language. Upright for the phone, wide for the TV or square.
- **Everybody is in it.** Your friends are cut out of the photos, introduced by name, and at every move they jump on board the ship, plane, train, bus, camper van or car.
- **The whole trip on a map**, with all stops and kilometres.
- **As long as you like:** one minute, 3 to 4 minutes, or 8 to 10 minutes with chapters. Claude tells you what your photos are enough for.
- **The real sound** when somebody laughs or says something. The music steps back.
- **No rubbish.** Screenshots, receipts and blurred photos stay out.
- **Changes in plain words.** "The music is too loud", "leave out the photo with the hat". You get a new version, the old one stays.

<img src="docs/images/scenes.webp" alt="Six pictures from the demo film: the title, a plane, three polaroids, a person introduced by name, the map of the trip and a wall of photos">

## The demo film

It is made of drawings, so that nobody's private photos are in here. Yours will show your own photos and videos. The player starts without sound, switch it on at the bottom. If you see no player here, [download the film](docs/demo.mp4).

https://github.com/user-attachments/assets/c95f4824-e686-4845-8e69-098344ea3554

## What you need

- A computer with Windows 10 or 11, or a Mac.
- The [Claude app](https://claude.com/download) with a paid plan (Pro, Max, Ultra, Team or Enterprise).
- [Node.js](https://nodejs.org), the version marked LTS. Install it with all settings as offered.
- Free space on the disk: 1 GB for the tools and about as much again as your photos and videos take.

## How to start

1. **Get this project.** Click the green button **Code** at the top of this page, then **Download ZIP**, and unpack it, for example in Downloads. Not in OneDrive, iCloud or Dropbox, they would upload all your photos. Desktop and Documents often belong to them. If you know git: `git clone https://github.com/nevimkamsikamdes/holiday-video-maker.git`
2. **Open it in Claude.** In the Claude app click the **Code** tab, choose **Local** below the message field, then **Open folder…**, and pick the unpacked folder, the one with `drop-here` and `finished` directly in it (Windows likes to unpack a folder inside a folder). Claude asks whether you trust it.
3. **Write:** `Make a video of my holiday.`

Claude downloads what it needs (only the first time, it takes a few minutes), opens the folder `drop-here` for your photos and then asks:

| Question | For example |
|---|---|
| Which film? | one minute, 3 to 4 minutes, 8 to 10 minutes, or a short and a long one |
| Where will you watch it? | on a phone, on a TV, in a feed |
| Which music? | your own song, a simple one that Claude makes, or a text for Suno |
| Shall the people appear by name? | yes, or only the shots |

Then you tell it in your own words where you were, what happened, what must be in the film, what must not, and who is who. If you write `go`, Claude decides everything itself.

Now it works alone. A film of one minute takes about an hour, a long one several hours. Leave the computer on and the app open. The film waits in the folder `finished`.

## Tips

- **Original files make the best film.** Take the photos off the phone with a cable, or export the originals from Photos or Google Photos. Copies from WhatsApp are small and have lost their date and place. Zip files can go straight into `drop-here`.
- **Get the photos of the others too.** Otherwise the one who takes the pictures is missing in the film.
- **Music makes half of the film.** Put a song you like into `drop-here`. If you want to publish the film, you need the right to use that song. The songs that Claude makes are free to use anywhere, but they are simple.
- **Your own voice** beats every computer voice. Say a line into the voice recorder of your phone, a few times, and put the recording into `drop-here/voice`.
- **It uses a lot of your plan.** Small models look through all the photos, but the film is directed by the strongest one. If your limit runs out, Claude goes on later where it stopped. To save, tell Claude: "Make the film with less effort".

## What happens with your photos

Everything is stored and calculated on your computer. No photo, video or film goes to any website, and git ignores the folders with your files, so you can't publish them by accident either.

**Claude has to see your pictures to choose from them.** It gets small copies of the photos and single frames of the videos, with their dates and places, just as if you attached them to a chat. The privacy settings of your Claude account apply to them. What you don't want to show to Claude does not belong into `drop-here`.

Claude never changes your original files. It cuts and draws around your pictures, it does not invent any and does not alter faces.

## Windows and Mac

The films look the same on both. These things differ:

| | Mac | Windows |
|---|---|---|
| Cutting people out of photos | with the tools of the Mac, or like on Windows | with a free model, Claude asks before it downloads the 330 MB |
| Finding the good places in the sound | speech, laughter, cheering | speech |
| Music and sounds | also those of iMovie, if you have it | your songs and the ones that Claude makes |
| Emoji | those of Apple | those of Google |

## When something does not work

- **Claude can't find Node.js:** install it, then close the Claude app completely and open it again.
- **Is it the project or my photos?** Tell Claude: "Make the demo film". It is made of drawings and shows whether everything works. A fast computer needs a minute or two for it, an old one without a graphics card up to half an hour.
- **Something else:** open an [issue](https://github.com/nevimkamsikamdes/holiday-video-maker/issues). Please don't attach private photos.

## For those who want to look inside

[CLAUDE.md](CLAUDE.md) holds the rules, [the skill `make-video`](.claude/skills/make-video/SKILL.md) the way from the photos to the film, [.claude/agents](.claude/agents) the two helpers and the director. The director writes one list per film, [docs/EDITING.md](docs/EDITING.md) describes it, [docs/example.json](docs/example.json) is the one of the demo film. The tools in `tools` turn the list into a film with [Remotion](https://remotion.dev) and [FFmpeg](https://ffmpeg.org).

```
npm install
node tools/demo.mjs
npm test
```

## Licence

[MIT](LICENSE): use it, change it, share it, for free.

It builds on other projects with licences of their own, see [THIRD-PARTY.md](THIRD-PARTY.md). One is worth knowing: Remotion, which draws the films, is free for private people, for companies with up to three people and for non-profits. Larger companies need a [paid licence](https://remotion.dev/license).

This is a hobby project. It has nothing to do with Anthropic, except that Claude does all the work.
