const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');
const source = readFileSync(new URL('../extension/content.js', `file://${__filename}`), 'utf8');
const css = readFileSync(new URL('../extension/cinema.css', `file://${__filename}`), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

function fullscreenMock(f, initial = null) {
  let current = initial;
  let exits = 0;
  const requests = [];
  const root = f.stage;
  const set = element => {
    current = element;
    f.document.dispatchEvent(new f.window.Event('fullscreenchange'));
  };
  Object.defineProperty(f.document, 'fullscreenElement', { get: () => current, configurable: true });
  root.requestFullscreen = async options => { requests.push(options); set(root); };
  f.document.exitFullscreen = async () => { exits++; set(null); };
  return { root, requests, set, current: () => current, exits: () => exits };
}

function fixture({ enabled = true, hoverDelay = 700, autoUnmute = true, soundAllowed = true, nativeSound = true, legacy = false } = {}) {
  const cardTag = legacy ? 'ytd-video-renderer' : 'yt-lockup-view-model';
  const dom = new JSDOM(`<!doctype html><html><head></head><body>
    <input id="search"><nav id="surroundings">Navigation</nav>
    <${cardTag} id="card"><a href="/watch?v=first"><h3>A sample video & title</h3></a></${cardTag}>
    <${cardTag} id="second"><a href="/watch?v=second"><h3>Second video</h3></a></${cardTag}>
    <div id="video-preview"><ytd-video-preview-loader><div id="loader-container"><ytd-video-preview><a href="/watch?v=first"><div id="inline-preview-player"><div class="html5-video-container"><video></video></div></div></a>${nativeSound ? '<button class="ytmMuteButtonButton" aria-label="Unmute" title="Unmute"></button>' : ''}</ytd-video-preview></div></ytd-video-preview-loader></div>
    </body></html>`, { url: 'https://www.youtube.com/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  const video = document.querySelector('video');
  const stage = document.querySelector('ytd-video-preview');
  const card = document.querySelector('#card');
  const second = document.querySelector('#second');
  let now = 0;
  let paused = false;
  let ended = false;
  let ready = 4;
  let sourceURL = 'blob:native-preview';
  let allowSound = soundAllowed;
  let mediaMuted = true;
  let nativeClicks = 0;
  let storageListener;
  const intervals = new Map();
  const timeouts = new Map();
  let timerId = 0;
  window.setInterval = callback => { intervals.set(++timerId, callback); return timerId; };
  window.clearInterval = id => intervals.delete(id);
  window.setTimeout = callback => { timeouts.set(++timerId, callback); return timerId; };
  window.clearTimeout = id => timeouts.delete(id);
  Object.defineProperty(window.performance, 'now', { value: () => now });
  Object.defineProperties(video, {
    muted: {
      get: () => mediaMuted,
      set: value => {
        mediaMuted = Boolean(value);
        if (!mediaMuted && !allowSound) { paused = true; video.dispatchEvent(new window.Event('pause')); }
        video.dispatchEvent(new window.Event('volumechange'));
      }
    },
    paused: { get: () => paused }, ended: { get: () => ended }, readyState: { get: () => ready },
    videoWidth: { value: 1280 }, currentSrc: { get: () => sourceURL }
  });
  video.muted = true;
  video.volume = 0.5;
  video.pause = () => { paused = true; video.dispatchEvent(new window.Event('pause')); };
  video.play = () => {
    if (!allowSound && !video.muted) {
      paused = true;
      video.dispatchEvent(new window.Event('pause'));
      return Promise.reject(new window.DOMException('A click is required', 'NotAllowedError'));
    }
    paused = false; video.dispatchEvent(new window.Event('play')); return Promise.resolve();
  };
  const nativeButton = stage.querySelector('.ytmMuteButtonButton');
  nativeButton?.addEventListener('click', event => {
    event.preventDefault();
    nativeClicks++;
    const muted = nativeButton.getAttribute('aria-label') === 'Mute';
    nativeButton.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    nativeButton.setAttribute('title', muted ? 'Unmute' : 'Mute');
    video.muted = muted;
  });
  const bounds = { x: 10, y: 10, left: 10, top: 10, right: 330, bottom: 190, width: 320, height: 180 };
  for (const element of [video, card, second, stage]) element.getBoundingClientRect = () => bounds;
  window.chrome = { storage: {
    local: { get: () => Promise.resolve({ enabled, hoverDelay, autoUnmute }) },
    onChanged: { addListener: listener => { storageListener = listener; } }
  } };
  const style = document.createElement('style'); style.textContent = '.ytdVideoPreviewLoaderHidden { display: none; }\n' + css; document.head.append(style);
  function pointer(element, type = 'pointerover', relatedTarget = null, pointerType = 'mouse') {
    const event = new window.MouseEvent(type, { bubbles: true, relatedTarget });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    element.dispatchEvent(event);
  }
  function tick(ms = 800) { now += ms; [...intervals.values()].forEach(callback => callback()); }
  function key(key, code = key) { document.dispatchEvent(new window.KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true })); }
  function button(id) { return document.querySelector('#yhc-controls')?.shadowRoot.querySelector(`#${id}`); }
  window.eval(source);
  return {
    window, document, video, stage, card, second, pointer, tick, key, button,
    active: () => document.documentElement.hasAttribute('data-yhc-active'),
    changes: changes => storageListener(changes, 'local'),
    setReady: value => { ready = value; }, setSource: value => { sourceURL = value; },
    setSoundAllowed: value => { allowSound = value; },
    nativeButton, nativeClicks: () => nativeClicks,
    finish: () => { ended = true; video.dispatchEvent(new window.Event('ended')); },
    intervalCount: () => intervals.size,
    close: () => window.close()
  };
}

test('waits for deliberate hover and covers surroundings without hiding native ancestry', t => {
  const f = fixture(); t.after(f.close);
  const originalParent = f.video.parentElement;
  f.pointer(f.card.querySelector('a')); f.tick(600);
  assert.equal(f.active(), false);
  f.tick(100);
  assert.equal(f.active(), true);
  assert.equal(f.video.parentElement, originalParent);
  assert.equal(f.stage.hasAttribute('data-yhc-stage'), true);
  assert.equal(f.document.querySelector('#inline-preview-player').hasAttribute('data-yhc-stage'), false);
  for (let node = f.video; node; node = node.parentElement) {
    assert.notEqual(f.window.getComputedStyle(node).visibility, 'hidden');
  }
  assert.equal(f.window.getComputedStyle(f.stage).backgroundColor, 'rgb(0, 0, 0)');
  assert.equal(f.window.getComputedStyle(f.stage).position, 'fixed');
  assert.equal(f.window.getComputedStyle(f.stage).width, `${f.window.innerWidth}px`);
  assert.equal(f.window.getComputedStyle(f.stage).height, `${f.window.innerHeight}px`);
  assert.equal(f.window.getComputedStyle(f.video).visibility, 'visible');
  assert.equal(f.button('close').textContent, 'Close · Esc');
  assert.equal(f.document.querySelector('#yhc-controls').shadowRoot.querySelector('h2').textContent, 'A sample video & title');
});

test('Esc restores page, focus, sound, attributes, and timers without immediate reopening', t => {
  const f = fixture(); t.after(f.close);
  f.document.querySelector('#search').focus();
  f.pointer(f.card); f.tick();
  assert.equal(f.video.muted, false);
  f.key('m'); assert.equal(f.video.muted, true);
  f.key('m'); assert.equal(f.video.muted, false);
  f.key('Escape');
  assert.equal(f.active(), false);
  assert.equal(f.video.muted, true);
  assert.equal(f.video.paused, true);
  assert.equal(f.document.activeElement.id, 'search');
  assert.equal(f.document.querySelectorAll('[data-yhc-path], [data-yhc-pinned], [data-yhc-stage], [data-yhc-video], #yhc-controls').length, 0);
  assert.equal(f.window.getComputedStyle(f.document.querySelector('#surroundings')).visibility, 'visible');
  assert.equal(f.intervalCount(), 0);
  f.video.play(); f.pointer(f.card); f.tick();
  assert.equal(f.active(), false);
});

test('moving away cancels pending hover; touch does not open cinema', t => {
  const f = fixture(); t.after(f.close);
  f.pointer(f.card); f.pointer(f.card, 'pointerout', f.document.body); f.tick();
  assert.equal(f.active(), false);
  f.pointer(f.card, 'pointerover', null, 'touch'); f.tick();
  assert.equal(f.active(), false);
});

test('never opens a stale shared preview for a different card', t => {
  const f = fixture(); t.after(f.close);
  f.pointer(f.second); f.tick();
  assert.equal(f.active(), false);
  f.document.querySelector('ytd-video-preview a').href = '/watch?v=second';
  f.tick(100);
  assert.equal(f.active(), true);
});

test('waits for playable video, ignores hidden previews, supports legacy cards', t => {
  const f = fixture({ legacy: true }); t.after(f.close);
  f.setReady(1); f.pointer(f.card); f.tick();
  assert.equal(f.active(), false);
  f.setReady(4); f.stage.parentElement.style.display = 'none'; f.tick(100);
  assert.equal(f.active(), false);
  f.stage.parentElement.style.display = 'block'; f.tick(100);
  assert.equal(f.active(), true);
});

test('settings disable active cinema and can enable it again', async t => {
  const f = fixture({ enabled: false }); t.after(f.close);
  await Promise.resolve(); await Promise.resolve();
  f.pointer(f.card); f.tick();
  assert.equal(f.active(), false);
  f.changes({ enabled: { newValue: true } });
  f.pointer(f.card); f.tick();
  assert.equal(f.active(), true);
  f.changes({ enabled: { newValue: false } });
  assert.equal(f.active(), false);
  assert.equal(f.intervalCount(), 0);
});

test('pauses on video click without following the preview link; UI buttons work', t => {
  const f = fixture(); t.after(f.close);
  f.pointer(f.card); f.tick();
  const click = new f.window.MouseEvent('click', { bubbles: true, cancelable: true });
  f.video.dispatchEvent(click);
  assert.equal(click.defaultPrevented, true);
  assert.equal(f.video.paused, true);
  assert.equal(f.button('play').textContent, 'Play');
  const controlClick = new f.window.MouseEvent('click', { bubbles: true, composed: true, cancelable: true });
  f.button('play').dispatchEvent(controlClick);
  assert.equal(controlClick.defaultPrevented, true);
  assert.equal(f.video.paused, false);
  f.key(' ', 'Space'); assert.equal(f.video.paused, true);
  f.button('sound').click(); assert.equal(f.video.muted, true);
  f.button('close').click(); assert.equal(f.active(), false);
});

test('navigation, ended video, removed player, and lost source clean up the view', t => {
  for (const action of [
    f => f.document.dispatchEvent(new f.window.Event('yt-navigate-start')),
    f => f.finish(),
    f => { f.video.remove(); f.tick(250); },
    f => { f.setSource(''); f.tick(250); }
  ]) {
    const f = fixture(); t.after(f.close);
    f.pointer(f.card); f.tick(); assert.equal(f.active(), true);
    action(f); assert.equal(f.active(), false); assert.equal(f.intervalCount(), 0);
  }
});

test('dismissed native preview restores the feed instead of leaving a black screen', t => {
  const f = fixture(); t.after(f.close);
  f.pointer(f.card); f.tick(); assert.equal(f.active(), true);
  f.document.querySelector('#loader-container').style.display = 'none';
  f.tick(250);
  assert.equal(f.active(), false);
  assert.equal(f.document.querySelector('#yhc-controls'), null);
  assert.equal(f.intervalCount(), 0);
});

test('F and the button toggle fullscreen without interrupting the cinema session', async t => {
  const f = fixture(); t.after(f.close);
  const fs = fullscreenMock(f);
  f.video.currentTime = 34;
  f.pointer(f.card); f.tick(); assert.equal(fs.requests.length, 0);
  f.key('f'); await settle();
  assert.equal(fs.requests.length, 1);
  assert.equal(fs.current(), fs.root);
  assert.equal(fs.requests[0].navigationUI, 'hide');
  assert.equal(f.button('fullscreen').textContent, 'Exit fullscreen · F');
  assert.equal(f.button('fullscreen').getAttribute('aria-pressed'), 'true');
  f.key('f'); await settle();
  assert.equal(fs.exits(), 1);
  assert.equal(f.active(), true);
  assert.equal(f.video.paused, false);
  assert.equal(f.video.muted, false);
  assert.equal(f.video.currentTime, 34);
  assert.equal(f.nativeButton.getAttribute('aria-label'), 'Mute');
  assert.equal(f.button('fullscreen').getAttribute('aria-pressed'), 'false');
  f.button('fullscreen').click(); await settle();
  assert.equal(fs.requests.length, 2);
  f.button('close').click(); await settle();
  assert.equal(fs.exits(), 2);
  assert.equal(f.active(), false);
  assert.equal(f.video.muted, true);
});

test('fullscreen failures keep the window view usable', async t => {
  const f = fixture(); t.after(f.close);
  fullscreenMock(f);
  f.stage.requestFullscreen = () => Promise.reject(new Error('No activation'));
  f.pointer(f.card); f.tick(); f.button('fullscreen').click();
  await settle();
  assert.equal(f.active(), true);
  assert.match(f.document.querySelector('#yhc-controls').shadowRoot.querySelector('[role=status]').textContent, /Fullscreen was blocked/);
  assert.equal(f.video.paused, false);
  assert.equal(f.video.muted, false);
  f.key('Escape'); assert.equal(f.active(), false);
});

test('Esc leaves fullscreen first and a second Esc closes cinema', async t => {
  const f = fixture(); t.after(f.close);
  const fs = fullscreenMock(f);
  f.pointer(f.card); f.tick(); f.key('f'); await settle();
  f.key('Escape'); await settle();
  assert.equal(fs.current(), null);
  assert.equal(f.active(), true);
  assert.equal(f.video.paused, false);
  assert.equal(f.video.muted, false);
  f.key('Escape');
  assert.equal(f.active(), false);
  assert.equal(f.video.paused, true);
  assert.equal(f.video.muted, true);
});

test('browser-handled fullscreen exit preserves playback, sound, and controls', async t => {
  const f = fixture(); t.after(f.close);
  const fs = fullscreenMock(f);
  f.pointer(f.card); f.tick(); f.key('f'); await settle();
  fs.set(null); // Chrome can consume Esc without sending keydown to the page.
  assert.equal(f.active(), true);
  assert.equal(f.video.paused, false);
  assert.equal(f.video.muted, false);
  assert.equal(f.button('fullscreen').getAttribute('aria-pressed'), 'false');
  assert.equal(f.document.querySelector('#yhc-controls').shadowRoot.querySelector('.chrome').classList.contains('idle'), false);
});

test('does not claim or exit an existing fullscreen session', async t => {
  for (const tag of ['html', 'body', 'ytd-video-preview']) {
    const f = fixture(); t.after(f.close);
    const fs = fullscreenMock(f, f.document.querySelector(tag));
    f.pointer(f.card); f.tick(); f.key('f'); await settle();
    assert.equal(fs.requests.length, 0);
    assert.equal(fs.exits(), 0);
    f.button('close').click(); await settle();
    assert.equal(fs.exits(), 0);
    assert.equal(fs.current(), f.document.querySelector(tag));
  }
});

test('closing during a pending fullscreen request prevents stale fullscreen', async t => {
  const f = fixture(); t.after(f.close);
  const fs = fullscreenMock(f);
  let release;
  let requests = 0;
  fs.root.requestFullscreen = () => {
    requests++;
    return new Promise(resolve => { release = () => { fs.set(fs.root); resolve(); }; });
  };
  f.pointer(f.card); f.tick(); f.key('f'); f.key('f');
  assert.equal(requests, 1);
  f.button('close').click();
  release(); await settle();
  assert.equal(fs.current(), null);
  assert.equal(fs.exits(), 1);
  assert.equal(f.active(), false);
  assert.equal(f.video.muted, true);
});

test('unavailable fullscreen and synchronous API errors leave the preview usable', async t => {
  const f = fixture(); t.after(f.close);
  const fs = fullscreenMock(f);
  Object.defineProperty(f.document, 'fullscreenEnabled', { value: false, configurable: true });
  f.pointer(f.card); f.tick(); f.key('f'); await settle();
  assert.equal(fs.requests.length, 0);
  assert.equal(f.active(), true);
  Object.defineProperty(f.document, 'fullscreenEnabled', { value: true });
  fs.root.requestFullscreen = () => { throw new Error('Denied'); };
  f.key('f'); await settle();
  assert.equal(f.active(), true);
  assert.equal(f.video.paused, false);
  assert.equal(f.button('fullscreen').getAttribute('aria-pressed'), 'false');
});

test('a rejected fullscreen exit can be retried without closing cinema', async t => {
  const f = fixture(); t.after(f.close);
  const fs = fullscreenMock(f);
  const exit = f.document.exitFullscreen;
  f.pointer(f.card); f.tick(); f.key('f'); await settle();
  f.document.exitFullscreen = () => Promise.reject(new Error('Exit denied'));
  f.key('f'); await settle();
  assert.equal(f.active(), true);
  assert.equal(fs.current(), fs.root);
  assert.equal(f.video.paused, false);
  f.document.exitFullscreen = exit;
  f.key('f'); await settle();
  assert.equal(fs.current(), null);
  assert.equal(f.active(), true);
});

test('brief page visibility changes during fullscreen entry do not close cinema', async t => {
  const f = fixture(); t.after(f.close);
  const fs = fullscreenMock(f);
  let hidden = false;
  Object.defineProperty(f.document, 'hidden', { get: () => hidden });
  fs.root.requestFullscreen = async () => {
    hidden = true;
    f.document.dispatchEvent(new f.window.Event('visibilitychange'));
    fs.set(fs.root);
    hidden = false;
    f.document.dispatchEvent(new f.window.Event('visibilitychange'));
  };
  f.pointer(f.card); f.tick(); f.key('f'); await settle(); f.tick(2200);
  assert.equal(f.active(), true);
  assert.equal(fs.current(), fs.root);
  assert.equal(f.video.paused, false);
  assert.equal(f.video.muted, false);
});

test('fullscreen keeps a natively dismissed loader rendered and recovers playback and wanted sound', async t => {
  const f = fixture(); t.after(f.close);
  const fs = fullscreenMock(f);
  const loader = f.document.querySelector('#loader-container');
  fs.root.requestFullscreen = async () => {
    loader.classList.add('ytdVideoPreviewLoaderHidden');
    f.nativeButton.setAttribute('aria-label', 'Unmute');
    f.nativeButton.setAttribute('title', 'Unmute');
    f.video.muted = true;
    f.video.pause();
    fs.set(fs.root);
  };
  f.video.currentTime = 34;
  f.pointer(f.card); f.tick(); f.key('f'); await settle(); f.tick(250); await settle();
  assert.equal(f.window.getComputedStyle(loader).display, 'block');
  assert.equal(f.document.body.hasAttribute('data-yhc-pinned'), false);
  assert.equal(f.video.paused, false);
  assert.equal(f.video.muted, false);
  assert.equal(f.nativeButton.getAttribute('aria-label'), 'Mute');
  f.tick(3000);
  assert.equal(f.active(), true);
  assert.equal(fs.current(), fs.root);
  assert.equal(f.video.currentTime, 34);
  f.key('f'); await settle(); f.tick(3000);
  assert.equal(f.active(), true);
  assert.equal(f.video.paused, false);
  f.button('close').click();
  assert.equal(f.active(), false);
  assert.equal(f.document.querySelectorAll('[data-yhc-pinned]').length, 0);
  assert.equal(f.window.getComputedStyle(loader).display, 'none');
  assert.equal(f.video.paused, true);
  assert.equal(f.video.muted, true);
});

test('native fullscreen dismissal does not override a deliberate pause', async t => {
  const f = fixture(); t.after(f.close);
  fullscreenMock(f);
  f.pointer(f.card); f.tick(); f.key('f'); await settle();
  f.document.querySelector('#loader-container').classList.add('ytdVideoPreviewLoaderHidden');
  f.video.pause(); f.tick(250); await settle();
  assert.equal(f.video.paused, false);
  f.key(' ', 'Space');
  f.nativeButton.setAttribute('aria-label', 'Unmute');
  f.nativeButton.setAttribute('title', 'Unmute');
  f.video.muted = true;
  f.tick(3000); await settle();
  assert.equal(f.active(), true);
  assert.equal(f.video.paused, true);
  assert.equal(f.video.muted, false);
  f.key(' ', 'Space');
  assert.equal(f.video.paused, false);
});

test('native fullscreen dismissal preserves the user choice to stay muted', async t => {
  const f = fixture(); t.after(f.close);
  fullscreenMock(f);
  f.pointer(f.card); f.tick(); f.key('m'); f.key('f'); await settle();
  f.document.querySelector('#loader-container').classList.add('ytdVideoPreviewLoaderHidden');
  f.video.pause(); f.tick(250); await settle(); f.tick(3000);
  assert.equal(f.active(), true);
  assert.equal(f.video.paused, false);
  assert.equal(f.video.muted, true);
  assert.equal(f.nativeButton.getAttribute('aria-label'), 'Unmute');
});

test('failed native preview recovery is bounded and leaves manual Play available', async t => {
  const f = fixture(); t.after(f.close);
  fullscreenMock(f);
  f.pointer(f.card); f.tick(); f.key('f'); await settle();
  let attempts = 0;
  f.video.play = () => { attempts++; return Promise.reject(new Error('Native player stopped')); };
  f.document.querySelector('#loader-container').classList.add('ytdVideoPreviewLoaderHidden');
  f.video.pause(); f.tick(250); await settle();
  const firstAttempts = attempts;
  assert.ok(firstAttempts > 0);
  f.tick(3000); await settle();
  assert.equal(attempts, firstAttempts);
  assert.equal(f.active(), true);
  assert.equal(f.button('play').textContent, 'Play');
});

test('a pinned fullscreen preview still closes after losing its source', async t => {
  const f = fixture(); t.after(f.close);
  fullscreenMock(f);
  f.pointer(f.card); f.tick(); f.key('f'); await settle();
  f.setSource(''); f.tick(2200);
  assert.equal(f.active(), false);
  assert.equal(f.document.querySelectorAll('[data-yhc-pinned]').length, 0);
  assert.equal(JSON.parse(f.document.documentElement.getAttribute('data-yhc-last-exit')).reason, 'source-unavailable');
});

test('media emptied during fullscreen can recover without closing the same preview', async t => {
  const f = fixture(); t.after(f.close);
  fullscreenMock(f);
  f.pointer(f.card); f.tick(); f.key('f'); await settle();
  f.setSource(''); f.setReady(0);
  f.video.dispatchEvent(new f.window.Event('emptied')); f.tick(250);
  assert.equal(f.active(), true);
  f.setSource('blob:recovered-preview'); f.setReady(4); f.tick(2200);
  assert.equal(f.active(), true);
  assert.equal(f.video.paused, false);
  assert.equal(f.video.muted, false);
});

test('fullscreen transition grace expires for a genuinely hidden tab', async t => {
  const f = fixture(); t.after(f.close);
  fullscreenMock(f);
  let hidden = false;
  Object.defineProperty(f.document, 'hidden', { get: () => hidden });
  f.pointer(f.card); f.tick(); f.key('f'); await settle();
  hidden = true; f.document.dispatchEvent(new f.window.Event('visibilitychange')); f.tick(250);
  assert.equal(f.active(), true);
  f.tick(2100);
  assert.equal(f.active(), false);
  assert.equal(f.video.muted, true);
  assert.equal(f.video.paused, true);
  assert.equal(JSON.parse(f.document.documentElement.getAttribute('data-yhc-last-exit')).reason, 'document-hidden');
});

test('resize transitions protect briefly hidden previews without requesting fullscreen', t => {
  const f = fixture(); t.after(f.close);
  f.pointer(f.card); f.tick();
  f.window.dispatchEvent(new f.window.Event('resize'));
  const loader = f.document.querySelector('#loader-container');
  loader.style.display = 'none'; f.tick(250);
  assert.equal(f.active(), true);
  loader.style.display = 'block'; f.tick(2200);
  assert.equal(f.active(), true);
  assert.equal(f.video.paused, false);
  assert.equal(f.video.muted, false);
});

test('explicit close, navigation, disable, and video end still close during the transition grace', async t => {
  for (const action of [
    f => f.button('close').click(),
    f => f.document.dispatchEvent(new f.window.Event('yt-navigate-start')),
    f => f.window.dispatchEvent(new f.window.Event('pagehide')),
    f => f.changes({ enabled: { newValue: false } }),
    f => f.finish(),
    f => { f.video.remove(); f.tick(250); }
  ]) {
    const f = fixture(); t.after(f.close);
    fullscreenMock(f);
    f.pointer(f.card); f.tick(); f.key('f'); await settle();
    action(f);
    assert.equal(f.active(), false);
    assert.equal(f.video.muted, true);
    assert.equal(f.video.paused, true);
  }
});

test('a normal tab switch outside a fullscreen transition closes immediately', t => {
  const f = fixture(); t.after(f.close);
  f.pointer(f.card); f.tick();
  Object.defineProperty(f.document, 'hidden', { value: true });
  f.document.dispatchEvent(new f.window.Event('visibilitychange'));
  assert.equal(f.active(), false);
  assert.equal(f.video.paused, true);
});

test('a never-settled fullscreen request does not give unlimited dismissal grace', async t => {
  const f = fixture(); t.after(f.close);
  const fs = fullscreenMock(f);
  let release;
  fs.root.requestFullscreen = () => new Promise(resolve => { release = () => { fs.set(fs.root); resolve(); }; });
  f.pointer(f.card); f.tick(); f.key('f');
  Object.defineProperty(f.document, 'hidden', { value: true });
  f.document.dispatchEvent(new f.window.Event('visibilitychange')); f.tick(250);
  assert.equal(f.active(), true);
  f.tick(2100);
  assert.equal(f.active(), false);
  release(); await settle();
  assert.equal(fs.current(), null);
});

test('restores original volume without resetting native playback position', t => {
  const f = fixture(); t.after(f.close);
  f.video.currentTime = 34;
  f.video.volume = 0;
  f.pointer(f.card); f.tick();
  assert.equal(f.video.muted, false);
  assert.equal(f.video.volume, 0.5);
  f.key('Escape'); assert.equal(f.video.volume, 0); assert.equal(f.video.currentTime, 34);
});

test('duplicate content injection does not install a second controller', t => {
  const f = fixture(); t.after(f.close);
  f.window.eval(source);
  f.pointer(f.card); f.tick();
  assert.equal(f.document.querySelectorAll('#yhc-controls').length, 1);
  assert.equal(f.intervalCount(), 1);
});

test('opens with sound automatically and the setting can leave previews muted', async t => {
  const f = fixture(); t.after(f.close);
  await Promise.resolve(); await Promise.resolve();
  f.pointer(f.card); f.tick();
  assert.equal(f.video.muted, false);
  assert.equal(f.video.paused, false);
  assert.equal(f.button('sound').textContent, 'Mute');
  f.key('Escape');
  f.changes({ autoUnmute: { newValue: false } });
  f.pointer(f.document.body);
  await f.video.play();
  f.pointer(f.card); f.tick();
  assert.equal(f.active(), true);
  assert.equal(f.video.muted, true);
  assert.equal(f.button('sound').textContent, 'Unmute');
});

test('blocked automatic sound keeps the preview playing and one click enables sound', async t => {
  const f = fixture({ soundAllowed: false }); t.after(f.close);
  f.pointer(f.card); f.tick();
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  assert.equal(f.active(), true);
  assert.equal(f.video.muted, true);
  assert.equal(f.video.paused, false);
  assert.match(f.document.querySelector('#yhc-controls').shadowRoot.querySelector('[role=status]').textContent, /Chrome needs a click/);
  f.setSoundAllowed(true);
  f.video.dispatchEvent(new f.window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await Promise.resolve();
  assert.equal(f.video.muted, false);
  assert.equal(f.video.paused, false);
  assert.equal(f.document.querySelector('#yhc-controls').shadowRoot.querySelector('[role=status]').textContent, '');
});

test('a sound promise rejected after closing cannot restart playback or change restored volume', async t => {
  const f = fixture({ soundAllowed: false }); t.after(f.close);
  let rejectSound;
  f.video.play = () => new Promise((resolve, reject) => { rejectSound = reject; });
  f.pointer(f.card); f.tick();
  assert.equal(typeof rejectSound, 'function');
  f.key('Escape');
  rejectSound(new f.window.DOMException('Blocked', 'NotAllowedError'));
  await Promise.resolve(); await Promise.resolve();
  assert.equal(f.active(), false);
  assert.equal(f.video.muted, true);
  assert.equal(f.video.volume, 0.5);
  assert.equal(f.video.paused, true);
});

test('automatic and manual sound use the native control without replaying an already playing preview', t => {
  const f = fixture(); t.after(f.close);
  let playCalls = 0;
  f.video.play = () => { playCalls++; return Promise.resolve(); };
  f.pointer(f.card); f.tick();
  assert.equal(f.nativeButton.getAttribute('aria-label'), 'Mute');
  assert.equal(f.nativeClicks(), 1);
  assert.equal(f.video.muted, false);
  assert.equal(playCalls, 0);
  f.key('m');
  assert.equal(f.nativeButton.getAttribute('aria-label'), 'Unmute');
  assert.equal(f.video.muted, true);
  assert.equal(f.video.paused, false);
  f.key('m');
  assert.equal(f.nativeButton.getAttribute('aria-label'), 'Mute');
  assert.equal(f.video.muted, false);
  assert.equal(playCalls, 0);
  f.key('Escape');
  assert.equal(f.nativeButton.getAttribute('aria-label'), 'Unmute');
  assert.equal(f.video.muted, true);
});

test('native Unmute state wins when the media flag incorrectly claims sound is on', async t => {
  const f = fixture({ autoUnmute: false }); t.after(f.close);
  await Promise.resolve(); await Promise.resolve();
  f.pointer(f.card); f.tick();
  f.video.muted = false;
  f.tick(250);
  assert.equal(f.button('sound').textContent, 'Unmute');
  f.button('sound').click();
  assert.equal(f.nativeClicks(), 1);
  assert.equal(f.nativeButton.getAttribute('aria-label'), 'Mute');
  assert.equal(f.button('sound').textContent, 'Mute');
  assert.equal(f.video.paused, false);
});

test('sound still works when the native control is unavailable', t => {
  const f = fixture({ nativeSound: false }); t.after(f.close);
  f.pointer(f.card); f.tick();
  assert.equal(f.video.muted, false);
  f.key('m'); assert.equal(f.video.muted, true);
  f.key('m'); assert.equal(f.video.muted, false);
  f.key('Escape'); assert.equal(f.video.muted, true);
});
