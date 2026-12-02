/* jsdom test for v62 "What your brain said would happen" — the thought record.
   Boots the real index.html + app.js (stubbed audio/geo/network) and exercises:
   setup carries the optional thought card (thought input + 0-10 fear slider with
   live label) and a read-back strip that stays hidden with no completed record;
   starting a trip with a thought stores one pending prediction key, blank means
   none; reflection shows the prediction-vs-reality card only when a prediction
   exists, and Done saves thought + fear + actual on the journal entry (actual
   null when left blank) and clears the pending key; the next setup reads back
   the completed record ("Last time you thought ... What happened: ...");
   History renders the pair; a corrupt pending key or journal never breaks
   setup or reflection; the panic screen carries no thought markup; version
   markers; no voice, no paywall.
   Usage: node tools/tests/test-thought.js  (run from the project root) */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(cond, label) {
  if (cond) { pass++; console.log('  ok  ' + label); }
  else { fail++; console.log('  FAIL ' + label); }
}
function param() {
  return {
    value: 0,
    setValueAtTime() {}, linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {}, cancelScheduledValues() {}
  };
}
function nodeStub() { return { connect() {}, disconnect() {} }; }

function boot() {
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  html = html.replace(/<script src="(drift|trimap|crisis|metros|stations|app|stopheads|guide|sound|calm42|ready|platform|clock)\.js"><\/script>/g, '<!-- inlined by test -->');
  const dom = new JSDOM(html, {
    url: 'https://i-hate-trains-aaryan0909s-projects.vercel.app/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.AudioContext = function () {
        return {
          sampleRate: 44100,
          currentTime: 0,
          destination: {},
          state: 'running',
          resume() {},
          createOscillator() { return { connect() {}, start() {}, stop() {}, frequency: { value: 0 }, detune: { value: 0 }, type: '' }; },
          createGain() { return { connect() {}, gain: param() }; },
          createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null, loop: false }; },
          createBiquadFilter() { return { connect() {}, frequency: { value: 0 }, Q: { value: 0 }, type: '' }; },
          createDynamicsCompressor() { return { connect() {}, threshold: { value: 0 }, ratio: { value: 0 } }; },
          createBuffer(ch, len) { return { getChannelData() { return new Float32Array(len); } }; }
        };
      };
      Object.defineProperty(window.navigator, 'onLine', { value: true, configurable: true });
      window.navigator.geolocation = {
        watchPosition() { return 1; }, clearWatch() {},
        getCurrentPosition(s) { s({ coords: { latitude: 43.65, longitude: -79.38 } }); }
      };
      window.matchMedia = window.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {} }));
      window.confirm = () => true;
      const ttcRaw = fs.readFileSync(path.join(ROOT, 'ttc.json'), 'utf8');
      window.fetch = function (url) {
        if (String(url).indexOf('ttc.json') !== -1) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(ttcRaw)) });
        }
        return Promise.reject(new Error('offline-test: no network for ' + url));
      };
    }
  });
  const w = dom.window;
  w.localStorage.setItem('iht_onboarded', '1');
  ['drift.js', 'trimap.js', 'crisis.js', 'metros.js', 'stations.js', 'sound.js', 'app.js', 'stopheads.js', 'guide.js', 'calm42.js', 'ready.js', 'platform.js', 'clock.js'].forEach(function (f) {
    w.eval(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  });
  return { w: w, d: w.document };
}
function activeId(d) { const a = d.querySelector('.screen.active'); return a ? a.id : null; }
function click(el) { el.click(); }
function input(w, el, value) {
  el.value = value;
  el.dispatchEvent(new w.Event('input', { bubbles: true }));
}
function goSetup(env) {
  const d = env.d;
  click(d.getElementById('btn-start-ride'));
  click(d.querySelector('#screen-checkin .feelbtn[data-feel="steady"]'));
  click(d.getElementById('btn-checkin-continue'));
  click(d.querySelector('#screen-checklist [data-go="screen-setup"]'));
  ok(activeId(d) === 'screen-setup', 'checklist -> ride setup');
}
function startTrip(env) { click(env.d.getElementById('btn-start-trip')); }
function endRide(env) {
  click(env.d.getElementById('btn-im-home'));
  ok(activeId(env.d) === 'screen-reflect', 'I\'m off -> reflection');
}
function journal(env) { return JSON.parse(env.w.localStorage.getItem('iht_journal') || '[]'); }
function pending(env) { return env.w.localStorage.getItem('iht_pending_prediction'); }

const THOUGHT = 'I\u2019ll be trapped in the tunnel';
const ACTUAL = 'Nothing \u2014 I got off at my stop';

