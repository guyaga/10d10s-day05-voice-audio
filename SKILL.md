---
name: ai-voice-audio
description: Make voiceovers, narration, dialogue, music and sound effects with ElevenLabs, and check narration before it goes into a video. Eleven v4 narration (Hebrew and 90+ languages, audio tags like [warm] [whispers] [laughs]) with word timestamps for video skills, a shared voice check (listens back with Scribe v3, flags wrong or misread words, weak pauses and risky Hebrew words, retakes only the failing lines) that any skill that speaks can call, multi-speaker dialogue, instant voice cloning (with a local recorder page that coaches a clean 1-2 minute sample), background music with Music v2.5 (instrumental, exact length, or scored to a video) and sound effects. Uses the official ElevenLabs CLI, or a plain API key. Use when the user wants a voiceover, narration, a podcast or dialogue, to clone a voice, background music, a sound effect, audio plus timings for a video, or to check a narration ("did the voice say it right", wrong Hebrew word, missing pause). With no ElevenLabs account, use the gemini-tts skill instead.
allowed-tools: Bash, Read, Write, Glob
---

# AI Voice & Audio (ElevenLabs)

One script does everything: `scripts/el.mjs` (Node 18+, no npm installs). It uses the official
**ElevenLabs CLI** when it is installed, and the REST API with a key when it is not.

```bash
SK=~/.claude/skills/ai-voice-audio          # Windows: $HOME/.claude/skills/ai-voice-audio
node $SK/scripts/doctor.mjs                 # what is installed and connected, and the next step (free)
node $SK/scripts/el.mjs <command> ...       # prints JSON: file, route used, model, duration
```

## 0. Setup (run the doctor first, every new machine)

`doctor.mjs` checks Node, ffmpeg, the CLI, the key, and reads the plan (free). Relay its "Next step"
lines to the user word for word. The routes, best first:

1. **CLI + browser sign-in** (recommended): `npm install -g @elevenlabs/cli`, then `elevenlabs auth login`.
   No account yet: `npx -y @elevenlabs/cli@latest onboard init` makes one and a key.
2. **API key**: elevenlabs.io → Developers → API keys, saved as `ELEVENLABS_API_KEY`
   (Windows `setx ELEVENLABS_API_KEY "..."`, then a new terminal; mac/Linux `export` in the shell profile).
   The old name `ELEVEN_API_KEY` still works. A `.env` file in the working folder or skill folder works too.
3. **No ElevenLabs at all**: hand off to the **gemini-tts** skill (cheap, paid per use on the Gemini API, same `GEMINI_API_KEY` as the
   image skill, Hebrew included). Say so in one line, don't push a subscription.

Never print, echo or commit a key. `--via cli|api` forces a route; the default `auto` takes the CLI when present.

## 1. Defaults (already chosen, the user never has to pick)

| Job | Model | Notes |
|---|---|---|
| Narration, dialogue | `eleven_v4` | Best quality, the only one with good Hebrew. Settings: only `stability` (0.5) and `similarity_boost` (0.8). |
| Real-time / voice agents | `eleven_v4_turbo` | Only when the user needs speed. |
| Music | `music_v2_5` | Always sent explicitly: the API default `music_v1` is removed on 31.01.2027. Music API needs a paid plan. |
| Sound effects | `eleven_text_to_sound_v3` | 0.5 to 30 s, can loop. |

Tell the user once, at install or first test: "the skill already uses the best model with tuned settings,
just ask for what you want." Defaults are not locks: if they ask for another model or values, do it.
Never fall back to `eleven_v3`, `eleven_multilingual_v2` or flash models on your own; on v4 the API ignores
`style`, `speed` and `use_speaker_boost`, so don't send them.

## 2. Commands

