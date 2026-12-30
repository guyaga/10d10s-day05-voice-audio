#!/usr/bin/env node
// ai-voice-audio doctor: checks what is installed and connected, then prints the next step in plain words.
// Free to run: it only reads your plan, it never generates audio.
import { findKey, findCli, cliLoggedIn, cli, api, hasTool } from "./lib.mjs";

const OS = process.platform === "darwin" ? "mac" : process.platform === "win32" ? "win" : "linux";
const ok = (s) => console.log(`  ✓ ${s}`);
const no = (s) => console.log(`  ✗ ${s}`);
const tip = (s) => console.log(`      ${s}`);
const next = [];

console.log("\nai-voice-audio doctor\n");

// 1. Node
const major = Number(process.versions.node.split(".")[0]);
if (major >= 18) ok(`Node ${process.versions.node}`);
else { no(`Node ${process.versions.node} is too old (need 18 or newer)`); next.push("Install Node 22 from https://nodejs.org and open a new terminal."); }

// 2. ffmpeg (checks lengths, mixes voice into video). Optional.
if (hasTool("ffmpeg") && hasTool("ffprobe")) ok("ffmpeg + ffprobe");
else {
  no("ffmpeg not found (optional: needed to check lengths and add audio to videos)");
  tip(OS === "win" ? "winget install Gyan.FFmpeg" : OS === "mac" ? "brew install ffmpeg" : "sudo apt install ffmpeg");
}

// 3. ElevenLabs CLI (first choice)
const c = findCli();
const loggedIn = c ? cliLoggedIn() : false;
if (c) ok(`ElevenLabs CLI ${c.version.replace(/^elevenlabs\s*/, "")}${loggedIn ? " (signed in)" : ""}`);
else {
  no("ElevenLabs CLI not installed (recommended)");
  tip("npm install -g @elevenlabs/cli");
}

// 4. Key
const { key, source } = findKey();
if (key) {
  ok(`API key found: ${source}`);
  if (source.startsWith("ELEVEN_API_KEY")) tip("Tip: the new name is ELEVENLABS_API_KEY. The old name keeps working here.");
} else if (!loggedIn) {
  no("No API key and the CLI is not signed in");
}

// 5. Live check (free): read the plan
let plan = null;
try {
  if (c && (key || loggedIn)) plan = JSON.parse(cli(["user", "subscription", "get", "--format", "json"], { key }));
  else if (key) plan = (await api("GET", "/v1/user/subscription", { key })).json;
} catch (e) {
  no(`ElevenLabs refused the connection: ${e.message.slice(0, 160)}`);
  next.push("Make a new API key at elevenlabs.io → Developers → API keys, set it as ELEVENLABS_API_KEY, open a new terminal, and run this doctor again.");
}
if (plan) {
  const left = plan.character_limit - plan.character_count;
  ok(`Connected. Plan: ${plan.tier}. Credits left this month: ${left.toLocaleString("en-US")} of ${plan.character_limit.toLocaleString("en-US")}`);
  if (plan.tier === "free") tip("Free plan: narration, dialogue and sound effects work. Music needs a paid plan (Starter and up).");
}

// Next steps
if (!plan && !next.length) {
  if (!c) {
    next.push("Easiest: install the official CLI and sign in with your browser:");
    next.push("    npm install -g @elevenlabs/cli");
    next.push("    elevenlabs auth login");
    next.push("  (No account yet? `npx -y @elevenlabs/cli@latest onboard init` creates one and a key for you.)");
  } else if (!loggedIn) {
    next.push("Sign in to the CLI with your browser:   elevenlabs auth login");
  }
  next.push("Or paste a key instead (elevenlabs.io → Developers → API keys):");
  next.push(OS === "win" ? '    setx ELEVENLABS_API_KEY "your-key"     (then open a new terminal)' : '    export ELEVENLABS_API_KEY="your-key"   (add it to ~/.zshrc or ~/.bashrc)');
  next.push("No ElevenLabs account and don't want one? Use the gemini-tts skill: cheap, paid per use, same GEMINI_API_KEY as the image skill,");
  next.push("  Hebrew included: https://github.com/guyaga/gemini-tts-skill");
}

console.log("");
if (next.length) {
  console.log("Next step:");
  for (const l of next) console.log("  " + l);
  console.log("");
  process.exit(1);
}
console.log('All set. Try: node scripts/el.mjs tts --text "[warm] Hello there!" -o output/hello.wav\n');
