#!/usr/bin/env node
// ai-voice-audio: one script for ElevenLabs narration, dialogue, music, sound effects and voice cloning.
// Uses the official ElevenLabs CLI when it is installed (first choice), otherwise the REST API with your key.
//
//   node el.mjs tts      --text "..." | --file script.txt  [--voice George] [--lang he] [--timestamps] -o out.wav
//   node el.mjs dialogue --file scene.txt --voices "Dana=Sarah,Avi=George" [--lang he] [--timestamps] -o out.wav
//   node el.mjs music    --prompt "..." [--seconds 30] [--instrumental] -o music.mp3
//   node el.mjs video-music --video clip.mp4 [--prompt "..."] [--tags "upbeat,cinematic"] [--sfx] -o music.mp3
//   node el.mjs sfx      --prompt "..." [--seconds 2] [--loop] -o sfx.mp3
//   node el.mjs clone    --name "My voice" --files sample.mp3[,more.mp3] [--denoise]
//   node el.mjs voices   [--search word]
//   node el.mjs library  --lang he [--gender female|male] [--search word]   native voices from the public Voice Library
//   node el.mjs polish   --file in.wav [--lufs -16] -o out.wav               free, local (ffmpeg): subtle broadcast polish
//   node el.mjs change   --file in.wav --voice <id> -o out.wav               Voice Changer v2 (speech to speech, same timing)
//   node el.mjs isolate  --file in.wav -o out.wav                            Audio Isolation (clean a noisy recording)
//   node el.mjs usage
//   node el.mjs scan     --script lines.txt|dir/                             free: risky words + spelling ideas BEFORE generating
//   node el.mjs check    --script lines.txt|dir/ --audio dir/|file [--fixes fixes.json] [--regen --voice <id>]
//                        listen back (Scribe v3): wrong words, weak pauses, risky words. Exit 0 pass, 2 fix needed
// Common: --via auto|cli|api (default auto), --model <id>, --dry-run (print the request, spend nothing)
// Speech comes out as 48 kHz WAV (best for video and lip-sync). Give -o name.mp3 or --format mp3_44100_128 for MP3.
import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import { findKey, findCli, cli, api, probeDuration, wordsFromAlignment, r3 } from "./lib.mjs";
import { cmdCheck, cmdScan } from "./check.mjs";

export const DEFAULTS = {
  tts: "eleven_v4",            // the newest, most natural model; the only one with good Hebrew
  music: "music_v2_5",          // set explicitly: music_v1 (the old API default) is removed on 31.01.2027
  sfx: "eleven_text_to_sound_v3",
  stability: 0.5,
  similarity: 0.8,
  format: "mp3_44100_128",     // music and sfx
  speechFormat: "pcm_48000",   // tts and dialogue: lossless, wrapped as WAV
  voiceChanger: "eleven_voice_changer_v2",
};

// Output format from --format or the file name: .mp3 -> MP3, anything else -> 48 kHz WAV (raw PCM + a WAV header).
function speechFormat(a, out) {
  if (a.format && a.format !== true) return a.format === "wav" ? DEFAULTS.speechFormat : a.format;
  return /\.mp3$/i.test(out) ? DEFAULTS.format : DEFAULTS.speechFormat;
}
function writeAudio(out, buf, fmt) {
  const m = /^pcm_(\d+)$/.exec(fmt);
  if (!m) return fs.writeFileSync(out, buf);
  const rate = Number(m[1]), h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + buf.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(buf.length, 40);
  fs.writeFileSync(out, Buffer.concat([h, buf]));
}

// ElevenLabs premade voices (public library ids, the same for every account).
export const PREMADE = {
  roger: "CwhRBWXzGAHq8TQ4Fs17",   // laid-back, casual (m)
  sarah: "EXAVITQu4vr4xnSDxMaL",   // mature, confident (f)
  charlie: "IKne3meq5aSn9XLyUdCD", // deep, energetic (m)
  george: "JBFqnCBsd6RMkjVDRZzb",  // warm storyteller (m)
  laura: "FGY2WhTYpPnrIDTdsKH5",   // enthusiastic (f)
};
const voiceId = (v) => PREMADE[String(v || "george").toLowerCase()] || v;

