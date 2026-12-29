# Hand-off to video skills

Video skills need two files: the audio and its timings.

```bash
node $SK/scripts/el.mjs tts --file line.txt --voice Sarah --lang he --timestamps -o project/audio/narration.wav
# → project/audio/narration.wav  +  project/audio/narration.timings.json
```

## `voice-timings/1`

| Field | Meaning |
|---|---|
| `audio` | File name of the audio, in the same folder |
| `duration` | Seconds (measured with ffprobe when installed) |
| `model`, `voice_id`, `language`, `text` | What made it |
| `words[]` | `{ text, start, end }` in seconds, spoken words only (audio tags removed) |
| `segments[]` | Dialogue only: `{ speaker, voice_id, start, end, line }` per turn |
| `alignment` | ElevenLabs' raw per-character timing, for skills that want letters |

Use `words` to land a title, a cut or a sound on the exact word ("the bar grows on 'faster'").
For Hebrew, match words by text; RTL does not change the times.

## Per-line narration for a video

For films, narrate each line or scene as its own file with `--timestamps`, then join them with gaps.
A fix then costs one line. The explainer-video skill does this for you (`lib/narrate.mjs`).

## Mixing voice into a video (ffmpeg)

```bash
# replace the video's sound with the narration
ffmpeg -i video.mp4 -i narration.wav -map 0:v -map 1:a -c:v copy -c:a aac -shortest out.mp4
# narration + a music bed at about -16 dB, music fades out
ffmpeg -i video.mp4 -i narration.wav -i bed.mp3 -filter_complex \
 "[2:a]volume=0.18,afade=t=out:st=25:d=3[m];[1:a][m]amix=inputs=2:duration=first:normalize=0[a]" \
 -map 0:v -map "[a]" -c:v copy -c:a aac out.mp4
```
