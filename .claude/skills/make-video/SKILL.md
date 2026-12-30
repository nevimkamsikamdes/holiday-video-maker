---
name: make-video
description: Makes a film out of the photos and videos of a holiday, from the files in drop-here to the finished film, and changes finished films. Use it when somebody wants a video or film of a trip, has put files into drop-here, asks what to do first in this project, or wants something different in a film from the folder finished.
---

# Make a film of a holiday

Go through these steps in order. Talk to the person in their language, in plain words and in short messages. They do not need to know the names of tools or files, except where their photos go and where the film is.

When they write "go", "just do it" or anything similar, or give you a goal, ask nothing at all: take the recommended answers and say at the end what you chose.

If they only want a change in a finished film, go straight to step 8.

## 1. Get ready

Run `node tools/setup.mjs`. The first time it downloads the building blocks, which takes a few minutes, later it is done in a second.

If `node` is not found, the person needs Node.js (the version marked LTS from https://nodejs.org, all settings as offered). With their yes you can install it yourself: `winget install OpenJS.NodeJS.LTS` on Windows, `brew install node` on a Mac that has Homebrew. Afterwards they have to close and open this app once, so that it finds Node.

If the setup says that people cannot be cut out yet, keep it for question 4.

## 2. Bring the files in

If `drop-here` is empty, open the folder for them (`explorer drop-here` on Windows, which reports an error even when it worked, `open drop-here` on a Mac) and say: photos, videos, zip files and songs all go in there, everything at once, unsorted. The original files from the phone or camera are best, because messengers make them small and remove the date and place. Then wait.

Run `node tools/import.mjs greece` with the place as the name, or `trip` when you do not know the place yet. Year and month come from the photos, so the trip is then called `trips/2026-08-greece`. When more files arrive later, use this whole name: `node tools/import.mjs 2026-08-greece`.

Tell them in one sentence what arrived. The tool prints it: how many photos and videos, from which days. If it reports empty folders or files that cannot be read, say so.

## 3. Let the helpers look at everything

Run `node tools/preview.mjs trips/NAME`. It writes `work/jobs.json`. For every job start the agent named in `helper` in the background, up to eight at the same time. Its task has to say: which sheets to open, which numbers are on them, the file for the notes, and where and when the holiday was, as far as you know.

Do not wait for them, go on to the questions.

## 4. Ask once

Look at a few sheets yourself, so that your suggestions fit this holiday. Then ask on one card (AskUserQuestion) these four questions. Put your recommendation first, with "(Recommended)" behind it. Leave out what the person has already told you.

1. **Which film?** One minute · Short, 3 to 4 minutes, lively, cut to the music · Long, 8 to 10 minutes, calm, with chapters and something from every day · Both. Recommend what the material can fill: a minute needs about 15 good shots, and roughly every second one is good. So with fewer than 100 photos and videos recommend one minute, from 100 the short film, from 250 both, and say how many they have.
2. **Where will you watch it?** On a phone, upright (usually the best) · On a TV or computer, wide · Square, for a feed.
3. **Which music?** On a Mac with iMovie name two of its songs that fit, `node tools/beats.mjs imovie --min 60` lists them; for a longer film several play one after the other · Own song: put it into drop-here · Simple music of its own, free to use anywhere · A text for Suno or another music maker, they make the song and drop it in.
4. **Shall the people appear by name?** Yes, everybody is introduced and jumps on board in the animations (usually the best) · Yes, but without names · No, only the shots.

When people cannot be cut out on this computer yet, add to the first answer of question 4 that a free helper program of about 330 MB is downloaded for it. Choosing it is the permission, then run `node tools/setup.mjs --people`.

After the card write one message and let them answer it in their own words:

- What happened, what must be in the film and what must not? Two sentences are enough.
- Where were you? If the photos know their places, the first step of the preview has printed them as coordinates. Name them yourself and let the person only correct your list, for example "Lisbon, Madeira, Zermatt, right?" A place you are not sure about does not go into the film without their word.
- If they want names: who is who, from left to right? Show one or two photos with the whole group for it (`node tools/look.mjs trips/NAME P012 P034 --out who.jpg`) and give them the picture. Never guess a name.
- Say that the texts in the film will be in the language of your conversation, unless they want another one.

After that ask nothing more.

Write all answers in their own words into `trips/NAME/work/brief.md`, together with the names and by which clothes the people can be recognised.

## 5. Join the notes

When the helpers are done, run `node tools/preview.mjs trips/NAME --merge`. If notes are missing, send only those numbers to a helper again.

Open what `work/selection.md` lists under "Sorted out" and "Probably not part of the holiday". Screenshots, receipts and pictures from the internet do not belong in the film. Tell the person how many there were, and let them see the ones you are not sure about. Delete nothing.

## 6. Send the director to work

Start the agent `director` in the background with the folder of the trip and the film that is wanted. For "both" let it make the short one first. It decides everything itself, nobody has to approve a plan.

If it cannot start because their plan does not have that model, start it again with the model you run on yourself (`model` of the Agent tool). The film gets simpler, but it still works.

Tell the person how long it takes, that the computer has to stay awake and this window open. A film of one minute is a matter of half an hour or an hour, a long one takes several hours, most of it for choosing and checking. On an old computer the drawing alone takes many times as long as the film. Write them one sentence whenever something is finished. If the work stops, for example because the limit of their plan is used up, start the director again later: `work/status.md` tells it where to go on.

## 7. Hand it over

Open the sheets of the finished film yourself before you say that it is done. Then tell them:

- how long the film is and where, with a link relative to this folder, for example `[the film](finished/2026-08-greece-short-1.mp4)`. Open the folder for them too (`explorer finished` on Windows, `open finished` on a Mac),
- what is in it, in three sentences,
- what was left out and what you are not sure about. You cannot hear the film, so ask them to listen to it once.

If they want it on their phone, they move it there themselves: with AirDrop, a cable or their own cloud. If they want to send it to somebody, run `node tools/share.mjs` (100 MB for WhatsApp, where it has to be sent as a document, otherwise WhatsApp makes it blurry; `--mb 25` for e-mail). Then ask what they want to have different.

## 8. Change it

Give their exact words to the director, together with the edit list of that film. Every change is a new version, the old one stays, and nothing else is touched. If they send a recording of their own voice, `node tools/voice.mjs` makes a line for the film out of it.

## 9. Remember their taste

When they are happy, write into `trips/taste.md` in a few lines what they liked and what not, in their words. The next film follows it.