// ---------- args ----------
function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t === "-o") { a.out = argv[++i]; continue; }
    if (t.startsWith("--")) {
      const k = t.slice(2);
      const nxt = argv[i + 1];
      if (nxt === undefined || nxt.startsWith("--") || nxt === "-o") a[k] = true;
      else { a[k] = nxt; i++; }
    } else a._.push(t);
  }
  return a;
}

function die(msg, hint) {
  console.error(`\n✗ ${msg}`);
  if (hint) console.error(`  → ${hint}`);
  process.exit(1);
}

function route(a) {
  const want = a.via || "auto";
  const { key, source } = findKey();
  const c = findCli();
  if (want === "cli" && !c) die("You asked for the CLI but it is not installed.", "npm install -g @elevenlabs/cli   then   elevenlabs auth login");
  if (want === "api" && !key) die("You asked for the API route but no key was found.", "set ELEVENLABS_API_KEY (elevenlabs.io → Developers → API keys)");
  if (want === "cli" || (want === "auto" && c)) return { via: "cli", key, keySource: source };
  if (key) return { via: "api", key, keySource: source };
  die(
    "No ElevenLabs connection yet.",
    "run  node scripts/doctor.mjs  for the next step. No ElevenLabs account? The gemini-tts skill is the cheap pay-per-use alternative (it uses the same GEMINI_API_KEY as the image skill)."
  );
}

function outPath(a, def) {
  const o = path.resolve(a.out || def);
  fs.mkdirSync(path.dirname(o), { recursive: true });
  return o;
}

function readText(a) {
  if (a.file) return fs.readFileSync(a.file, "utf8").trim();
  if (typeof a.text === "string") return a.text;
  die("Give the words with --text \"...\" or --file script.txt");
}

const num = (v, d) => (v === undefined || v === true ? d : Number(v));

function report(obj) {
  console.log(JSON.stringify(obj, null, 2));
}

function dry(a, what, body) {
  if (!a["dry-run"]) return false;
  report({ dry_run: true, request: what, body });
  return true;
}

// ---------- tts ----------
async function cmdTts(a) {
  const text = readText(a);
  const vid = voiceId(a.voice);
  const body = {
    text,
    model_id: a.model || DEFAULTS.tts,
    voice_settings: { stability: num(a.stability, DEFAULTS.stability), similarity_boost: num(a.similarity, DEFAULTS.similarity) },
  };
  if (a.lang) body.language_code = a.lang;
  if (a.seed) body.seed = Number(a.seed);
  const out = outPath(a, "output/narration.wav");
  const fmt = speechFormat(a, out);
  const ts = !!a.timestamps;
  if (dry(a, `POST /v1/text-to-speech/${vid}${ts ? "/with-timestamps" : ""}`, body)) return;
  const r = route(a);
  let alignment = null;
  if (r.via === "cli") {
    const base = ["text-to-speech", ts ? "convert_with_timestamps" : "convert", "--voice-id", vid, "--output-format", fmt];
    if (ts) {
      const res = JSON.parse(cli([...base, "--format", "json"], { body, key: r.key }));
      writeAudio(out, Buffer.from(res.audio_base64, "base64"), fmt);
      alignment = res.alignment;
    } else { cli([...base, "-o", out], { body, key: r.key }); writeAudio(out, fs.readFileSync(out), fmt); }
  } else {
    const p = `/v1/text-to-speech/${encodeURIComponent(vid)}${ts ? "/with-timestamps" : ""}`;
    const res = await api("POST", p, { key: r.key, json: body, query: { output_format: fmt } });
    if (ts) { writeAudio(out, Buffer.from(res.json.audio_base64, "base64"), fmt); alignment = res.json.alignment; }
    else writeAudio(out, res.buffer, fmt);
  }
  const result = { file: out, via: r.via, model: body.model_id, voice_id: vid, format: fmt, duration: probeDuration(out) };
  if (ts) result.timings = writeTimings(out, { text, model: body.model_id, voice_id: vid, language: a.lang || null, alignment });
  report(result);
}

// The hand-off file for video skills: narration.mp3 + narration.timings.json
function writeTimings(audioFile, { text, model, voice_id, language, alignment, segments }) {
  const words = wordsFromAlignment(alignment);
  const dur = probeDuration(audioFile) ?? (words.length ? words[words.length - 1].end : null);
  const file = audioFile.replace(/\.[^.]+$/, "") + ".timings.json";
  const data = {
    schema: "voice-timings/1",
    audio: path.basename(audioFile),
    duration: dur != null ? r3(dur) : null,
    model,
    voice_id,
    language,
    text,
    words,
    ...(segments ? { segments } : {}),
    alignment,
  };
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
  return file;
}

