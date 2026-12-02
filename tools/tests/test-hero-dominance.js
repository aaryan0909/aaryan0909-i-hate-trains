/* jsdom test for v61 "One obvious button": the panic-screen hero is genuinely
   dominant — 160px tall, full-bleed fill, 80px icon disc with a 38px glyph, 26px
   title — and the Breathe/Ground tool cards go quiet (76px single-line rows), so
   a rider in tunnel vision lands on the hero first. Same treatment for the
   saved-sequence hero (amber fill); the guide falls to a quiet row when it leads.
   Boots the real index.html + app.js (stubbed audio/geo/network) and proves the
   hero still launches the guide / the saved sequence in both states.
   Usage: node tools/tests/test-hero-dominance.js (run from repo root or tools/tests) */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(cond, label) {
  if (cond) { pass++; console.log('  ok  ' + label); }
  else { fail++; console.log('  FAIL ' + label); }
}

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
const designCss = fs.readFileSync(path.join(ROOT, 'v39-design.css'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

/* Pull one rule block out of the CSS text and read a px value from it. */
function ruleBlock(text, selectorRe) {
  const m = text.match(new RegExp(selectorRe + '\\s*\\{([^}]*)\\}'));
  return m ? m[1] : '';
}
function px(block, prop) {
  const m = block.match(new RegExp(prop + ':\\s*(\\d+)px'));
  return m ? parseInt(m[1], 10) : null;
}

console.log('css: the hero is dominant by size:');
const heroBlock = ruleBlock(css, '\\.po-hero');
ok(px(heroBlock, 'min-height') === 160, 'hero min-height is 160px (got ' + px(heroBlock, 'min-height') + ')');
const heroIc = ruleBlock(css, '\\.po-hero \\.po-ic');
ok(px(heroIc, 'width') === 80 && px(heroIc, 'height') === 80, 'hero icon disc is 80px (got ' + px(heroIc, 'width') + 'x' + px(heroIc, 'height') + ')');
const heroGlyph = ruleBlock(designCss, '\\.po-hero \\.po-ic svg');
ok(px(heroGlyph, 'width') === 38 && px(heroGlyph, 'height') === 38, 'hero glyph is 38px (got ' + px(heroGlyph, 'width') + ')');
const heroTitle = ruleBlock(css, '\\.po-hero \\.po-tx strong');
ok(px(heroTitle, 'font-size') === 26, 'hero title is 26px (got ' + px(heroTitle, 'font-size') + ')');
ok(px(heroBlock, 'min-height') > 92, 'hero is taller than the old 92px tool cards');

console.log('css: full-bleed hero fills:');
const guideHero = ruleBlock(css, '\\.po-guide\\.po-hero');
ok(/background:\s*#0a0c12/.test(guideHero), 'guide hero is solid near-black (#0a0c12)');
const seqHero = ruleBlock(css, '\\.po-seq\\.po-hero');
ok(/#2b1f0d/.test(seqHero) && /#1c1408/.test(seqHero), 'sequence hero is warm amber-dark');
ok(/border-color:\s*rgba\(232,184,111,?\.8\)/.test(seqHero), 'sequence hero keeps the strong amber border');

console.log('css: the tool cards go quiet:');
const quiet = ruleBlock(css, '#screen-panic \\.panicopt:not\\(\\.po-hero\\)');
ok(px(quiet, 'min-height') === 76, 'quiet tool rows are 76px (got ' + px(quiet, 'min-height') + ')');
const quietIc = ruleBlock(css, '#screen-panic \\.panicopt:not\\(\\.po-hero\\) \\.po-ic');
ok(px(quietIc, 'width') === 44 && px(quietIc, 'height') === 44, 'quiet disc is 44px (got ' + px(quietIc, 'width') + ')');
const quietTitle = ruleBlock(css, '#screen-panic \\.panicopt:not\\(\\.po-hero\\) \\.po-tx strong');
ok(px(quietTitle, 'font-size') === 18, 'quiet title is 18px (got ' + px(quietTitle, 'font-size') + ')');
ok(px(heroBlock, 'min-height') - px(quiet, 'min-height') >= 80, 'hero stands 80px+ above the tool rows (got ' + (px(heroBlock, 'min-height') - px(quiet, 'min-height')) + ')');

console.log('version markers:');
ok(html.includes('version 61'), 'About reads version 61');
ok(/var CACHE = 'iht-v61'/.test(sw), 'sw.js cache is iht-v61');

/* Live boot check: hero dominance holds in both states, hero still launches. */
function build(url, onboarded, seedSeq) {
  let h = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  h = h.replace(/<script src="(drift|trimap|crisis|app|stopheads|guide)\.js"><\/script>/g, '<!-- inlined by test -->');
  const dom = new JSDOM(h, {
    url: url,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.AudioContext = function () {
        return {
          createOscillator() { return { connect() {}, start() {}, stop() {}, frequency: { value: 0 }, type: '' }; },
          createGain() { return { connect() {}, gain: { value: 0 } }; },
          createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; },
          currentTime: 0, destination: {},
        };
      };
      window.matchMedia = window.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {} }));
      window.confirm = () => true;
      window.navigator.geolocation = {
        watchPosition() { return 1; }, clearWatch() {},
        getCurrentPosition(s) { s({ coords: { latitude: 43.65, longitude: -79.38 } }); }
      };
      const ttcRaw = fs.readFileSync(path.join(ROOT, 'ttc.json'), 'utf8');
      window.fetch = function (u) {
        if (String(u).indexOf('ttc.json') !== -1) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(ttcRaw)) });
        }
        return Promise.reject(new Error('offline-test: no network for ' + u));
      };
    }
  });
  const w = dom.window;
  if (onboarded) { w.localStorage.setItem('iht_onboarded', '1'); }
  if (seedSeq) { w.localStorage.setItem('iht_rescue_seq', seedSeq); }
  ['drift.js', 'trimap.js', 'crisis.js', 'app.js', 'stopheads.js', 'guide.js'].forEach(function (f) {
    w.eval(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  });
  return { w: w, d: w.document };
}
function active(d) { const a = d.querySelector('.screen.active'); return a ? a.id : null; }
function panicCards(d) { return Array.prototype.slice.call(d.querySelectorAll('#screen-panic .panicopt')); }

