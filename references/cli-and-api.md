# Raw CLI and API commands

`el.mjs` wraps these. Use them directly only when you need something it doesn't expose.

## CLI (`npm install -g @elevenlabs/cli`, sign in: `elevenlabs auth login`)

Every API endpoint is a subcommand; `--json -` reads the body from stdin; `-o file` saves audio; `--dry-run` sends nothing; `--schema` shows the fields.

```bash
elevenlabs say "[whispers] it worked"                          # speak out loud (uses eleven_v4)
elevenlabs text-to-speech convert --voice-id <id> --json - -o out.mp3 < body.json
elevenlabs text-to-speech convert_with_timestamps --voice-id <id> --json - --format json < body.json
elevenlabs text-to-dialogue convert_with_timestamps --json - --format json < dialogue.json
elevenlabs music compose --json '{"prompt":"...","model_id":"music_v2_5","force_instrumental":true,"music_length_ms":30000}' -o bed.mp3
elevenlabs music video_to_music --videos cut.mp4 --model-id music_v2_5 --description "..." -o score.mp3
elevenlabs text-to-sound-effects convert --json '{"text":"...","model_id":"eleven_text_to_sound_v3"}' -o sfx.mp3
elevenlabs voices ivc create --name "My voice" --files sample.mp3
elevenlabs voices search --search warm
elevenlabs user subscription get
elevenlabs auth status
```
The CLI reads `ELEVENLABS_API_KEY` (not the old `ELEVEN_API_KEY`; `el.mjs` maps it for you) or the browser sign-in.

## REST (header `xi-api-key: $ELEVENLABS_API_KEY`, base `https://api.elevenlabs.io`)

| Job | Endpoint |
|---|---|
| Speech | `POST /v1/text-to-speech/{voice_id}` (`/with-timestamps` for timing) |
| Dialogue | `POST /v1/text-to-dialogue` (`/with-timestamps`) |
| Music | `POST /v1/music` (`model_id: music_v2_5`, `force_instrumental`, `music_length_ms`) |
| Video to music | `POST /v1/music/video-to-music` (multipart `videos`, `description`, `tags`, `model_id`, `add_sfx`) |
| Sound effect | `POST /v1/sound-generation` (`model_id: eleven_text_to_sound_v3`, `duration_seconds`, `loop`) |
| Clone | `POST /v1/voices/add` (multipart `name`, `files`) |
| Voices | `GET /v2/voices?search=` |
| Plan, credits | `GET /v1/user/subscription` |
| Word timing for existing audio | `POST /v1/forced-alignment` |

Send Hebrew from Node or Python with `Content-Type: application/json; charset=utf-8`, never through a Windows shell.
