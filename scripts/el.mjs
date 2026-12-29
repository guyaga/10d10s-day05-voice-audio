#!/usr/bin/env node
// ai-voice-audio: one script for ElevenLabs narration, dialogue, music, sound effects and voice cloning.
// Uses the official ElevenLabs CLI when it is installed (first choice), otherwise the REST API with your key.
//
//   node el.mjs tts      --text "..." | --file script.txt  [--voice George] [--lang he] [--timestamps] -o out.mp3
//   node el.mjs dialogue --file scene.txt --voices "Dana=Sarah,Avi=George" [--lang he] [--timestamps] -o out.mp3
//   node el.mjs music    --prompt "..." [--seconds 30] [--instrumental] -o music.mp3
//   node el.mjs video-music --video clip.mp4 [--prompt "..."] [--tags "upbeat,cinematic"] [--sfx] -o music.mp3
//   node el.mjs sfx      --prompt "..." [--seconds 2] [--loop] -o sfx.mp3
//   node el.mjs clone    --name "My voice" --files sample.mp3[,more.mp3] [--denoise]
//   node el.mjs voices   [--search word]
//   node el.mjs usage
// Common: --via auto|cli|api (default auto), --model <id>, --dry-run (print the request, spend nothing)
import * as fs from "node:fs";
import * as path from "node:path";
import { findKey, findCli, cli, api, probeDuration, wordsFromAlignment, r3 } from "./lib.mjs";

export const DEFAULTS = {
  tts: "eleven_v4",            // the newest, most natural model; the only one with good Hebrew
  music: "music_v2_5",          // set explicitly: music_v1 (the old API default) is removed on 31.01.2027
  sfx: "eleven_text_to_sound_v3",
  stability: 0.5,
  similarity: 0.8,
  format: "mp3_44100_128",
};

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
    "run  node scripts/doctor.mjs  for the next step. No ElevenLabs account? The gemini-tts skill is the free route (it uses the same GEMINI_API_KEY as the image skill)."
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
  const out = outPath(a, "output/narration.mp3");
  const ts = !!a.timestamps;
  if (dry(a, `POST /v1/text-to-speech/${vid}${ts ? "/with-timestamps" : ""}`, body)) return;
  const r = route(a);
  let alignment = null;
  if (r.via === "cli") {
    const base = ["text-to-speech", ts ? "convert_with_timestamps" : "convert", "--voice-id", vid, "--output-format", DEFAULTS.format];
    if (ts) {
      const res = JSON.parse(cli([...base, "--format", "json"], { body, key: r.key }));
      fs.writeFileSync(out, Buffer.from(res.audio_base64, "base64"));
      alignment = res.alignment;
    } else cli([...base, "-o", out], { body, key: r.key });
  } else {
    const p = `/v1/text-to-speech/${encodeURIComponent(vid)}${ts ? "/with-timestamps" : ""}`;
    const res = await api("POST", p, { key: r.key, json: body, query: { output_format: DEFAULTS.format } });
    if (ts) { fs.writeFileSync(out, Buffer.from(res.json.audio_base64, "base64")); alignment = res.json.alignment; }
    else fs.writeFileSync(out, res.buffer);
  }
  const result = { file: out, via: r.via, model: body.model_id, voice_id: vid, duration: probeDuration(out) };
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
  const out = outPath(a, "output/dialogue.mp3");
  if (dry(a, `POST /v1/text-to-dialogue${ts ? "/with-timestamps" : ""}`, { ...body, cast })) return;
  const r = route(a);
  let res = null;
  if (r.via === "cli") {
    const base = ["text-to-dialogue", ts ? "convert_with_timestamps" : "convert", "--output-format", DEFAULTS.format];
    if (ts) res = JSON.parse(cli([...base, "--format", "json"], { body, key: r.key }));
    else cli([...base, "-o", out], { body, key: r.key });
  } else {
    const x = await api("POST", `/v1/text-to-dialogue${ts ? "/with-timestamps" : ""}`, { key: r.key, json: body, query: { output_format: DEFAULTS.format } });
    if (ts) res = x.json; else fs.writeFileSync(out, x.buffer);
  }
  const result = { file: out, via: r.via, model: body.model_id, cast };
  if (ts) {
    fs.writeFileSync(out, Buffer.from(res.audio_base64, "base64"));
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
  report({ voice_id: res.voice_id, name: a.name, via: r.via, next: `node el.mjs tts --voice ${res.voice_id} --text "..." -o test.mp3` });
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

async function cmdUsage(a) {
  const r = route(a);
  const s = r.via === "cli"
    ? JSON.parse(cli(["user", "subscription", "get", "--format", "json"], { key: r.key }))
    : (await api("GET", "/v1/user/subscription", { key: r.key })).json;
  report({ plan: s.tier, used: s.character_count, limit: s.character_limit, left: s.character_limit - s.character_count, via: r.via });
}

// ---------- main ----------
const CMDS = { tts: cmdTts, dialogue: cmdDialogue, music: cmdMusic, "video-music": cmdVideoMusic, sfx: cmdSfx, clone: cmdClone, voices: cmdVoices, usage: cmdUsage };
const argv = process.argv.slice(2);
const cmd = argv[0];
if (!CMDS[cmd]) {
  console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(1, 14).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
  process.exit(cmd ? 2 : 0);
}
CMDS[cmd](parseArgs(argv.slice(1))).catch((e) => die(e.message, /401|invalid_api_key|unauthorized/i.test(e.message) ? "the key was refused: make a new one at elevenlabs.io → Developers → API keys" : /payment|subscription|paid/i.test(e.message) ? "this needs a paid ElevenLabs plan (the Music API is paid only)" : undefined));