console.log('markup + version markers:');
let t = boot();
ok(t.d.getElementById('thought-card') !== null, 'setup carries the thought card');
ok(t.d.getElementById('in-thought') !== null, 'thought input present');
const fear = t.d.getElementById('in-thought-fear');
ok(fear && fear.getAttribute('min') === '0' && fear.getAttribute('max') === '10', 'fear slider is 0-10');
ok(t.d.getElementById('thought-fear-val').textContent === '5 / 10', 'fear label starts at 5 / 10');
ok(t.d.getElementById('thought-readback').hidden === true, 'read-back strip hidden with an empty journal');
ok(t.d.getElementById('thought-compare').hidden === true, 'compare card hidden until a prediction exists');
const panicHtml = t.d.getElementById('screen-panic').innerHTML;
ok(panicHtml.indexOf('thought') === -1, 'panic screen carries no thought markup');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
ok(sw.indexOf('iht-v62') !== -1, 'sw.js cache is iht-v62');
ok(t.d.getElementById('app-version').textContent.indexOf('62') !== -1, 'About reads version 62');
ok(fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8').indexOf('speechSynthesis') === -1, 'no voice anywhere (speechSynthesis absent)');

console.log('fear slider label follows the slider:');
t = boot();
goSetup(t);
input(t.w, t.d.getElementById('in-thought-fear'), '7');
ok(t.d.getElementById('thought-fear-val').textContent === '7 / 10', 'label reads 7 / 10 after sliding (got ' + t.d.getElementById('thought-fear-val').textContent + ')');

console.log('full flow: thought -> trip -> reality -> journal -> read-back:');
t = boot();
goSetup(t);
ok(t.d.getElementById('thought-readback').hidden === true, 'read-back hidden with an empty journal');
t.d.getElementById('in-thought').value = THOUGHT;
input(t.w, t.d.getElementById('in-thought-fear'), '7');
startTrip(t);
ok(activeId(t.d) === 'screen-trip', 'start trip with a thought');
const pend = JSON.parse(pending(t) || 'null');
ok(pend && pend.thought === THOUGHT && pend.fear === 7, 'pending prediction stored (got ' + pending(t) + ')');
endRide(t);
ok(t.d.getElementById('thought-compare').hidden === false, 'compare card shown with a pending prediction');
const cmpText = t.d.getElementById('thought-compare-text').textContent;
ok(cmpText.indexOf(THOUGHT) !== -1 && cmpText.indexOf('7/10') !== -1, 'compare card names the thought and the fear (got ' + cmpText + ')');
t.d.getElementById('in-thought-actual').value = ACTUAL;
t.d.querySelector('#screen-reflect .feelbtn[data-r="calmer"]').click();
t.d.getElementById('btn-reflect-done').click();
ok(activeId(t.d) === 'screen-home', 'Done returns home');
ok(pending(t) === null, 'pending prediction cleared after save');
const saved = journal(t);
ok(saved.length === 1, 'one journal entry saved');
ok(saved[0].prediction && saved[0].prediction.thought === THOUGHT, 'entry carries the thought');
ok(saved[0].prediction && saved[0].prediction.fear === 7, 'entry carries the fear');
ok(saved[0].prediction && saved[0].prediction.actual === ACTUAL, 'entry carries what actually happened');
goSetup(t);
ok(t.d.getElementById('thought-readback').hidden === false, 'read-back strip shown on the next setup');
const rbText = t.d.getElementById('thought-readback-text').textContent;
ok(rbText.indexOf(THOUGHT) !== -1 && rbText.indexOf(ACTUAL) !== -1, 'read-back names the thought and the reality (got ' + rbText + ')');
ok(t.d.getElementById('in-thought').value === '', 'thought input starts fresh each ride');
click(t.d.querySelector('[data-go="screen-history"]'));
ok(activeId(t.d) === 'screen-history', 'history reachable');
const histText = t.d.getElementById('history-list').textContent;
ok(histText.indexOf(THOUGHT) !== -1 && histText.indexOf(ACTUAL) !== -1, 'history shows thought next to reality (got ' + histText + ')');

console.log('blank thought means no prediction, nothing forced:');
t = boot();
goSetup(t);
startTrip(t);
ok(pending(t) === null, 'no pending prediction when the thought is blank');
endRide(t);
ok(t.d.getElementById('thought-compare').hidden === true, 'compare card hidden with no prediction');
t.d.getElementById('btn-reflect-done').click();
const saved2 = journal(t);
ok(saved2.length === 1 && !saved2[0].prediction, 'journal entry has no prediction field');
goSetup(t);
ok(t.d.getElementById('thought-readback').hidden === true, 'read-back stays hidden with no completed record');

console.log('thought with no actual: stored, but no read-back yet:');
t = boot();
goSetup(t);
t.d.getElementById('in-thought').value = THOUGHT;
startTrip(t);
endRide(t);
ok(t.d.getElementById('thought-compare').hidden === false, 'compare shown with a pending prediction');
t.d.getElementById('btn-reflect-done').click();
const saved3 = journal(t);
ok(saved3.length === 1 && saved3[0].prediction && saved3[0].prediction.actual === null, 'actual is null when left blank');
goSetup(t);
ok(t.d.getElementById('thought-readback').hidden === true, 'read-back needs both thought and reality');

console.log('corrupt storage never breaks setup or reflection:');
t = boot();
t.w.localStorage.setItem('iht_pending_prediction', '{not json');
t.w.localStorage.setItem('iht_journal', 'not json at all');
goSetup(t);
ok(activeId(t.d) === 'screen-setup', 'setup survives a corrupt journal and pending key');
ok(t.d.getElementById('thought-readback').hidden === true, 'read-back hidden on corrupt data');
startTrip(t);
endRide(t);
ok(t.d.getElementById('thought-compare').hidden === true, 'compare hidden on corrupt pending key');
t.d.getElementById('btn-reflect-done').click();
ok(activeId(t.d) === 'screen-home', 'Done still returns home on corrupt data');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
