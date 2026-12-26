// Finds the main live video for channels marked "find: true" and writes live.js.
// It reads each channel's public list of streams and picks the most watched live one.
const fs = require('fs');
const vm = require('vm');
const file = __dirname + '/live.js';
const load = (f) => { const box = {}; vm.runInNewContext(fs.readFileSync(f, 'utf8'), box); return box; };

function items(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (node.richItemRenderer) out.push(JSON.stringify(node.richItemRenderer.content));
  else Object.values(node).forEach((v) => items(v, out));
  return out;
}
function watching(text) {
  const m = /"([\d.,]+)([KM]?) watching/.exec(text);
  return m ? parseFloat(m[1].replace(/,/g, '')) * ({ K: 1e3, M: 1e6 }[m[2]] || 1) : 0;
}
async function findLive(channel) {
  const res = await fetch(`https://www.youtube.com/channel/${channel}/streams`, {
    headers: { 'accept-language': 'en', cookie: 'SOCS=CAI' }, signal: AbortSignal.timeout(12000),
  });
  const data = /var ytInitialData = (\{.*?\});<\/script>/s.exec(await res.text());
  if (!data) throw new Error('unexpected page, HTTP ' + res.status);
  const all = items(JSON.parse(data[1]));
  if (!all.length) throw new Error('empty stream list');
  return all.filter((t) => t.includes('BADGE_STYLE_LIVE'))
    .map((t) => ({ id: /"(?:contentId|videoId)":"([\w-]{11})"/.exec(t)?.[1], n: watching(t) }))
    .filter((v) => v.id).sort((a, b) => b.n - a.n)[0]?.id;
}

(async () => {
  const old = fs.existsSync(file) ? load(file).LIVE : {};
  const live = {};
  const queue = load(__dirname + '/channels.js').CHANNELS.filter((c) => c.find);
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let c; (c = queue.shift());) {
      if (old[c.yt]) live[c.yt] = old[c.yt]; // a failed lookup never removes a working one
      for (let i = 1; i <= 4; i++) {
        try {
          const id = await findLive(c.yt);
          if (id) live[c.yt] = id; else delete live[c.yt];
          console.log(c.n, id || 'not live');
          break;
        } catch (e) {
          console.log(c.n, 'attempt', i, e.message);
          await new Promise((r) => setTimeout(r, 1000));
        }
      }
    }
  }));
  const sorted = Object.fromEntries(Object.entries(live).sort());
  fs.writeFileSync(file, '// Written by refresh-live.js\nvar LIVE = ' + JSON.stringify(sorted, null, 2) + ';\n');
})();
