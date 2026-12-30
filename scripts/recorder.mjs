#!/usr/bin/env node
// Voice recorder for cloning: a small local page that helps the member record clean takes
// with a reading script, a mic check and quality warnings, then saves WAV files for `el.mjs clone`.
//
//   node recorder.mjs                 # saves into ./voice-samples, opens the browser
//   node recorder.mjs --out my-voice --port 4747 --lang he --no-open
//
// Runs on 127.0.0.1 only. Nothing leaves the computer until you run the clone command.
import http from "node:http";
import { readFileSync, mkdirSync, writeFileSync, readdirSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { exec } from "node:child_process";

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d; };
const OUT = resolve(opt("out", "voice-samples"));
const PORT = Number(opt("port", 4747));
const LANG = opt("lang", "he") === "en" ? "en" : "he";
const OPEN = !args.includes("--no-open");

const page = () => readFileSync(join(HERE, "recorder.html"), "utf8").replace("__LANG__", LANG);

const server = http.createServer((req, res) => {
  if (req.method === "GET" && (req.url === "/" || req.url.startsWith("/?"))) {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(page());
  }
  if (req.method === "POST" && req.url.startsWith("/save")) {
    const u = new URL(req.url, "http://x");
    const name = (u.searchParams.get("name") || "take").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "take";
    const chunks = []; let size = 0;
    req.on("data", (c) => { size += c.length; if (size > 60 * 1024 * 1024) { res.writeHead(413); res.end(); req.destroy(); } else chunks.push(c); });
    req.on("end", () => {
      const buf = Buffer.concat(chunks);
      if (buf.slice(0, 4).toString() !== "RIFF") { res.writeHead(400); return res.end("not a WAV file"); }
      mkdirSync(OUT, { recursive: true });
      const n = readdirSync(OUT).filter((f) => f.startsWith(name + "-") && f.endsWith(".wav")).length + 1;
      const file = join(OUT, `${name}-${n}.wav`);
      writeFileSync(file, buf);
      console.log(`saved ${file} (${(buf.length / 1048576).toFixed(1)} MB)`);
      res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ ok: true, file }));
    });
    return;
  }
  if (req.method === "POST" && req.url === "/done") {
    const files = readdirSync(OUT).filter((f) => f.endsWith(".wav")).map((f) => join(OUT, f));
    console.log("\nRecording finished. Files for cloning:\n" + files.map((f) => "  " + f).join("\n"));
    console.log(`\nNext: node el.mjs clone --name "My voice" --files ${files.map((f) => `"${f}"`).join(",")}`);
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ ok: true, files, out: OUT }));
    return;
  }
  res.writeHead(404); res.end();
});

server.listen(PORT, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${PORT}/`;
  console.log(`Voice recorder: ${url}\nTakes are saved in: ${OUT}\nPress Ctrl+C when you are done.`);
  if (OPEN) exec(process.platform === "win32" ? `start "" "${url}"` : process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`);
});
server.on("error", (e) => { console.error(e.code === "EADDRINUSE" ? `Port ${PORT} is busy: run with --port 4848` : e.message); process.exit(1); });
