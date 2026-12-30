# Voice check, in detail

`scripts/check.mjs`, called as `node scripts/el.mjs check|scan ...`. Node 18+ and ffmpeg. No npm installs.

## The loop for a narrated video

1. Write the lines (one file per line: `lines/s1.txt`, `lines/s2.txt` ...). At most one audio tag per line, or none.
2. `el.mjs scan --script lines/` (free). Look at the risky words. Change spelling only where you have a reason.
3. Voice each line (`el.mjs tts ... -o lines/s1_raw.wav`), then `el.mjs polish --file lines/s1_raw.wav -o lines/s1.wav`.
   Files ending in `_raw` are ignored by the check, so the polished take is the one checked.
4. `el.mjs check --script lines/ --audio lines/ --regen --voice <id> --stability 0.6`.
5. Place the lines in the edit, mix the narration alone, and check it once more:
   `el.mjs check --script lines.txt --audio narration.wav`. This catches pauses between lines that are too short.
6. Re-time subtitles from `voice_check.json` (`lines.<id>.words` = `[text, start, end]` in seconds from the file start).

## Options

| Option | Meaning |
|---|---|
| `--script` | folder of `<id>.txt`, or a file of `id: text` / `id\|text` lines, or plain lines (paired with audio files in name order) |
| `--audio` | folder (newest of `<id>.wav/.mp3` wins, `*_raw.*` ignored) or one file |
| `--lang he` | language for the transcriber (default `he`) |
| `--fixes fixes.json` | spellings for the voice; default: `fixes.json` next to the script |
| `--only s2,s5` | check only these lines (the others keep their last result in the report) |
| `--min-stop 0.35` `--min-comma 0.15` | pause limits in seconds |
| `--strict` | "listen" rows fail too |
| `--regen --voice <id>` | retake failing lines; also `--stability`, `--model`, `--no-polish` |
| `--engine gemini` | force the Gemini transcriber |
| `--report file.json` | where to write the report (default `voice_check.json` next to the audio) |
| `--selftest` | offline test of the matcher (free) |

## How words are matched

Both sides are normalised: nikud and punctuation removed, final letters mapped (ם = מ), letters that sound the same
mapped (ט = ת, ק = כ, ח = כ, ע = א), vav and yod spelling variants allowed (מילה = מלה), the near-silent ה after a
prefix allowed (שהמנכ"ל = שמנכ"ל), runs of number words read as a value (אלפיים עשרים ושש = 2026), English terms and
acronyms compared by how they are said in Hebrew (ChatGPT = צ'אט ג'י פי טי). An English word heard as an English word
with another spelling (Seedance / C Dance) is a "listen" row, not a failure: spelling can't judge English.

Words with two readings (the list in `HOMOGRAPHS`, for example מפית) get no vav/yod leeway: there a lost or added
letter is the error (מפית heard as מפיות or מפת).

Scribe runs with temperature 0 and a fixed seed, so the same audio gives the same result.

## How pauses are measured

For every stop (`.` `:` `?` `!` `...`) or comma inside a line, the check takes the window between the middle of the
word before and the middle of the word after, and sums the real silence in it (ffmpeg silencedetect, 35 dB under the
file's peak). Under 0.35 s at a stop or 0.15 s at a comma is flagged. A soft word ending (ח, ש, a breath) counts as
sound, so leave about 0.4 s between lines in an edit.

## Fixes that worked (Dec 2026)

- Weak full stop or comma: a fresh take with `[pause]` after the stop (or `...` after a comma) fixed most lines in one
  round; splitting the line at its marks and joining with 0.45 s / 0.25 s of silence fixed the rest.
- A word read wrong: first a plain retake; if it repeats, a spelling in `fixes.json`. Nikud helps some voices and
  hurts others (מַפִּית: worse with one voice, partial `מפִּית` exact with another). Let the check decide.
- A stock English voice reading Hebrew sounds metallic and slips more: use a native voice from `el.mjs library --lang he`.

## Cost

Scribe v3 about $0.22 per hour of audio: a 45 s film is about $0.003 per check. A retake round costs the TTS for the
failing lines only (about $0.08 per 1,000 characters).