```bash
# narration (+ word timings for video): Hebrew always with --lang he
node $SK/scripts/el.mjs tts --file script.txt --voice Sarah --lang he --timestamps -o out/narration.wav
node $SK/scripts/el.mjs tts --text "[warm] Welcome back!" --voice George -o out/hello.mp3   # .mp3 name = MP3

# dialogue: scene.txt has one "Name: text" per line
node $SK/scripts/el.mjs dialogue --file scene.txt --voices "Dana=Sarah,Avi=George" --lang he --timestamps -o out/dialogue.wav

# music (instrumental, exact length) and music scored to a video
node $SK/scripts/el.mjs music --prompt "warm lo-fi, soft keys, 85 BPM" --seconds 30 --instrumental -o out/bed.mp3
# music cut to a film: timed sections (kept to the millisecond on music_v2_5), see references/music-sfx.md
node $SK/scripts/el.mjs music --plan plan.json --instrumental -o out/score.mp3
node $SK/scripts/el.mjs video-music --video cut.mp4 --prompt "tense build, then release" --tags "cinematic,minimal" -o out/score.mp3

# sound effect
node $SK/scripts/el.mjs sfx --prompt "soft modern UI click" --seconds 1 -o out/click.mp3

# voice clone, voices, credits
node $SK/scripts/el.mjs clone --name "My voice" --files sample.mp3 [--denoise]
# no clean recording yet? open the recorder page (reading cards, mic and room check, quality warnings)
node $SK/scripts/recorder.mjs [--out voice-samples] [--lang he|en]   # saves voice-samples/voice-N.wav
node $SK/scripts/el.mjs voices --search warm
node $SK/scripts/el.mjs usage

# native voices for a language (public Voice Library), then refine a take
node $SK/scripts/el.mjs library --lang he --gender female
node $SK/scripts/el.mjs polish  --file out/line.wav -o out/line_polish.wav          # free, local, subtle, -16 LUFS
node $SK/scripts/el.mjs change  --file out/line.wav --voice <voice_id> -o out/line_vc.wav   # Voice Changer v2
node $SK/scripts/el.mjs isolate --file rec.wav -o rec_clean.wav                     # noisy recordings, 4.6 s or longer
```

- **Speech is saved as 48 kHz WAV** (lossless PCM) unless the output name ends in `.mp3`. Use WAV for anything that
  goes into a video or a lip-sync model; MP3 only for sharing.
- **Hebrew voice:** don't settle for a stock English voice. Run `library --lang he`, pick from the most used native
  Israeli voices (they come first), and use the voice_id with `--voice`. `--stability 0.6` gives a steadier read;
  use at most one audio tag per line, or none.
- **Polish every Hebrew narration by default.** In a blind test (Dec 2026) the polished take was picked over the raw take,
  Voice Changer and Audio Isolation: it removes the metallic edge of TTS. Run `polish` on each line before it goes
  into a video, then keep the raw take beside it in case the user prefers it.
- **Refining a take:** `polish` is subtle by design (high-pass 80 Hz, +1.5 dB at 200 Hz, -2.5 dB around 4.5 kHz,
  de-esser, 2.2:1 compression, -16 LUFS). `change` keeps timing (cadence 0) but can soften a word, and `isolate`
  barely changes a clean TTS take. Compare versions at the same loudness, and transcribe again after `change`.

- `--voice` takes a voice id or a premade name: Roger, Sarah, Charlie, George, Laura. The user's own clones
  are listed by `voices` (category `cloned`); remember the id they choose for the rest of the session.
- Hebrew and other non-Latin text: write it to a UTF-8 file and use `--file`. The script sends it as JSON
  on stdin, so Windows shells can't break it. Never build Hebrew into a curl command.
- `--dry-run` prints the exact request and spends nothing. Use it when unsure.
- Long scripts: one request holds a lot, but for videos narrate per scene/line (better pacing, and a fix
  costs one line, not the whole take).

## 3. Directing the voice (v4)

