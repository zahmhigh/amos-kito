// Records a 15–25 s portrait promo clip of Amos Kito.
//
//   cd tools
//   npm install            (first time: Playwright)
//   node record-clip.js
//   node record-clip.js --swat     ends on the sleeper's swat instead of a crash
//
// Serves the game locally, opens it with ?record=1 in a 1080x1920 portrait
// viewport (360x640 at device scale 3), lets src/record.js direct the run
// (title, autopilot, NEPA, crash, game over, end card), and records the
// canvas plus the game's audio with MediaRecorder. ffmpeg then converts it to
// tools/out/amos-kito-clip.mp4 (H.264 + AAC, 30 fps, faststart).

const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const SWAT = process.argv.includes('--swat');
const NAME = SWAT ? 'amos-kito-clip-swat' : 'amos-kito-clip';
const WEBM = path.join(OUT, `${NAME}.webm`);
const MP4 = path.join(OUT, `${NAME}.mp4`);
// A visible browser window records smoother (more GPU help) than headless; --headless to hide it.
const HEADED = !process.argv.includes('--headless');

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg',
};

function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(ROOT, url === '/' ? 'index.html' : url);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve();
  const port = server.address().port;

  // Edge (or Chrome via REC_CHANNEL=chrome) with the GPU on: the headless shell
  // renders on the CPU and can't keep up with a 1080x1920 canvas at 60 fps.
  const browser = await chromium.launch({
    channel: process.env.REC_CHANNEL || 'msedge',
    headless: !HEADED,
    args: [
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--use-angle=d3d11',
      '--enable-gpu-rasterization',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--disable-features=CalculateNativeWinOcclusion',
    ],
  });
  const page = await browser.newPage({
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 3,
  });
  page.on('console', (m) => { if (m.type() === 'error') console.log('[page]', m.text()); });
  page.on('pageerror', (e) => console.log('[page error]', e.message));

  // Recorded chunks come back to Node as base64, in order.
  const chunks = [];
  await page.exposeFunction('recChunk', (b64) => { chunks.push(Buffer.from(b64, 'base64')); });

  await page.goto(`http://127.0.0.1:${port}/?record=1${SWAT ? '&swat=1' : ''}`);
  await page.waitForFunction(() => window.rec && window.rec.voicesLoaded() >= 4, null, { timeout: 15000 });

  console.log('Recording...');
  const t0 = Date.now();
  const stats = await page.evaluate(async () => {
    const { canvas, audioStream } = window.rec;
    if (canvas.width !== 1080 || canvas.height !== 1920) throw new Error(`canvas is ${canvas.width}x${canvas.height}`);
    const video = canvas.captureStream(30);
    const tracks = [...video.getVideoTracks(), ...(audioStream ? audioStream.getAudioTracks() : [])];
    const stream = new MediaStream(tracks);
    const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      .find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 16e6, audioBitsPerSecond: 192e3 });

    let chain = Promise.resolve();
    rec.ondataavailable = (e) => {
      if (!e.data.size) return;
      chain = chain.then(async () => {
        const bytes = new Uint8Array(await e.data.arrayBuffer());
        let s = '';
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        await window.recChunk(btoa(s));
      });
    };
    const stopped = new Promise((r) => { rec.onstop = r; });

    // Frame-rate check: count animation frames while recording.
    let frames = 0;
    let counting = true;
    const count = () => { frames++; if (counting) requestAnimationFrame(count); };
    requestAnimationFrame(count);

    rec.start(1000);
    const start = performance.now();
    window.rec.start();
    await new Promise((r) => {
      const poll = () => (window.rec.phase === 'done' ? r() : setTimeout(poll, 20));
      poll();
    });
    // Hold the last frame a moment so the end card isn't cut short.
    await new Promise((r) => setTimeout(r, 150));
    counting = false;
    rec.stop();
    await stopped;
    await chain;
    const seconds = (performance.now() - start) / 1000;
    return { mimeType, seconds, fps: frames / seconds, audio: !!audioStream, log: window.rec.log };
  });

  console.log(`Recorded ${stats.seconds.toFixed(2)} s (${stats.mimeType}), page ran at ${stats.fps.toFixed(1)} fps, audio: ${stats.audio}`);
  for (const l of stats.log) console.log(`  play ${String(l.playT).padStart(5)} s  score ${String(l.score).padStart(2)}  ${l.what}`);
  console.log(`(wall clock ${((Date.now() - t0) / 1000).toFixed(1)} s)`);

  await browser.close();
  server.close();
  fs.writeFileSync(WEBM, Buffer.concat(chunks));

  // H.264 + AAC, 30 fps, 1080x1920, faststart. maxrate keeps it under ~10 MB.
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', WEBM,
    '-vf', 'fps=30,scale=1080:1920:flags=lanczos,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-level', '4.2',
    '-crf', '20', '-maxrate', '3000k', '-bufsize', '6000k', '-g', '60',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart', '-r', '30',
    MP4,
  ], { stdio: 'inherit' });

  const size = fs.statSync(MP4).size;
  const dur = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', MP4]).toString().trim();
  console.log(`Wrote ${path.relative(ROOT, MP4)}: ${(+dur).toFixed(2)} s, ${(size / 1024 / 1024).toFixed(2)} MB`);
}

main().catch((e) => { console.error(e); process.exit(1); });