// ---------- dialogue ----------
// scene.txt: one turn per line, "Name: text" (audio tags allowed inside the text).
function parseScene(file) {
  const turns = [];
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^([^:：]{1,40})[:：]\s*(.+)$/);
    if (!m) die(`Line is not "Name: text": ${line}`);
    turns.push({ speaker: m[1].trim(), text: m[2].trim() });
  }
  return turns;
}

async function cmdDialogue(a) {
  if (!a.file) die("Give the scene with --file scene.txt (one \"Name: text\" per line)");
  const turns = parseScene(a.file);
  const cast = {};
  for (const pair of String(a.voices || "").split(",").filter(Boolean)) {
    const [n, v] = pair.split("=").map((s) => s.trim());
    cast[n] = voiceId(v);
  }
  const names = [...new Set(turns.map((t) => t.speaker))];
  const fallback = [PREMADE.sarah, PREMADE.george, PREMADE.laura, PREMADE.roger, PREMADE.charlie];
  names.forEach((n, i) => { if (!cast[n]) cast[n] = fallback[i % fallback.length]; });
  const body = {
    model_id: a.model || DEFAULTS.tts,
    inputs: turns.map((t) => ({ voice_id: cast[t.speaker], text: t.text })),
  };
  if (a.lang) body.language_code = a.lang;
  const ts = !!a.timestamps;
  const out = outPath(a, "output/dialogue.wav");
  const fmt = speechFormat(a, out);
  if (dry(a, `POST /v1/text-to-dialogue${ts ? "/with-timestamps" : ""}`, { ...body, cast })) return;
  const r = route(a);
  let res = null;
  if (r.via === "cli") {
    const base = ["text-to-dialogue", ts ? "convert_with_timestamps" : "convert", "--output-format", fmt];
    if (ts) res = JSON.parse(cli([...base, "--format", "json"], { body, key: r.key }));
    else { cli([...base, "-o", out], { body, key: r.key }); writeAudio(out, fs.readFileSync(out), fmt); }
  } else {
    const x = await api("POST", `/v1/text-to-dialogue${ts ? "/with-timestamps" : ""}`, { key: r.key, json: body, query: { output_format: fmt } });
    if (ts) res = x.json; else writeAudio(out, x.buffer, fmt);
  }
  const result = { file: out, via: r.via, model: body.model_id, cast };
  if (ts) {
    writeAudio(out, Buffer.from(res.audio_base64, "base64"), fmt);
    const segments = (res.voice_segments || []).map((s) => ({
      speaker: turns[s.dialogue_input_index]?.speaker ?? null,
      voice_id: s.voice_id,
      start: r3(s.start_time_seconds),
      end: r3(s.end_time_seconds),
      line: s.dialogue_input_index,
    }));
    result.timings = writeTimings(out, { text: turns.map((t) => `${t.speaker}: ${t.text}`).join("\n"), model: body.model_id, voice_id: null, language: a.lang || null, alignment: res.alignment, segments });
  }
  result.duration = probeDuration(out);
  report(result);
}