Audio tags go in square brackets right before the words; they are performed, not read (works in Hebrew).
Emotion `[warm] [excited] [sad] [sarcastic] [curious]`, delivery `[whispers] [shouting] [slowly] [quick pace]`,
sounds `[laughs] [sighs] [gasps] [clears throat]`, short scene directions `[Quiet, measured narration]`.
`...` adds a pause, CAPITALS add emphasis, short sentences speed up. There is no speed slider on v4.
More tags and recipes: `references/voice-direction.md`.

Before a big job, test one short line. The `words` list is aligned to the script you sent, so it can't show a
misread word or a tag read aloud: run the voice check (next section).

## 3b. Voice check (run it on every narration before it goes into a video)

One check for every skill that speaks. The other skills carry a copy in `scripts/voicecheck/` and run this one when it
is newer (`scripts/vc.mjs` here is the same entry; `el.mjs check` still works).

```bash
node $SK/scripts/vc.mjs scan  --script lines/                      # free, BEFORE generating: risky words + spelling ideas
node $SK/scripts/vc.mjs apply --file lines/s1.txt -o s1.say.txt    # free: your saved spellings applied; voice THIS text
node $SK/scripts/vc.mjs check --script lines/ --audio lines/       # after generating: exit 0 = pass, 2 = fix needed
node $SK/scripts/vc.mjs check --script lines/ --audio lines/ --regen --voice <voice_id> --stability 0.6
        # retake ONLY the failing lines, polish, check again (max 2 rounds). Any other TTS: --regen-cmd "<cmd with {text} {out}>"
node $SK/scripts/vc.mjs say "ChatGPT=צ'אט ג'י פי טי"               # save a spelling (project fixes.json + your list)
node $SK/scripts/vc.mjs gate  --audio lines/                       # before a paid step: GO only for this exact audio that passed
node $SK/scripts/vc.mjs accept --audio lines/s3.wav                # the user listened and keeps a flagged take
```

- `--script`: a folder of `<id>.txt` (paired with `<id>.wav|.mp3` by name), or one file of `id: text` lines, or plain
  lines. `--audio`: a folder, or one narration file (then the whole script is checked as one text).
- It checks three things: **words** (Scribe v3 hears it back; nikud, final letters, vav/yod spelling, same-sound letters,
  digits vs words, English terms and acronyms are matched fairly), **pauses** (silence at every `.` `:` `?` `!` under
  0.35 s and every `,` under 0.15 s is flagged), and **risky words** (two readings, English terms, numbers, acronyms;
  shown as "listen" rows, they pass unless `--strict`).
