# Music and sound effects

## Music (`music_v2_5`)

`el.mjs music --prompt "..." --seconds N [--instrumental]`. Length 3-600 s. Output 48 kHz stereo MP3.

A good prompt names: genre, mood, instruments, tempo (BPM), and the arc.

| Use | Prompt |
|---|---|
| Explainer bed | "Calm modern explainer bed, soft piano and light pulsing synth, 90 BPM, warm and optimistic" |
| Corporate / tech | "Clean modern corporate track, light synths, inspiring, steady 100 BPM" |
| Podcast intro | "Short energetic podcast sting, electronic drums, punchy, ends on a hit" |
| Focus / lo-fi | "Lo-fi hip hop, vinyl crackle, soft Rhodes, lazy drums, 80 BPM" |
| Cinematic | "Orchestral build, low strings to full brass, dramatic, peaks at 0:40" |
| Social reel | "Trendy upbeat electronic, catchy pluck hook, 120 BPM, reel energy" |

- Under a voice: always `--instrumental`.
- Lyrics: write them in the prompt; v2.5 sings in many languages.
- Scored to picture: `el.mjs video-music --video cut.mp4 --prompt "..." --tags "a,b"` (up to 10 tags, 600 s, 200 MB).
  `--sfx` lets the model add sound cues it sees in the video.
- The music API is for paid plans. Music made with it is cleared for most commercial uses (see ElevenLabs music terms).

## Sound effects (`eleven_text_to_sound_v3`)

`el.mjs sfx --prompt "..." [--seconds 0.5-30] [--loop] [--influence 0-1]`

| Type | Prompt |
|---|---|
| UI | "Soft click, modern mobile app" |
| Transition | "Fast airy swoosh, left to right" |
| Success | "Positive two-note chime, bright, short" |
| Ambient (loop) | "Coffee shop room tone, gentle chatter and cups" + `--loop` |
| Impact | "Deep cinematic boom with a short tail" |

Higher `--influence` follows the words more closely and varies less (default 0.3).