// ---------- music ----------
async function cmdMusic(a) {
  // --plan plan.json: timed sections (chunks) that music_v2/v2_5 always keep to the millisecond.
  // A plain --prompt only suggests a shape; "drop at 0:31" in a prompt is often ignored.
  let body;
  if (a.plan) {
    if (!fs.existsSync(a.plan)) die(`plan file not found: ${a.plan}`);
    const plan = JSON.parse(fs.readFileSync(a.plan, "utf8").replace(/^\uFEFF/, ""));
    const chunks = plan.chunks || plan;
    if (!Array.isArray(chunks) || !chunks.length) die('the plan needs "chunks": [{ "duration_ms": 8000, "positive_styles": [...], "text": "[Intro]" }, ...]');
    for (const c of chunks) if (!(c.duration_ms >= 3000 && c.duration_ms <= 120000)) die("each chunk needs duration_ms between 3000 and 120000");
    // force_instrumental works only with a prompt, so with a plan "instrumental" goes into each chunk's styles
    if (a.instrumental) for (const c of chunks) c.negative_styles = [...new Set([...(c.negative_styles || []), "vocals", "singing", "voice", "lyrics"])];
    body = { composition_plan: { chunks }, model_id: a.model || DEFAULTS.music };
  } else {
    if (!a.prompt) die("Describe the music with --prompt \"...\" (or give timed sections with --plan plan.json)");
    body = { prompt: a.prompt, model_id: a.model || DEFAULTS.music };
    if (a.seconds) body.music_length_ms = Math.round(Number(a.seconds) * 1000);
  }
  if (a.instrumental && !a.plan) body.force_instrumental = true;
  if (body.music_length_ms && (body.music_length_ms < 3000 || body.music_length_ms > 600000)) die("Music length must be 3 to 600 seconds");
  const out = outPath(a, "output/music.mp3");
  if (dry(a, "POST /v1/music", body)) return;
  const r = route(a);
  if (r.via === "cli") cli(["music", "compose", "-o", out], { body, key: r.key });
  else fs.writeFileSync(out, (await api("POST", "/v1/music", { key: r.key, json: body })).buffer);
  report({ file: out, via: r.via, model: body.model_id, instrumental: !!a.instrumental, ...(a.plan ? { sections: body.composition_plan.chunks.length } : {}), duration: probeDuration(out) });
}

async function cmdVideoMusic(a) {
  if (!a.video || !fs.existsSync(a.video)) die("Give the video with --video clip.mp4");
  const model = a.model || DEFAULTS.music;
  const tags = a.tags ? String(a.tags).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 10) : [];
  const out = outPath(a, "output/video-music.mp3");
  if (dry(a, "POST /v1/music/video-to-music (multipart)", { videos: [a.video], description: a.prompt || null, tags, model_id: model, add_sfx: !!a.sfx })) return;
  const r = route(a);
  if (r.via === "cli") {
    const args = ["music", "video_to_music", "--videos", path.resolve(a.video), "--model-id", model, "-o", out];
    if (a.prompt) args.push("--description", a.prompt);
    for (const t of tags) args.push("--tags", t);
    if (a.sfx) args.push("--add-sfx", "true");
    cli(args, { key: r.key });
  } else {
    const form = new FormData();
    form.append("videos", new Blob([fs.readFileSync(a.video)]), path.basename(a.video));
    form.append("model_id", model);
    if (a.prompt) form.append("description", a.prompt);
    for (const t of tags) form.append("tags", t);
    if (a.sfx) form.append("add_sfx", "true");
    fs.writeFileSync(out, (await api("POST", "/v1/music/video-to-music", { key: r.key, form })).buffer);
  }
  report({ file: out, via: r.via, model, duration: probeDuration(out) });
}

// ---------- sfx ----------
async function cmdSfx(a) {
  if (!a.prompt) die("Describe the sound with --prompt \"...\"");
  const body = { text: a.prompt, model_id: a.model || DEFAULTS.sfx, prompt_influence: num(a.influence, 0.3) };
  if (a.seconds) body.duration_seconds = Number(a.seconds);
  if (a.loop) body.loop = true;
  if (body.duration_seconds && (body.duration_seconds < 0.5 || body.duration_seconds > 30)) die("A sound effect is 0.5 to 30 seconds");
  const out = outPath(a, "output/sfx.mp3");
  if (dry(a, "POST /v1/sound-generation", body)) return;
  const r = route(a);
  if (r.via === "cli") cli(["text-to-sound-effects", "convert", "--output-format", DEFAULTS.format, "-o", out], { body, key: r.key });
  else fs.writeFileSync(out, (await api("POST", "/v1/sound-generation", { key: r.key, json: body, query: { output_format: DEFAULTS.format } })).buffer);
  report({ file: out, via: r.via, model: body.model_id, duration: probeDuration(out) });
}

