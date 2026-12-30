<p align="center">
  <img src="cover.jpg" alt="AI Voice & Audio — ElevenLabs" width="100%">
</p>

# AI Voice & Audio (ElevenLabs)

A Claude Code skill that makes **voiceovers, narration, dialogue, music and sound effects** with ElevenLabs.

- **Narration** with Eleven v4, the newest model: Hebrew and 90+ languages, directed with audio tags like `[warm]`, `[whispers]`, `[laughs]`.
- **Word timestamps** for every narration, so video skills can land titles and cuts on the exact word.
- **Dialogue**: several voices in one file. **Voice cloning**: your own voice from a 1-2 minute recording.
- **Music** with Music v2.5: instrumental beds at an exact length, or a score made from your video.
- **Sound effects**: clicks, swooshes, room tone, from a sentence.
- **Voice check**: listens back to a narration (Scribe v3), compares it with the script and flags wrong or misread words, weak pauses and risky Hebrew words, then retakes only the failing lines and saves the spelling that fixed a word to your pronunciation list, so it comes out right next time. Every Sparta skill that speaks runs this same check (and its gate) before any paid step: avatar, lip-sync, video render.

Part of the video pack: it works on its own and hands audio plus timings to the video skills (explainer-video, motion-studio, ai-video-editor).

## At a glance

- **What it makes:** audio files: narration and voiceovers with word timings (`.timings.json`), multi-voice dialogue, cloned-voice speech, instrumental music beds and sound effects.
- **Good for:** Hebrew narration for a video or explainer; a two-person dialogue or podcast-style clip; background music at an exact length, or scored to your video; clicks, swooshes and room tone for an edit.
- **Models and tools:** ElevenLabs Eleven v4 for speech (Hebrew works on v4), Music v2.5 for music, the ElevenLabs sound-effects model, instant voice cloning. Optional: ffmpeg to check lengths and mix audio into video.
- **What you need:** an ElevenLabs account and Node.js 18+. Recommended: the CLI, `npm install -g @elevenlabs/cli`, then `elevenlabs auth login`. Fallback: an API key in `ELEVENLABS_API_KEY` (the old `ELEVEN_API_KEY` still works). `node scripts/doctor.mjs` prints the next step. Music needs a paid plan (Starter, $5/mo and up).
- **Cost:** the free plan (about 10,000 credits a month) covers narration and sound effects. API prices: narration about $0.08 per 1,000 characters (a 10-second Hebrew line is about 150 characters), music about $0.15 a minute, effects about $0.12 a minute.
- **Time:** seconds for a narration line or sound effect; music takes longer (estimate).
- **Works with:** explainer-video, motion-studio, ai-video-editor, the video pack (fal-ai-video-generation), happy-wan, twin-studio, gemini-tts (the cheap pay-per-use alternative).
- **Install:** Members: copy the install prompt from the skill's page at guyaga.club. Or by hand: `git clone https://github.com/guyaga/10d10s-day05-voice-audio ~/.claude/skills/ai-voice-audio`

## What you need

| | |
|---|---|
| **ElevenLabs account** | Free plan: about 10,000 credits a month, enough for narration and sound effects. **Music needs a paid plan** (Starter, $5/mo and up). |
| **Sign-in** | Recommended: the official ElevenLabs CLI with a browser sign-in. Or an API key in `ELEVENLABS_API_KEY`. |
| **Node.js 18+** | Already there if you use Claude Code. **ffmpeg** is optional (checks lengths, mixes audio into video). |
| **Cost** (API prices) | Narration about $0.08 per 1,000 characters (a 10-second Hebrew line ≈ 150 characters). Music about $0.15 a minute. Effects about $0.12 a minute. |

