// Finds the current live video for channels marked "find: true" and writes live.js.
const fs = require('fs');
const vm = require('vm');
const file = __dirname + '/live.js';
const load = (f) => { const box = {}; vm.runInNewContext(fs.readFileSync(f, 'utf8'), box); return box; };

(async () => {
  const live = fs.existsSync(file) ? { ...load(file).LIVE } : {};
  await Promise.all(load(__dirname + '/channels.js').CHANNELS.filter((c) => c.find).map(async (c) => {
    for (let i = 0; i < 4; i++) {
      try {
        const res = await fetch(`https://www.youtube.com/channel/${c.yt}/live`, {
          headers: { 'accept-language': 'en', cookie: 'SOCS=CAI' }, signal: AbortSignal.timeout(10000),
        });
        const url = /<link rel="canonical" href="([^"]+)"/.exec(await res.text())?.[1];
        if (!url) throw new Error('unexpected page, HTTP ' + res.status);
        const id = /[?&]v=([\w-]{11})(?:&|$)/.exec(url)?.[1];
        if (id) live[c.yt] = id; else delete live[c.yt]; // no video means not live now
        return console.log(c.n, id || 'not live');
      } catch (e) {
        console.log(c.n, 'attempt', i + 1, e.message);
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
    console.log(c.n, 'keeping the previous video'); // a failed lookup never removes a working one
  }));
  const sorted = Object.fromEntries(Object.entries(live).sort());
  fs.writeFileSync(file, '// Written by refresh-live.js\nvar LIVE = ' + JSON.stringify(sorted, null, 2) + ';\n');
})();