// ---------- clone ----------
async function cmdClone(a) {
  if (!a.name || !a.files) die('Give --name "My voice" and --files sample.mp3[,more.mp3]');
  const files = String(a.files).split(",").map((s) => s.trim());
  for (const f of files) if (!fs.existsSync(f)) die(`File not found: ${f}`);
  if (dry(a, "POST /v1/voices/add (multipart)", { name: a.name, files, remove_background_noise: !!a.denoise })) return;
  const r = route(a);
  let res;
  if (r.via === "cli") {
    const args = ["voices", "ivc", "create", "--name", a.name, "--format", "json"];
    for (const f of files) args.push("--files", path.resolve(f));
    if (a.denoise) args.push("--remove-background-noise", "true");
    res = JSON.parse(cli(args, { key: r.key }));
  } else {
    const form = new FormData();
    form.append("name", a.name);
    for (const f of files) form.append("files", new Blob([fs.readFileSync(f)]), path.basename(f));
    if (a.denoise) form.append("remove_background_noise", "true");
    res = (await api("POST", "/v1/voices/add", { key: r.key, form })).json;
  }
  report({ voice_id: res.voice_id, name: a.name, via: r.via, next: `node el.mjs tts --voice ${res.voice_id} --text "..." -o test.wav` });
}

// ---------- voices / usage ----------
async function cmdVoices(a) {
  const r = route(a);
  let res;
  if (r.via === "cli") {
    const args = ["voices", "search", "--page-size", "100", "--format", "json"];
    if (a.search) args.push("--search", a.search);
    res = JSON.parse(cli(args, { key: r.key }));
  } else res = (await api("GET", "/v2/voices", { key: r.key, query: { page_size: 100, search: a.search } })).json;
  const list = (res.voices || []).map((v) => ({ name: v.name, voice_id: v.voice_id, category: v.category, labels: v.labels }));
  report({ count: list.length, voices: list });
}

// Native voices for a language from the public Voice Library (needs the key; the CLI has no library search).
async function cmdLibrary(a) {
  const { key } = findKey();
  if (!key) die("The Voice Library search needs ELEVENLABS_API_KEY.", "elevenlabs.io → Developers → API keys");
  const query = { language: a.lang || "he", page_size: 30, sort: "usage_character_count_1y", gender: a.gender, search: a.search };
  if (dry(a, "GET /v1/shared-voices", query)) return;
  const res = (await api("GET", "/v1/shared-voices", { key, query })).json;
  const list = (res.voices || []).map((v) => ({ voice_id: v.voice_id, name: v.name, gender: v.gender, age: v.age, used_1y: v.usage_character_count_1y, about: (v.description || "").slice(0, 90) }));
  report({ language: query.language, count: list.length, tip: "Use a voice_id directly with --voice. The most used native voices usually sound the most natural.", voices: list });
}

// Subtle polish for a voice, local and free: high-pass 80 Hz, a little warmth at 200 Hz, a gentle cut of 3-6 kHz harshness,
// a light de-esser, light compression, then two-pass loudness to -16 LUFS (true peak -1.5). Timing is untouched.
const POLISH = "highpass=f=80:p=2,equalizer=f=200:t=o:w=1.2:g=1.5,equalizer=f=4500:t=o:w=1.4:g=-2.5,deesser=i=0.25:m=0.5:f=0.5,acompressor=threshold=-20dB:ratio=2.2:attack=8:release=120:makeup=1.5";
async function cmdPolish(a) {
  if (!a.file || !fs.existsSync(a.file)) die("Give the voice with --file in.wav");
  const out = outPath(a, a.file.replace(/(\.[^.]+)?$/, "_polish.wav"));
  const lufs = num(a.lufs, -16);
  const ln = `loudnorm=I=${lufs}:TP=-1.5:LRA=7`;
  // loudnorm needs about 3 s to measure: a short line is padded with silence for the measurement, then cut back
  const dur = probeDuration(a.file) || 0, short = dur > 0 && dur < 3.5;
  const pre = short ? `apad=whole_dur=4,${POLISH}` : POLISH, post = short ? `,atrim=0:${dur.toFixed(3)}` : "";
  const m = spawnSync("ffmpeg", ["-hide_banner", "-i", a.file, "-af", `${pre},${ln}:print_format=json`, "-f", "null", "-"], { encoding: "utf8" });
  const j = JSON.parse(((m.stderr || "").match(/\{[^{}]*"input_i"[^{}]*\}/) || ["null"])[0]);
  if (!j) die("ffmpeg could not read the file (is ffmpeg installed?)");
  const second = `${ln}:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`;
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", a.file, "-af", `${pre},${second},aresample=48000${post}`, "-c:a", "pcm_s24le", out], { encoding: "utf8" });
  if (r.status !== 0) die("ffmpeg failed: " + (r.stderr || "").slice(0, 300));
  report({ file: out, lufs, chain: POLISH, duration: probeDuration(out), note: "subtle on purpose; compare with the raw take at the same loudness before choosing" });
}

