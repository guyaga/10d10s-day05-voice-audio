# Directing Eleven v4

## Settings (v4 has only two)

| Setting | Range | Low | High |
|---|---|---|---|
| `stability` (`--stability`) | 0-1 | More expressive, follows tags more freely | Steadier, closer to a fixed baseline |
| `similarity_boost` (`--similarity`) | 0-1 | Looser, sometimes more natural | Sticks closer to the reference voice |

Starting points: narration 0.5 / 0.8 (default) · ads and character acting 0.3 / 0.75 · calm or corporate 0.7 / 0.8 · the user's own clone similarity 0.8-0.9.
`style`, `speed`, `use_speaker_boost` and SSML are ignored on v4.

## Audio tags

Square brackets, right before the words they affect. Performed, not read aloud (Hebrew too).

| Kind | Examples |
|---|---|
| Emotion | `[warm]` `[excited]` `[sad]` `[angry]` `[sarcastic]` `[curious]` `[thoughtful]` `[annoyed]` |
| Delivery | `[whispers]` `[shouting]` `[quietly]` `[measured]` `[slowly]` `[quick, light, playful pace]` |
| Non-verbal | `[laughs]` `[soft chuckle]` `[sighs]` `[gasps]` `[clears throat]` `[crying]` |
| Scene direction | `[Quiet, measured narration]` `[Pause, dry amusement]` `[Gradually building energy]` |
| Experimental | `[strong British accent]` `[sings]` `[applause]` |

- Specific beats vague: `[low, gravelly voice]` over `[dramatic]`.
- A tag works best when the voice could plausibly do it. Test one line before a long job.
- `...` = pause and weight, CAPITALS = emphasis, commas slow down, short sentences speed up.

```text
[Quiet, measured narration] The training court lay beneath the keep, its stone walls silvered with frost.
[Pause, dry amusement] "You lost to a turnip cart yesterday," he said.
It was a VERY long day [sighs] ... nobody listens anymore.
```

## Premade voices (same ids on every account)

| Name | Style | id |
|---|---|---|
| Roger | laid-back, casual | `CwhRBWXzGAHq8TQ4Fs17` |
| Sarah | mature, confident | `EXAVITQu4vr4xnSDxMaL` |
| Charlie | deep, energetic | `IKne3meq5aSn9XLyUdCD` |
| George | warm storyteller | `JBFqnCBsd6RMkjVDRZzb` |
| Laura | enthusiastic | `FGY2WhTYpPnrIDTdsKH5` |

Any of them speaks Hebrew fluently on v4 (`--lang he`). The user's own clone is usually the best Hebrew voice.

## Languages and accents

v4 covers 90+ languages including Hebrew and Arabic. Same language as the clone's recording: accent kept.
Another language: spoken fluently, without the original accent (a Hebrew clone speaking English sounds like fluent English).

## Pronunciation fixes

Names and loanwords: write them the way they sound (Hebrew letters, or nikud on the tricky word), and regenerate only that line.
Numbers: write them as words when the reading matters.