(async function live() {
  const PROD = 'https://i-hate-trains-aaryan0909s-projects.vercel.app/';

  console.log('live: nothing saved — guide hero, quiet tools:');
  let t = build(PROD + '#panic', true, null);
  ok(active(t.d) === 'screen-panic', 'boots on screen-panic');
  let guide = t.d.getElementById('btn-panic-guide');
  let breathe = t.d.getElementById('btn-panic-breathe');
  let ground = t.d.getElementById('btn-panic-ground');
  ok(guide.classList.contains('po-hero'), 'guide carries the hero slot with nothing saved');
  ok(guide.classList.contains('po-guide'), 'guide hero keeps its near-black guide styling');
  ok(!breathe.classList.contains('po-hero') && !ground.classList.contains('po-hero'), 'tool cards do not carry the hero class');
  let cards = panicCards(t.d);
  ok(cards.length === 3, 'panic screen carries 3 option cards (got ' + cards.length + ')');
  ok(cards[0].id === 'btn-panic-guide', 'hero is FIRST in DOM order');
  ok(cards[1].id === 'btn-panic-breathe' && cards[2].id === 'btn-panic-ground', 'tool cards follow the hero in order');
  ok(t.d.getElementById('btn-panic-worse'), 'worse door still present');
  ok(t.d.getElementById('crisis-quiet'), '988 quiet line still present');
  ok(t.d.querySelector('#screen-panic [data-go="screen-home"]'), 'back link still present');
  guide.click();
  ok(active(t.d) === 'screen-guide', 'tapping the dominant hero still opens the guided rescue');

  console.log('live: sequence saved — amber hero, guide quiet:');
  t = build(PROD + '#panic', true, '["five-senses","breathe"]');
  ok(active(t.d) === 'screen-panic', 'boots on screen-panic with a saved sequence');
  let seq = t.d.getElementById('btn-panic-seq');
  guide = t.d.getElementById('btn-panic-guide');
  ok(seq.classList.contains('po-hero'), 'sequence card takes the hero slot');
  ok(seq.classList.contains('po-seq'), 'sequence hero keeps the amber po-seq styling');
  ok(!guide.classList.contains('po-hero'), 'guide falls out of the hero slot');
  ok(guide.classList.contains('panicopt'), 'guide stays a plain secondary card');
  cards = panicCards(t.d);
  ok(cards.length === 4, 'panic screen carries 4 option cards with a sequence (got ' + cards.length + ')');
  ok(cards[0].id === 'btn-panic-seq', 'sequence hero is FIRST in DOM order');
  ok(cards[1].id === 'btn-panic-guide', 'guide is second (quiet row)');
  seq.click();
  ok(active(t.d) === 'screen-senses', 'tapping the amber hero starts the first saved tool (senses)');

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('  FAIL harness error: ' + (e && e.stack || e)); process.exit(1); });
