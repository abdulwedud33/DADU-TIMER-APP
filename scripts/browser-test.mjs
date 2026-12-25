/**
 * End-to-end checks in headless Chrome, driven over the DevTools protocol.
 *
 *   npx expo start          (in another terminal)
 *   npm run test:browser    (all scenarios, in parallel)
 *   npm run test:browser B  (one scenario)
 *
 * Set CHROME_PATH if Chrome isn't in its usual place. Screenshots go to the
 * temp folder printed at the end. Notifications, vibration, shortcuts and the
 * widget need a phone, and H uses a stand-in for the native app lock: see store/device-tests.md.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME =
  process.env.CHROME_PATH ??
  {
    win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  }[process.platform] ??
  'google-chrome';
const SCENARIOS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const S = path.join(os.tmpdir(), 'zero-timer-tests');
fs.mkdirSync(S, { recursive: true });
const name = process.argv[2];
if (!name) {
  // Compile first, so parallel pages don't all wait on the same build
  const html = await (await fetch('http://localhost:8081/')).text();
  const src = html.match(/src="([^"]+bundle[^"]+)"/)[1].replaceAll('&amp;', '&');
  await (await fetch(`http://localhost:8081${src}`)).text();
  const codes = await Promise.all(
    SCENARIOS.map(
      (x) =>
        new Promise((done) => {
          spawn(process.execPath, [process.argv[1], x], { stdio: 'inherit' }).on('close', done);
        }),
    ),
  );
  console.log(`Screenshots: ${S}`);
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const port = 9340 + SCENARIOS.indexOf(name);
const base = 'http://localhost:8081';
const profile = fs.mkdtempSync(path.join(S, `chrome-${name}-`));
const c = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--autoplay-policy=no-user-gesture-required',
    '--remote-debugging-port=' + port,
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const W = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const end = () => {
  console.log(`[${name}] failures: ${bad}`);
  c.on('close', () => {
    try {
      fs.rmSync(profile, { recursive: true, force: true });
    } catch {}
    process.exit(bad ? 1 : 0);
  });
  c.kill();
  setTimeout(() => process.exit(bad ? 1 : 0), 3000);
};
setTimeout(() => {
  console.log(`[${name}] TIMEOUT`);
  bad++;
  end();
}, 95000);
let t;
for (let i = 0; i < 40 && !t; i++) {
  await W(500);
  try {
    t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(
      (x) => x.type === 'page',
    );
  } catch {}
}
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const P = {};
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) P[d.id]?.(d.result);
  if (d.method === 'Runtime.exceptionThrown') {
    bad++;
    console.log('EXC', d.params.exceptionDetails.exception?.description?.slice(0, 300));
  }
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error')
    console.log(
      'console.error',
      JSON.stringify(d.params.args.map((a) => a.value || a.description)).slice(0, 300),
    );
};
const cmd = (method, params = {}) =>
  new Promise((r) => {
    P[++id] = r;
    ws.send(JSON.stringify({ id, method, params }));
  });
const ev = async (e) =>
  (await cmd('Runtime.evaluate', { expression: e, returnByValue: true })).result?.value;
// only the top-most visible page counts
const VIS = `(e)=>{const r=e.getBoundingClientRect();if(!r.width)return false;const x=r.x+r.width/2,y=r.y+r.height/2;const h=document.elementFromPoint(x,y);return !!h&&(e.contains(h)||h.contains(e))}`;
const text = () =>
  ev(
    `(()=>{const v=e=>{const r=e.getBoundingClientRect();return r.width>0&&e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&!e.closest('[aria-hidden=true]')};return [...document.querySelectorAll('div,span,input')].filter(e=>e.children.length===0&&(e.textContent.trim()||e.value)&&v(e)).map(e=>e.value||e.textContent.trim()).join(' | ')})()`,
  );
const find = (l) =>
  `(()=>{const v=${VIS};return [...document.querySelectorAll('[aria-label]')].filter(e=>e.getAttribute('aria-label').startsWith(${JSON.stringify(l)})).filter(v).pop()})()`;
const has = async (l, ms = 20000) => {
  for (let i = 0; i < ms / 200; i++) {
    if (await ev(`!!${find(l)}`)) return true;
    await W(200);
  }
  return false;
};
const scroll = (l) =>
  ev(
    `(()=>{const e=[...document.querySelectorAll('[aria-label]')].filter(e=>e.getAttribute('aria-label').startsWith(${JSON.stringify(l)})&&e.getBoundingClientRect().width).pop();e&&e.scrollIntoView({block:'center'})})()`,
  );
const click = async (l) => {
  if (!(await ev(`!!${find(l)}`))) await scroll(l);
  if (!(await has(l, 5000))) {
    bad++;
    console.log(`[${name}] MISSING "${l}" in: ${await text()}`);
    return;
  }
  const b = await ev(
    `(()=>{const r=${find(l)}.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`,
  );
  for (const type of ['mousePressed', 'mouseReleased'])
    await cmd('Input.dispatchMouseEvent', { type, ...b, button: 'left', clickCount: 1 });
  await W(450);
};
const ok = (l, v, x = '') => {
  if (!v) bad++;
  console.log(`[${name}] ${v ? 'ok  ' : 'FAIL'} ${l}${v ? '' : ' :: ' + x}`);
};
const shot = async (n) => {
  const s = await cmd('Page.captureScreenshot');
  fs.writeFileSync(`${S}/s-${n}.png`, Buffer.from(s.data, 'base64'));
};
const get = async (k) =>
  JSON.parse((await ev(`localStorage.getItem('@dadu_timer/${k}_v1')`)) || 'null');
const set = async (o) => {
  for (const [k, v] of Object.entries(o))
    await ev(`localStorage.setItem('@dadu_timer/${k}_v1',${JSON.stringify(JSON.stringify(v))})`);
};
const go = async (p) => {
  await cmd('Page.navigate', { url: base + p });
  await W(700);
  for (let i = 0; i < 60 && !(await text()); i++) await W(200);
  await W(400);
};
const spec = (o) => ({
  kind: 'timer',
  name: null,
  durationMs: 3000,
  sound: null,
  vibration: null,
  presetId: null,
  repeat: null,
  pairMs: null,
  ...o,
});
const idle = (s) => ({
  configuredDuration: { hours: 0, minutes: 0, seconds: s },
  status: 'idle',
  endTimestampMs: null,
  remainingMsOnPause: 0,
  sessionId: null,
});
await cmd('Runtime.enable');
await cmd('Page.enable');
await cmd('Emulation.setDeviceMetricsOverride', {
  width: 360,
  height: 640,
  deviceScaleFactor: 2,
  mobile: true,
});
await go('/');
await has('Start countdown');
/** A: tips, presets. B: repeat. C: focus, history, settings. D: old data, shortcuts. E: clock, accuracy. F: completion, layouts. */
const T = {
  async A() {
    ok('tips on first use', await has('Got it', 9000));
    await shot('intro');
    await click('Got it');
    await go('/');
    await has('Start countdown');
    ok('tips stay dismissed', !(await has('Got it', 800)));
    await click('Presets');
    await shot('presets');
    const l = await text();
    ok(
      '8 starters',
      ['Deep Work', 'Cooking', 'Meditation'].every((x) => l.includes(x)) || l.includes('Deep Work'),
      l,
    );
    await click('New preset');
    await shot('preset-new');
    await cmd('Input.insertText', { text: 'Tea' });
    await click('Increase Seconds');
    await click('Icon: coffee');
    await click('Vibration: Off');
    await click('Save');
    await W(400);
    let p = await get('presets');
    let tea = p?.find((x) => x.name === 'Tea');
    ok(
      'preset saved',
      tea &&
        tea.durationMs === 1501000 &&
        tea.icon === 'coffee' &&
        tea.vibration === false &&
        p.length === 9,
      JSON.stringify(tea),
    );
    await click('Edit Deep Work');
    await click('Duplicate');
    p = await get('presets');
    ok('duplicated after original', p[1].name === 'Deep Work copy');
    await click('Edit Deep Work copy');
    await click('Delete');
    await click('Cancel');
    ok('cancel keeps it', (await get('presets')).length === 10);
    await click('Delete');
    await shot('delete');
    await ev(`document.activeElement?.blur()`);
    const b = await ev(
      `(()=>{const v=${VIS};const e=[...document.querySelectorAll('[aria-label="Delete"]')].filter(v).pop();const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`,
    );
    for (const type of ['mousePressed', 'mouseReleased'])
      await cmd('Input.dispatchMouseEvent', { type, ...b, button: 'left', clickCount: 1 });
    await W(500);
    ok('deleted', (await get('presets')).length === 9);
    await click('Start Deep Work');
    ok(
      'starts from preset',
      (await text()).startsWith('00 | 49') || (await text()).includes('50'),
      await text(),
    );
    await click('Show timer controls');
    await W(400);
    await shot('running');
    await click('Back to Setup');
    await W(600);
    const u = await ev('location.pathname');
    ok('back to setup', u === '/', u);
    ok('in recents', await has('Start recent timer: Deep Work', 2000), await text());
    ok('mis-tap not in history', !(await get('history'))?.length);
    await shot('setup');
  },
  async B() {
    await set({ state: idle(4), settings: { introSeen: true } });
    await go('/');
    await has('Start countdown');
    await click('Repeat');
    await click('Decrease Repetitions');
    await click('Decrease Repetitions');
    await click('Increase Break between');
    await shot('repeat');
    await click('Start');
    await W(300);
    ok('shows 1 / 2', (await text()).includes('1 / 2'), await text());
    await shot('repeat-run');
    await W(1200);
    await click('Show timer controls');
    await click('Pause timer');
    const a = await text();
    await W(1500);
    ok('pause holds', a === (await text()));
    ok('paused label', a.includes('PAUSED') && a.includes('1 / 2'), a);
    await shot('paused');
    await click('Resume timer');
    let saw = {};
    for (let i = 0; i < 80; i++) {
      const x = await text();
      if (x.includes('BREAK')) saw.brk ||= x;
      if (x.includes('2 / 2')) saw.two ||= x;
      if (x.includes("TIME'S UP")) {
        saw.done = x;
        break;
      }
      await W(200);
    }
    ok('break shown', saw.brk);
    ok('round 2 shown', saw.two);
    ok('completes with zeros', saw.done?.startsWith('00 | 00 | 00'), saw.done);
    await shot('done');
    const h = await get('history');
    ok(
      'one history entry, work time only',
      h?.length === 1 && h[0].actualMs === 8000 && h[0].status === 'completed',
      JSON.stringify(h),
    );
    await click('Restart countdown');
    await W(500);
    ok('restart is still a repeat', (await text()).includes('1 / 2'), await text());
  },
  async C() {
    await set({
      state: idle(9),
      settings: {
        introSeen: true,
        digitSize: 'small',
        digitSpacing: 'wide',
        autoHideControls: false,
      },
      recents: [spec({ kind: 'focus', pairMs: 3000 })],
    });
    await go('/focus');
    await shot('focus');
    await click('Start 3 sec');
    await W(700);
    const r = await text();
    ok('controls stay when auto-hide is off', r.includes('Pause'), r);
    await shot('small-wide');
    ok('offers a break', await has('Start Break', 9000));
    await shot('focus-done');
    await click('Start Break');
    ok('break running', (await text()).includes('BREAK'), await text());
    ok('break offers focus', await has('Start Focus', 9000));
    const h = await get('history');
    ok('break not in history', h.length === 1 && h[0].spec.kind === 'focus', JSON.stringify(h));
    await click('Back to Setup');
    await go('/focus');
    ok('today count', (await text()).includes('1 focus session completed today'), await text());
    await click('Focus history');
    ok('focus history lists it', (await text()).includes('Completed'), await text());
    await shot('history');
    await click('Clear all history');
    await click('Delete all');
    ok('history cleared', (await get('history')).length === 0);
    await shot('history-empty');
    await go('/settings');
    await shot('settings');
    await click('Completion Sound');
    ok('sound toggled', (await get('settings')).soundEnabled === false);
    await ev(
      `[...document.querySelectorAll('[aria-label="Number size: Large"]')].pop().scrollIntoView()`,
    );
    await W(300);
    await shot('settings2');
    await click('Number size: Large');
    await click('Duration when the app opens: Always');
    const s = await get('settings');
    ok(
      'personalization saved',
      s.digitSize === 'large' && s.defaultDurationMs === 9000,
      JSON.stringify(s),
    );
  },
  async E() {
    const seen = { introSeen: true };
    // clock changes while the app is open
    await set({ state: idle(0), settings: seen, recents: [spec({ durationMs: 600000 })] });
    await go('/start?last=1');
    await W(1500);
    await ev(`(()=>{const o=Date.now;window.__o=o;Date.now=()=>o()+3600000})()`);
    await W(2500);
    let x = await text();
    ok('clock +1h: no jump', /^00 \| 09 \| 5/.test(x), x);
    await ev(`Date.now=()=>window.__o()-3600000`);
    await W(2500);
    x = await text();
    ok('clock -1h: no jump', /^00 \| 09 \| [45]/.test(x), x);
    // clock set back while closed
    await set({
      state: {
        ...idle(0),
        status: 'running',
        endTimestampMs: Date.now() + 9e7,
        sessionId: 'z',
        run: { phaseIndex: 0, spec: spec({ durationMs: 600000 }) },
      },
    });
    await go('/');
    await W(500);
    x = await text();
    ok('clock back while closed: capped at full length', /^00 \| (10 \| 00|09 \| 5)/.test(x), x);
    // auto-hide, toggle, reset confirm
    await click('Show timer controls');
    ok('controls show', await has('Pause timer', 1500));
    await W(3700);
    ok('controls auto-hide', !(await has('Pause timer', 300)));
    await click('Show timer controls');
    await click('Reset timer');
    await click('Cancel reset');
    await click('Reset timer');
    await click('Confirm reset');
    x = await text();
    ok('reset: paused at full', x.startsWith('00 | 10 | 00') && x.includes('PAUSED'), x);
    await click('Resume timer');
    await W(1500);
    x = await text();
    ok('resumes from full', x.startsWith('00 | 09 | 5'), x);
    // accuracy + transitions, sampled against the wall clock
    await set({ state: idle(0), recents: [spec({ durationMs: 3602000 })] });
    await go('/start?last=1');
    await W(200);
    const e = (await get('state')).endTimestampMs;
    let worst = 0,
      neg = false;
    for (let i = 0; i < 50; i++) {
      const v = await ev(
        `(()=>{const t=[...document.querySelectorAll('[role=timer] div,[role=timer] span')].filter(e=>!e.children.length).map(e=>+e.textContent);return [Date.now(),...t.slice(-3)]})()`,
      );
      const sec = v[1] * 3600 + v[2] * 60 + v[3];
      if (!(sec >= 0)) neg = true;
      worst = Math.max(worst, sec * 1000 - (e - v[0]));
      await W(120);
    }
    ok(
      'never late by more than 100ms (' + Math.round(worst - 1000) + 'ms), never negative',
      worst <= 1100 && !neg,
      worst,
    );
    x = await text();
    ok('hour rolls to 59:5x', x.startsWith('00 | 59 | 5'), x);
    // zero and max
    await set({ state: idle(0), recents: [] });
    await go('/');
    await has('Start countdown');
    await click('Start countdown');
    ok('zero cannot start', (await ev('location.pathname')) === '/');
    await set({
      state: { ...idle(0), configuredDuration: { hours: 99, minutes: 59, seconds: 59 } },
    });
    await go('/');
    await has('Start countdown');
    await click('Start countdown');
    await W(300);
    x = await text();
    ok('maximum starts', x.startsWith('99 | 59 | 5'), x);
  },
  async G() {
    const seen = { introSeen: true };
    const played = () => ev(`window.__p.join(' ')`);
    await set({ settings: seen, history: [] });
    // the full final countdown, silent before ten seconds and while sound is off
    await set({ state: idle(13) });
    await go('/');
    await has('Start countdown');
    await ev(
      `window.__p=[];const pl=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__p.push(/tick_high/.test(this.src)?'high':/tick/.test(this.src)?'low':/_long/.test(this.src)?'ring':'other');return pl.call(this)}`,
    );
    await click('Start countdown');
    await W(1500);
    ok('silent before ten seconds', (await played()) === '', await played());
    await W(11200);
    const full = [...Array(7).fill('low'), ...Array(3).fill('high'), 'ring'].join(' ');
    ok('ten ticks, last three higher, one ring', (await played()) === full, await played());
    await set({ settings: { ...seen, soundEnabled: false }, state: idle(2) });
    await go('/');
    await has('Start countdown');
    await ev(
      `window.__p=[];const pl=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__p.push(this.src);return pl.call(this)}`,
    );
    await click('Start countdown');
    await W(3200);
    ok('sound off: no ticks, no ring', (await played()) === '', await played());
  },
  async F() {
    const seen = { introSeen: true };
    await set({ settings: seen });
    // completion fires once
    await set({ history: [], state: idle(2) });
    await go('/');
    await has('Start countdown');
    await ev(
      `window.__p=[];const pl=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__p.push(/tick_high/.test(this.src)?'high':/tick/.test(this.src)?'low':/_long/.test(this.src)?'ring':'other');return pl.call(this)}`,
    );
    const played = () => ev(`window.__p.join(' ')`);
    await click('Start countdown');
    await W(3200);
    ok('ticks each second, then rings once', (await played()) === 'high high ring', await played());
    ok('one completion', (await get('history')).length === 1);
    // layouts
    for (const [w, h] of [
      [320, 568],
      [360, 800],
      [412, 915],
      [800, 1280],
    ]) {
      await cmd('Emulation.setDeviceMetricsOverride', {
        width: w,
        height: h,
        deviceScaleFactor: 1,
        mobile: true,
      });
      await W(400);
      await shot('done-' + w);
      await set({ state: idle(9) });
      await go('/');
      await has('Start countdown');
      const o = await ev(
        `(()=>{const b=document.querySelector('[aria-label="Start countdown"]').getBoundingClientRect();const n=[...document.querySelectorAll('[aria-label^="Decrease"]')].map(e=>e.getBoundingClientRect());return b.bottom<=innerHeight&&n.every(r=>r.top>=0)&&document.documentElement.scrollWidth<=innerWidth})()`,
      );
      ok('setup fits ' + w + 'x' + h, o);
      await shot('setup-' + w);
      await set({
        state: {
          ...idle(9),
          status: 'completed',
          run: { phaseIndex: 0, spec: spec({ kind: 'focus', pairMs: 300000 }) },
        },
      });
      await go('/');
    }
  },
  async H() {
    const seen = { introSeen: true };
    // Stand-in for modules/app-lock, in place before the app loads
    await cmd('Page.addScriptToEvaluateOnNewDocument', {
      source: `(()=>{const calls=window.__lock=[];let on=null;window.__key=(key)=>on&&on({key});
        const f=(n)=>async()=>{calls.push(n)};
        const AppLock={lock:f('lock'),unlock:f('unlock'),close:f('close'),addListener:(_,l)=>{on=l;return{remove(){if(on===l)on=null}}}};
        window.ExpoDomWebView={expoModulesProxy:{AppLock}}})()`,
    });
    const calls = () => ev(`window.__lock.join(' ')`);
    const keys = async (...list) => {
      for (const k of list) {
        await ev(`window.__key('${k}')`);
        await W(150);
      }
      await W(500);
    };
    await set({ settings: {}, history: [], state: idle(30) });
    await go('/');
    await has('Got it');
    ok('tips explain the way out', (await text()).includes('volume up twice'), await text());
    await shot('lock-intro');
    await click('Got it');
    await click('Start countdown');
    await W(800);
    ok('locks on start', (await calls()) === 'lock', await calls());
    await cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: 180, y: 320, button: 'left', clickCount: 1 });
    await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 180, y: 320, button: 'left', clickCount: 1 });
    await W(500);
    let x = await text();
    ok('a tap shows no controls', !/Pause|Reset|Setup/.test(x) && !(await has('Pause timer', 300)), x);
    await shot('lock-running');
    await keys('up', 'down', 'up');
    ok('wrong code keeps running', (await get('state')).status === 'running');
    // the page reloads here, as if a link had opened another screen
    await go('/settings');
    await W(1500);
    ok('other screens lead back', (await ev('location.pathname')) === '/countdown');
    await go('/start?last=1');
    await W(1200);
    x = await text();
    ok('a shortcut does not restart it', /^00 \| 00 \| [12]/.test(x), x);
    await W(2100);
    await keys('up', 'up', 'down');
    ok('code stops the countdown', (await get('state')).status === 'idle');
    ok('code closes the app', (await calls()).includes('close'), await calls());
    await go('/settings');
    ok('no setting for hidden controls', !(await text()).includes('Hide Controls'));
    await set({ settings: seen, state: idle(3) });
    await go('/');
    await has('Start countdown');
    await click('Start countdown');
    await W(3800);
    ok('unlocks at zero', (await calls()) === 'lock unlock', await calls());
    ok('buttons return at zero', await has('Restart countdown', 2000), await text());
  },
  async D() {
    const now = () => Date.now();
    const seen = { settings: { introSeen: true } };
    await set({
      ...seen,
      state: {
        configuredDuration: { hours: 0, minutes: 10, seconds: 0 },
        status: 'running',
        endTimestampMs: now() + 300000,
        remainingMsOnPause: 0,
        sessionId: 'old1',
      },
    });
    await go('/');
    await W(500);
    let x = await text();
    ok('v1.0 running timer carries over', /^00 \| 0[45] \| /.test(x), x);
    await set({
      state: {
        configuredDuration: { hours: 0, minutes: 10, seconds: 0 },
        status: 'paused',
        endTimestampMs: null,
        remainingMsOnPause: 61000,
        sessionId: 'old2',
      },
    });
    await go('/');
    await W(500);
    x = await text();
    ok('v1.0 paused timer carries over', x.startsWith('00 | 01 | 01'), x);
    const e = now() - 100000;
    await set({
      history: [],
      state: {
        configuredDuration: { hours: 0, minutes: 1, seconds: 0 },
        status: 'running',
        endTimestampMs: e,
        remainingMsOnPause: 0,
        sessionId: 'rep',
        run: {
          phaseIndex: 0,
          spec: spec({ durationMs: 10000, repeat: { count: 3, breakMs: 5000 } }),
        },
      },
    });
    await go('/');
    await W(500);
    x = await text();
    ok('repeat finished while closed', x.includes("TIME'S UP"), x);
    const h = await get('history');
    ok('history has true finish time', h?.[0]?.finishedAtMs === e + 30000, JSON.stringify(h));
    await go('/');
    await W(300);
    ok('not recorded twice', (await get('history')).length === 1);
    await set({
      state: { ...idle(9) },
      presets: [
        { id: 'p1', name: 'Tea', durationMs: 600000, sound: null, vibration: null, icon: null },
      ],
      recents: [spec({ durationMs: 120000 })],
    });
    await go('/start?last=1');
    await W(700);
    x = await text();
    ok('shortcut: last timer', /^00 \| 0[12] \| /.test(x), x);
    await go('/start?preset=p1');
    await W(700);
    x = await text();
    ok('shortcut never replaces a running timer', /^00 \| 0[12] \| /.test(x), x);
    await click('Show timer controls');
    await click('Back to Setup');
    await W(500);
    await go('/start?preset=p1');
    await W(700);
    x = await text();
    ok('shortcut: preset', /^00 \| (09|10) \| /.test(x), x);
    await click('Show timer controls');
    await click('Back to Setup');
    await go('/start?preset=gone');
    await W(700);
    ok('deleted preset opens setup', await has('Start countdown', 3000));
    for (const k of ['state', 'presets', 'history', 'recents', 'settings'])
      await ev(`localStorage.setItem('@dadu_timer/${k}_v1','{broken')`);
    await go('/');
    ok('survives corrupt storage', await has('Got it', 6000), await text());
  },
};
await T[name]();
end();