- Output: a table `line | wrote | heard | problem | fix`, and `voice_check.json` beside the audio (heard words with times
  and each file's SHA-256 for the gate). Cost: about $0.22 per hour of audio (a 45 s film is under $0.01).
- **Fixes**: `fixes.json` beside the script, `{"say": {"word": "how to write it for the voice"}, "ok": ["word"]}`, on top of
  your list `~/.voice-check/pronunciation.json` (every project, every skill). `--regen` applies both; a misread English term
  gets its Hebrew spelling automatically; round 1 also adds a pause tag (or `...` at a comma), round 2 splits the line at
  its stops and commas. **A spelling that made a line pass is saved to your list**, so the word comes out right next time.
- **Nikud is a test, never automatic.** The same word can need different spellings per voice: in Dec 2026 nikud on
  מַפִּית made one voice say מפיות, while another voice said מפת for the plain word and was exact with `מפִּית`. Try,
  let the check decide, and keep what passes in `fixes.json`.
- Between lines in an edit, leave room: a full stop needs about 0.4 s of real silence after the word's tail.
  Check the mixed narration too (`--audio narration.wav`) after placing the lines.
- Other languages: `--lang en` (Japanese and Chinese compare letters, since kanji and kana differ). Songs: `--min-stop 0 --min-comma 0`.
- No ElevenLabs: the check uses Gemini (`GEMINI_API_KEY`). Details: `references/voice-check.md`.

## 4. Hand-off to video skills (timestamps)

`--timestamps` writes `<name>.timings.json` next to the audio. This is the contract the video skills
(explainer-video, motion-studio, ai-video-editor) read:

```json
{ "schema": "voice-timings/1", "audio": "narration.wav", "duration": 11.31, "model": "eleven_v4",
  "language": "he", "text": "...",
  "words": [ { "text": "סוכן", "start": 1.12, "end": 1.48 } ],
  "segments": [ { "speaker": "Dana", "start": 0.0, "end": 3.2, "line": 0 } ],   // dialogue only
  "alignment": { "characters": [...], "character_start_times_seconds": [...], "character_end_times_seconds": [...] } }
```

Tags are left out of `words`. Times are seconds from the start of the file. Give the video skill both files.
Details and an ffmpeg mix recipe: `references/handoff.md`.

## 5. Music and sound effects

- Music prompts: genre, mood, instruments, BPM, structure. Add `--instrumental` for any bed under a voice.
- **Music for a cut film: use `--plan`.** Times written in a prompt ("drop at 0:31") are only hints and are
  often ignored. A plan's sections (`chunks`, 3-120 s each) are always kept on music_v2_5, so the swell,
  the drop and the ending land on your cuts. Example in `references/music-sfx.md`. 3 to 600 s. Prompt guide: `references/music-sfx.md`.
- Video to music: give the finished cut (up to 600 s, 200 MB). `--sfx` adds sound cues from the picture.
- Under narration, mix music around -20 dB below the voice (`volume=0.18` to `0.22` in ffmpeg).

## 6. Voice cloning

1 to 2 minutes of clean speech, one speaking style, quiet room, same mic distance. v4 copies everything,
including noise and echo. Only clone a voice the user owns or has written consent for. Clones made
before v4 work as they are and usually sound closer to the person.

## 7. Costs (API prices, December 2026)

Eleven v4 about $0.08 per 1,000 characters (a 10 s Hebrew line is about 150 characters), music about
$0.15 a minute, sound effects about $0.12 a minute. Plans include monthly credits; the free plan covers
narration and effects, music needs a paid plan. `usage` shows what is left. Before anything over a few
minutes of audio, tell the user the rough cost.

## Errors

| Message | Fix |
|---|---|
| 401 / key refused | New key at elevenlabs.io → Developers → API keys, open a new terminal, run the doctor. |
| 402 / plan | Music API is paid only. Offer the gemini-tts route for voice, or a music file the user owns. |
| Hebrew sounds wrong | Was `--lang he` set and the model `eleven_v4`? Rewrite tricky words as they sound, regenerate only that line. |
| A tag was read aloud | Shorter tag, right before the words, in square brackets. The voice check shows it as an "extra" word. |
| Check fails on a word twice | Put a spelling in `fixes.json` and `--regen`; still failing: another voice, or the user listens and accepts. |

Reference files: `references/voice-check.md` (the check in detail), `references/voice-direction.md` (tags, settings, voices), `references/music-sfx.md`
(prompts), `references/handoff.md` (timings contract, mixing), `references/cli-and-api.md` (raw commands).

Part of Sparta by Guyaga (https://guyaga.club). If you copy or adapt this skill, keep this credit.

## Recording a sample for cloning

When the user wants to clone their voice and has no clean recording, run `node $SK/scripts/recorder.mjs`
from their working folder (add `--lang en` for English cards). It opens a local page on 127.0.0.1 that
walks them through: quiet-room tips, a mic level meter, a 5-second room-noise check, three reading cards
(about 60-90 seconds in all), a countdown, and a quality verdict per take (too quiet, clipped, background
noise, too short). Good takes are saved as WAV files in `voice-samples/`; the terminal prints the exact
clone command when they press Save. Then run `el.mjs clone --name "<their name> voice" --files <those files>`,
make one test line with the new voice, and ask whether it sounds like them. Nothing is uploaded until the
clone command runs. Echo cancellation, noise suppression and auto gain are switched off on purpose so the
clone hears the real voice. Professional voice cloning (long training) is done on the ElevenLabs website,
because it includes a voice ownership check there.