// Voice Changer v2: the same performance and timing in another voice. Check the words again after it: it can soften a word.
async function cmdChange(a) {
  if (!a.file || !fs.existsSync(a.file) || !a.voice) die("Give --file in.wav and --voice <voice_id> (find native voices with: node el.mjs library --lang he)");
  const { key } = findKey();
  if (!key) die("Voice Changer needs ELEVENLABS_API_KEY.");
  const out = outPath(a, a.file.replace(/(\.[^.]+)?$/, "_changed.wav"));
  const fmt = speechFormat(a, out);
  const fields = { model_id: a.model || DEFAULTS.voiceChanger, voice_changer_mode: "speech", cadence_strength: String(num(a.cadence, 0)), accent_strength: String(num(a.accent, 0)),
    voice_settings: JSON.stringify({ stability: num(a.stability, 0.6), similarity_boost: num(a.similarity, 0.85) }) };
  if (dry(a, `POST /v1/voice-changer/${voiceId(a.voice)}`, fields)) return;
  const form = new FormData();
  form.append("audio", new Blob([fs.readFileSync(a.file)]), path.basename(a.file));
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  const res = await api("POST", `/v1/voice-changer/${encodeURIComponent(voiceId(a.voice))}`, { key, form, query: { output_format: fmt } });
  writeAudio(out, res.buffer, fmt);
  report({ file: out, model: fields.model_id, voice_id: voiceId(a.voice), duration: probeDuration(out), next: "transcribe it again: a changed voice can soften a word" });
}

// Audio Isolation: removes background noise and room from a recording (at least 4.6 s long). The API returns MP3; we save WAV.
async function cmdIsolate(a) {
  if (!a.file || !fs.existsSync(a.file)) die("Give the recording with --file in.wav");
  const { key } = findKey();
  if (!key) die("Audio Isolation needs ELEVENLABS_API_KEY.");
  const out = outPath(a, a.file.replace(/(\.[^.]+)?$/, "_isolated.wav"));
  if (dry(a, "POST /v1/audio-isolation", { file: a.file })) return;
  const form = new FormData();
  form.append("audio", new Blob([fs.readFileSync(a.file)]), path.basename(a.file));
  const res = await api("POST", "/v1/audio-isolation", { key, form });
  if (/\.mp3$/i.test(out)) fs.writeFileSync(out, res.buffer);
  else {
    const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-ar", "48000", "-c:a", "pcm_s16le", out], { input: res.buffer });
    if (r.status !== 0) die("ffmpeg could not convert the isolated audio");
  }
  report({ file: out, duration: probeDuration(out), note: "made for noisy recordings; on clean TTS it changes little" });
}

async function cmdUsage(a) {
  const r = route(a);
  const s = r.via === "cli"
    ? JSON.parse(cli(["user", "subscription", "get", "--format", "json"], { key: r.key }))
    : (await api("GET", "/v1/user/subscription", { key: r.key })).json;
  report({ plan: s.tier, used: s.character_count, limit: s.character_limit, left: s.character_limit - s.character_count, via: r.via });
}

// ---------- main ----------
const CMDS = { tts: cmdTts, dialogue: cmdDialogue, music: cmdMusic, "video-music": cmdVideoMusic, sfx: cmdSfx, clone: cmdClone, voices: cmdVoices, library: cmdLibrary, polish: cmdPolish, change: cmdChange, isolate: cmdIsolate, usage: cmdUsage,
  check: async (a) => process.exit(await cmdCheck(a)), scan: async (a) => process.exit(await cmdScan(a)) };
const argv = process.argv.slice(2);
const cmd = argv[0];
if (!CMDS[cmd]) {
  console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(1).filter((l, i, all) => all.slice(0, i + 1).every((x) => x.startsWith("//"))).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
  process.exit(cmd ? 2 : 0);
}
CMDS[cmd](parseArgs(argv.slice(1))).catch((e) => die(e.message, /401|invalid_api_key|unauthorized/i.test(e.message) ? "the key was refused: make a new one at elevenlabs.io → Developers → API keys" : /payment|subscription|paid/i.test(e.message) ? "this needs a paid ElevenLabs plan (the Music API is paid only)" : undefined));