**No ElevenLabs account?** Use the [gemini-tts skill](https://github.com/guyaga/gemini-tts-skill) instead: a cheap alternative paid per use on the Gemini API, the same `GEMINI_API_KEY` as the image skill, Hebrew included.

## Install

Paste this into Claude Code:

```
Install the ai-voice-audio skill globally: clone https://github.com/guyaga/10d10s-day05-voice-audio into ~/.claude/skills/ai-voice-audio (my home folder, not this project). Then install the ElevenLabs CLI with `npm install -g @elevenlabs/cli`, run `node ~/.claude/skills/ai-voice-audio/scripts/doctor.mjs`, and walk me through the next step it prints until it says "All set". Then make one short test sentence so I can hear it.
```

The doctor tells you exactly what is missing. The two ways to connect:

```bash
# A. CLI + browser sign-in (recommended)
npm install -g @elevenlabs/cli
elevenlabs auth login
#    no account yet? this creates one and a key:  npx -y @elevenlabs/cli@latest onboard init

# B. API key (elevenlabs.io → Developers → API keys)
setx ELEVENLABS_API_KEY "your-key"        # Windows, then open a new terminal
export ELEVENLABS_API_KEY="your-key"      # macOS / Linux (add to ~/.zshrc or ~/.bashrc)
```

Your old `ELEVEN_API_KEY` from an earlier version keeps working.

### Already installed? Update

```
Update my ai-voice-audio skill from https://github.com/guyaga/10d10s-day05-voice-audio (git pull in ~/.claude/skills/ai-voice-audio, or re-clone it there if it is not a git folder). Then run its doctor and make one short test sentence.
```

Or by hand: `git -C ~/.claude/skills/ai-voice-audio pull`

## First things to ask

```
Narrate this in Hebrew, warm and calm, and give me the word timings too: "..."
```
```
Make a 20-second two-person dialogue: Dana is excited about AI voices, Avi is skeptical.
```
```
Make 30 seconds of instrumental background music for a tech explainer.
```
```
Check my narration in audio/lines against the script and fix only the lines that fail.
```
```
Score this video with music: ./my-cut.mp4
```
```
A soft UI click and a swoosh transition sound.
```
```
Clone my voice from ./my-voice.mp3, then read "This is my brand voice" with it.
```

You never pick a model or tune settings: the skill already uses the best ones. If you want to play, ask for anything (more expressive, another voice, a different model).

## Directing the voice

Tags go in square brackets right before the words. They are performed, not read aloud, in Hebrew too:

```
[warm] Welcome back. [excited] Today we build something REALLY cool! [whispers] and nobody knows yet.
```

Useful tags: `[warm]` `[excited]` `[sad]` `[sarcastic]` `[whispers]` `[shouting]` `[laughs]` `[sighs]` `[slowly]`. Ellipses add pauses, CAPITALS add emphasis.

## Voice cloning tips

No good recording yet? Ask Claude to "open the voice recorder". A local page coaches you: reading cards in Hebrew or English, a mic and room-noise check, and a verdict on every take. The good takes are saved in `voice-samples/`, ready to clone. Nothing leaves your computer until the clone runs.

1. 1-2 minutes of clear speech, one speaking style.
2. Quiet room, no echo, same mic distance. v4 copies noise and room sound too.
3. Speak the way you want the clone to sound.
4. Only clone your own voice, or one you have written permission for.

## For video skills: narration + timings

Every narration can come with a `.timings.json` file (each word with its start and end time). Video skills read it to time scenes, titles and sound effects to the voice. See `references/handoff.md`.

## Troubleshooting

| Problem | Fix |
|---|---|
| "No ElevenLabs connection yet" | Run the doctor and follow its next step. |
| Key refused (401) | Make a new key, set it, open a new terminal. |
| Music fails with a plan error | The Music API needs a paid plan. |
| Hebrew sounds off | Ask Claude to regenerate that line; tricky names can be written the way they sound. |
| A tag was read out loud | Keep it short, in square brackets, right before the words. |

## Links

[ElevenLabs](https://elevenlabs.io) · [CLI](https://github.com/elevenlabs/cli) · [Eleven v4](https://elevenlabs.io/docs/overview/capabilities/text-to-speech) · [Music](https://elevenlabs.io/docs/overview/capabilities/music) · [Pricing](https://elevenlabs.io/pricing)

MIT. By Guy Aga · [bestguy.ai](https://bestguy.ai)

---

Made by Guy Aga for **Sparta by Guyaga**, the Hebrew-first AI club at https://guyaga.club. Members get the step-by-step video for this skill, the courses, hourly AI news and the community.
