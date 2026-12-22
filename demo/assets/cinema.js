(() => {
  'use strict';
  if (document.documentElement.hasAttribute('data-yhc-ready')) return;
  document.documentElement.setAttribute('data-yhc-ready', '');

  const CARDS = 'yt-lockup-view-model, ytd-rich-grid-media, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer';
  const PREVIEWS = 'ytd-video-preview, #video-preview, #inline-preview-player, ytd-moving-thumbnail-renderer';
  const defaults = { enabled: true, hoverDelay: 700, autoUnmute: true };
  const FULLSCREEN_SETTLE_MS = 2000;
  let settings = { ...defaults };
  let candidate = null;
  let active = null;
  let poll = null;
  let ignoredCard = null;
  let lastPointer = { x: -1, y: -1 };

  function previewRoot(element) {
    // Prefer the hover region containing the player AND its video link over the
    // nested player. The nested player alone cannot identify the current video.
    return element.closest('ytd-video-preview') || element.closest('#video-preview') || element.closest('ytd-moving-thumbnail-renderer') || element.closest('#inline-preview-player');
  }

  function watchLink(card) {
    for (const link of card.querySelectorAll('a[href]')) {
      const url = new URL(link.href, location.href);
      if (url.origin === location.origin && url.pathname === '/watch' && url.searchParams.get('v')) return url;
    }
    return null;
  }

  function clearCandidate() {
    candidate = null;
    clearInterval(poll);
    poll = null;
  }

  function visible(element) {
    if (!element.isConnected || element.getBoundingClientRect().width < 2 || element.getBoundingClientRect().height < 2) return false;
    for (let node = element; node; node = node.parentElement) {
      const css = getComputedStyle(node);
      if ((node.hidden && !node.hasAttribute('data-yhc-pinned')) || css.display === 'none' || css.visibility === 'hidden' || parseFloat(css.opacity) === 0) return false;
    }
    return true;
  }

  function previewFor(target) {
    const candidates = new Set([
      ...target.card.querySelectorAll('video'),
      ...document.querySelectorAll(`${PREVIEWS.split(', ').map(s => `${s} video`).join(', ')}`)
    ]);
    for (const video of candidates) {
      if (video.paused || video.ended || video.readyState < 2 || !video.videoWidth || !visible(video)) continue;
      // A stale shared preview must never be mistaken for the newly hovered card.
      const root = previewRoot(video);
      const rootLink = root && watchLink(root);
      if (rootLink && rootLink.searchParams.get('v') !== target.url.searchParams.get('v')) continue;
      const vr = video.getBoundingClientRect();
      const cr = target.card.getBoundingClientRect();
      const overlaps = vr.left < cr.right && vr.right > cr.left && vr.top < cr.bottom && vr.bottom > cr.top;
      if (!target.card.contains(video) && !rootLink && !overlaps) continue;
      // The inner #inline-preview-player is NOT the hover region. Expand the
      // outer preview so YouTube continues to see the pointer inside it.
      const stage = root || video.closest('.html5-video-player') || video.parentElement;
      return { video, stage };
    }
    return null;
  }

  function inspect() {
    if (!candidate || active || !settings.enabled || document.hidden) return;
    if (!candidate.card.isConnected || performance.now() - candidate.since > 12000) {
      clearCandidate();
      return;
    }
    if (performance.now() - candidate.since < settings.hoverDelay) return;
    const preview = previewFor(candidate);
    if (preview) enter(preview);
  }

  function begin(card) {
    if (!settings.enabled || active || card === ignoredCard || candidate?.card === card) return;
    const url = watchLink(card);
    if (!url) return;
    clearCandidate();
    candidate = { card, url, since: performance.now() };
    poll = setInterval(inspect, 100);
    inspect();
  }

  function belongsToCandidate(element) {
    if (!(element instanceof Element) || !candidate) return false;
    if (candidate.card.contains(element)) return true;
    const root = previewRoot(element);
    return root && watchLink(root)?.searchParams.get('v') === candidate.url.searchParams.get('v');
  }

  function titleFor(card) {
    const title = card.querySelector('h3, #video-title, .yt-lockup-metadata-view-model__title');
    return title?.textContent.trim() || 'YouTube hover preview';
  }

  function enter({ video, stage }) {
    const original = candidate;
    clearCandidate();
    const path = [];
    for (let node = video.parentElement; node; node = node.parentElement) {
      path.push(node);
      node.setAttribute('data-yhc-path', '');
    }
    const host = document.createElement('div');
    host.id = 'yhc-controls';
    host.tabIndex = -1;
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { all: initial; visibility: visible; color-scheme: dark; }
        * { box-sizing: border-box; }
        .chrome { position: absolute; inset: 0; color: #fff; font: 14px/1.4 system-ui, sans-serif; transition: opacity .25s; pointer-events: none; }
        .chrome::before { content: ''; position: absolute; inset: 0; background: linear-gradient(#0009, transparent 24%, transparent 72%, #000c); }
        .chrome.idle { opacity: 0; }
        .chrome:focus-within, .chrome:hover { opacity: 1; }
        header { position: absolute; top: 24px; left: 28px; right: 28px; display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; }
        .eyebrow { font-size: 10px; font-weight: 650; letter-spacing: .18em; color: #c4c4ca; text-transform: uppercase; margin-bottom: 6px; }
        h2 { font: 500 17px/1.4 system-ui, sans-serif; margin: 0; max-width: min(680px, 65vw); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        footer { position: absolute; left: 28px; right: 28px; bottom: 24px; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
        .spacer { flex: 1; }
        .hint { color: #c4c4ca; font-size: 12px; }
        button, a { pointer-events: auto; display: inline-flex; align-items: center; justify-content: center; min-height: 42px; padding: 0 15px; border: 1px solid #ffffff32; border-radius: 24px; color: white; background: #202024bd; backdrop-filter: blur(16px); font: 500 13px system-ui, sans-serif; cursor: pointer; text-decoration: none; white-space: nowrap; }
        button:hover, a:hover { background: #44444bbb; border-color: #ffffff80; }
        button:focus-visible, a:focus-visible { outline: 2px solid #ff7c72; outline-offset: 4px; }
        [role=status] { position: absolute; left: 28px; bottom: 82px; max-width: 80vw; color: #ffd5ce; }
        @media (max-width: 600px) { header { top: 16px; left: 16px; right: 16px; } footer { bottom: 16px; left: 16px; right: 16px; gap: 8px; } .hint { display: none; } button,a { padding: 0 12px; } }
        @media (prefers-reduced-motion: reduce) { .chrome { transition: none; } }
      </style>
      <div class="chrome" role="region" aria-label="Hoverlight controls">
        <header><div><div class="eyebrow">Hoverlight · Native preview</div><h2></h2></div><button id="close" aria-label="Close cinema">Close · Esc</button></header>
        <div role="status" aria-live="polite"></div>
        <footer><button id="play"></button><button id="sound"></button><span class="hint" id="keys">Space pause · M sound · F fullscreen</span><span class="spacer"></span><a id="watch">Watch on YouTube ↗</a><button id="fullscreen" type="button" title="Enter fullscreen (F)" aria-keyshortcuts="f" aria-pressed="false">Fullscreen · F</button></footer>
      </div>`;
    shadow.querySelector('h2').textContent = titleFor(original.card);
    shadow.querySelector('#watch').href = original.url.href;
    active = {
      video, stage, host, shadow, path, card: original.card,
      previousFocus: document.activeElement, wasMuted: soundState({ video, stage }).muted, wasVolume: video.volume,
      idleTimer: null, fullscreenPending: false, ownsFullscreen: false,
      fullscreenTarget: stage,
      fullscreenTransitionUntil: 0, mediaWasEmptied: false,
      pinnedNodes: [], previewRecoveryAttempted: false, userPaused: false,
      wantedMuted: soundState({ video, stage }).muted,
      soundRequest: 0, audioBlocked: false, nativeSoundClick: false
    };
    stage.setAttribute('data-yhc-stage', '');
    video.setAttribute('data-yhc-video', '');
    // Controls stay inside the player's ancestry so hovering them keeps it hovered.
    video.parentElement.append(host);
    document.documentElement.setAttribute('data-yhc-active', '');
    document.documentElement.removeAttribute('data-yhc-last-exit');
    host.focus({ preventScroll: true });
    // Native previews wrap the entire player in an anchor. Cancel its default
    // navigation for our controls, including buttons nested inside that anchor.
    host.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
    });
    shadow.querySelector('#close').addEventListener('click', () => leave());
    shadow.querySelector('#play').addEventListener('click', togglePlay);
    shadow.querySelector('#sound').addEventListener('click', toggleSound);
    shadow.querySelector('#fullscreen').addEventListener('click', toggleFullscreen);
    shadow.querySelector('#watch').addEventListener('click', event => {
      event.preventDefault();
      leave();
      location.assign(original.url.href);
    });
    for (const type of ['play', 'pause', 'volumechange']) video.addEventListener(type, updateControls);
    video.addEventListener('ended', onEnded);
    video.addEventListener('emptied', onEmptied);
    active.monitor = setInterval(() => {
      const session = active;
      if (!session) return;
      if (!video.isConnected || !stage.isConnected) { leave('player-removed'); return; }
      // A native fullscreen/Space animation can briefly hide the document or
      // preview and reload media. Let it settle before treating that as dismissal.
      const settling = fullscreenIsSettling(session);
      if (document.hidden) {
        if (!settling) leave('document-hidden');
        return;
      }
      if ((!video.currentSrc && !video.srcObject) || (session.mediaWasEmptied && video.readyState < 2)) {
        if (!settling) leave('source-unavailable');
        return;
      }
      if (!visible(video)) {
        if (!settling) leave('player-hidden');
        return;
      }
      if (video.readyState >= 2) session.mediaWasEmptied = false;
      if (nativePreviewDismissed(session)) {
        if (!session.previewRecoveryAttempted && (video.paused || soundState(session).muted !== session.wantedMuted)) {
          session.previewRecoveryAttempted = true;
          recoverPreview(session);
        }
        if (session.userPaused && !video.paused) video.pause();
      }
      updateControls();
    }, 250);
    updateControls();
    showControls();
    if (settings.autoUnmute) requestSound(active);
  }

  function updateControls() {
    if (!active) return;
    active.shadow.querySelector('#play').textContent = active.video.paused ? 'Play' : 'Pause';
    active.shadow.querySelector('#sound').textContent = soundState(active).muted ? 'Unmute' : 'Mute';
    const fullscreen = isOurFullscreen(active);
    const button = active.shadow.querySelector('#fullscreen');
    button.textContent = fullscreen ? 'Exit fullscreen · F' : 'Fullscreen · F';
    button.setAttribute('aria-pressed', String(fullscreen));
    button.title = fullscreen ? 'Return to window view (F or Esc)' : 'Enter fullscreen (F)';
    active.shadow.querySelector('#close').textContent = fullscreen ? 'Close cinema' : 'Close · Esc';
    active.shadow.querySelector('#keys').textContent = fullscreen
      ? 'Space pause · M sound · F / Esc window view'
      : 'Space pause · M sound · F fullscreen';
  }

  function status(message) { if (active) active.shadow.querySelector('[role=status]').textContent = message; }

  function togglePlay() {
    if (!active) return;
    active.previewRecoveryAttempted = false;
    if (active.audioBlocked) { requestSound(active); return; }
    // A pending automatic sound attempt must not undo a deliberate pause.
    active.soundRequest++;
    active.userPaused = !active.video.paused;
    status('');
    if (active.video.paused) active.video.play().catch(() => status('YouTube paused this preview. Use Watch on YouTube to continue.'));
    else active.video.pause();
    showControls();
  }

  function toggleSound() {
    if (!active) return;
    active.previewRecoveryAttempted = false;
    if (soundState(active).muted) requestSound(active);
    else {
      active.soundRequest++;
      active.audioBlocked = false;
      setSoundMuted(active, true);
      status('');
      updateControls();
    }
    showControls();
  }

  function soundState(session) {
    // YouTube can keep its audio pipeline muted even when video.muted is false.
    // Its native control is the authoritative state when available.
    const button = session.stage.querySelector('button.ytmMuteButtonButton') || session.stage.querySelector('button.ytp-mute-button');
    const label = `${button?.getAttribute('aria-label') || ''} ${button?.getAttribute('title') || ''}`;
    if (/\bunmute\b/i.test(label)) return { button, muted: true };
    if (/\bmute\b/i.test(label)) return { button, muted: false };
    // Unknown/localized native controls fall back to the media element.
    return { button: null, muted: session.video.muted || session.video.volume === 0 };
  }

  function setSoundMuted(session, muted) {
    session.wantedMuted = muted;
    const native = soundState(session);
    if (native.button && native.muted !== muted) {
      session.nativeSoundClick = true;
      try { native.button.click(); }
      finally { session.nativeSoundClick = false; }
    }
    session.video.muted = muted;
    if (!muted && session.video.volume === 0) session.video.volume = 0.5;
  }

  async function requestSound(session) {
    const request = ++session.soundRequest;
    session.userPaused = false;
    session.audioBlocked = false;
    setSoundMuted(session, false);
    status('');
    updateControls();
    try {
      // Let YouTube manage a playing preview. Calling play() unnecessarily can
      // race its audio initialization and broke the previous manual toggle.
      // Chrome may pause on unmute; only then is a resume request needed.
      if (session.video.paused) await session.video.play();
    } catch (error) {
      if (active !== session || session.soundRequest !== request) return;
      if (error.name === 'AbortError') { updateControls(); return; }
      session.audioBlocked = true;
      setSoundMuted(session, true);
      session.video.volume = session.wasVolume;
      updateControls();
      status(error.name === 'NotAllowedError'
        ? 'Chrome needs a click for sound. Click the video or Unmute.'
        : 'Sound could not start. Click the video or Unmute to try again.');
      showControls();
      try { if (session.video.paused) await session.video.play(); }
      catch {
        if (active === session && session.soundRequest === request) status('Preview paused. Click the video to continue.');
      }
    }
  }

  function isOurFullscreen(session) {
    return session.ownsFullscreen && document.fullscreenElement === session.fullscreenTarget;
  }

  function fullscreenIsSettling(session) {
    return performance.now() < session.fullscreenTransitionUntil;
  }

  function settleFullscreen(session) {
    session.fullscreenTransitionUntil = performance.now() + FULLSCREEN_SETTLE_MS;
    session.previewRecoveryAttempted = false;
  }

  function pinPreview(session) {
    if (session.pinnedNodes.length) return;
    // YouTube hides the shared loader when fullscreen changes the hover region.
    // Keep only this player's path through that loader rendered, in place, until
    // cinema closes. A timer cannot fix a loader that stays display:none.
    const mount = session.stage.closest('#video-preview') || session.stage;
    for (const node of session.path) {
      node.setAttribute('data-yhc-pinned', '');
      session.pinnedNodes.push(node);
      if (node === mount) break;
    }
  }

  function nativePreviewDismissed(session) {
    return session.pinnedNodes.some(node => node.hidden || node.classList.contains('ytdVideoPreviewLoaderHidden') || node.style.display === 'none' || node.style.opacity === '0');
  }

  async function recoverPreview(session) {
    if (session.userPaused) {
      setSoundMuted(session, session.wantedMuted);
      session.video.pause();
      return;
    }
    if (session.wantedMuted === false) {
      await requestSound(session);
      return;
    }
    const request = ++session.soundRequest;
    setSoundMuted(session, true);
    try { await session.video.play(); }
    catch {
      if (active === session && session.soundRequest === request) {
        status('Preview paused. Click Play to continue.');
        showControls();
      }
    }
  }

  async function toggleFullscreen() {
    const session = active;
    if (!session || session.fullscreenPending) return;
    status('');
    session.host.removeAttribute('data-yhc-fullscreen-error');
    showControls();
    if (document.fullscreenElement) {
      if (!isOurFullscreen(session)) { status('Exit the current fullscreen view first.'); return; }
      session.fullscreenPending = true;
      settleFullscreen(session);
      try { await document.exitFullscreen(); }
      catch (error) {
        session.fullscreenTransitionUntil = 0;
        session.host.setAttribute('data-yhc-fullscreen-error', `${error.name}: ${error.message}`);
        if (active === session) status('Press Esc to leave fullscreen.');
      }
      finally {
        session.fullscreenPending = false;
        if (active === session) updateControls();
      }
      return;
    }
    const target = session.fullscreenTarget;
    if (document.fullscreenEnabled === false || typeof target.requestFullscreen !== 'function') {
      status('Fullscreen is unavailable here. Window cinema is still active.');
      return;
    }
    session.fullscreenPending = true;
    settleFullscreen(session);
    pinPreview(session);
    try {
      // Keep YouTube's existing preview as the fullscreen target. Playback and
      // its native controls stay in their established DOM hierarchy.
      await target.requestFullscreen({ navigationUI: 'hide' });
      if (active !== session) {
        if (document.fullscreenElement === target) await document.exitFullscreen().catch(() => {});
      } else if (document.fullscreenElement === target) {
        session.ownsFullscreen = true;
        updateControls();
        showControls();
      }
    } catch (error) {
      session.fullscreenTransitionUntil = 0;
      session.host.setAttribute('data-yhc-fullscreen-error', `${error.name}: ${error.message}`);
      if (active === session) status('Fullscreen was blocked. Click Fullscreen or press F to try again.');
    } finally {
      session.fullscreenPending = false;
      if (active === session) updateControls();
    }
  }

  function escapeCinema() {
    if (active && isOurFullscreen(active)) toggleFullscreen();
    else leave('escape');
  }

  function showControls() {
    if (!active) return;
    clearTimeout(active.idleTimer);
    active.shadow.querySelector('.chrome').classList.remove('idle');
    active.idleTimer = setTimeout(() => active?.shadow.querySelector('.chrome').classList.add('idle'), 2400);
  }

  function onEnded() { leave('video-ended'); }

  function onEmptied() {
    if (!active) return;
    active.mediaWasEmptied = true;
    if (!fullscreenIsSettling(active)) leave('media-emptied');
  }

  function leave(reason = 'user-close') {
    if (!active) return;
    const session = active;
    active = null;
    // Local, DOM-only diagnostics survive cleanup so an unexpected dismissal
    // can be identified without collecting history or sending anything off-page.
    document.documentElement.setAttribute('data-yhc-last-exit', JSON.stringify({
      reason,
      fullscreen: isOurFullscreen(session),
      pending: session.fullscreenPending,
      settling: fullscreenIsSettling(session),
      hidden: document.hidden,
      readyState: session.video.readyState,
      connected: session.video.isConnected && session.stage.isConnected,
      pinned: session.pinnedNodes.length > 0,
      recoveryAttempted: session.previewRecoveryAttempted
    }));
    ignoredCard = session.card;
    clearInterval(session.monitor);
    clearTimeout(session.idleTimer);
    if (isOurFullscreen(session)) document.exitFullscreen().catch(() => {});
    for (const type of ['play', 'pause', 'volumechange']) session.video.removeEventListener(type, updateControls);
    session.video.removeEventListener('ended', onEnded);
    session.video.removeEventListener('emptied', onEmptied);
    // Don't leave audio playing in the feed after closing the experiment.
    setSoundMuted(session, session.wasMuted);
    session.video.volume = session.wasVolume;
    session.video.pause();
    session.pinnedNodes.forEach(node => node.removeAttribute('data-yhc-pinned'));
    session.host.remove();
    session.video.removeAttribute('data-yhc-video');
    session.stage.removeAttribute('data-yhc-stage');
    session.path.forEach(node => node.removeAttribute('data-yhc-path'));
    document.documentElement.removeAttribute('data-yhc-active');
    if (session.previousFocus?.isConnected && session.previousFocus !== document.body) session.previousFocus.focus({ preventScroll: true });
  }

  document.addEventListener('pointerover', event => {
    if (active || event.pointerType === 'touch' || !(event.target instanceof Element)) return;
    const card = event.target.closest(CARDS);
    if (ignoredCard && card !== ignoredCard) ignoredCard = null;
    if (card) begin(card);
    else if (!belongsToCandidate(event.target)) clearCandidate();
  }, true);

  document.addEventListener('pointerout', event => {
    if (!active && candidate && !belongsToCandidate(event.relatedTarget)) clearCandidate();
  }, true);

  document.addEventListener('pointermove', event => {
    if (event.clientX === lastPointer.x && event.clientY === lastPointer.y) return;
    lastPointer = { x: event.clientX, y: event.clientY };
    if (active) showControls();
  }, { passive: true });

  document.addEventListener('click', event => {
    if (!active || active.nativeSoundClick || event.composedPath().includes(active.host)) return;
    // A native preview is often wrapped in a link. Keep a click from navigating.
    event.preventDefault();
    event.stopImmediatePropagation();
    togglePlay();
  }, true);

  document.addEventListener('keydown', event => {
    if (!active || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const origin = event.composedPath()[0];
    if (event.key !== 'Escape' && origin instanceof Element && origin.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (event.code === 'Space' && origin instanceof Element && origin.closest('button, a')) return;
    const action = event.key === 'Escape' ? escapeCinema : event.code === 'Space' ? togglePlay : event.key.toLowerCase() === 'm' ? toggleSound : event.key.toLowerCase() === 'f' ? toggleFullscreen : null;
    if (action) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) action();
    }
  }, true);

  document.addEventListener('fullscreenchange', () => {
    if (!active) return;
    if (document.fullscreenElement === active.fullscreenTarget && (active.fullscreenPending || active.ownsFullscreen)) {
      active.ownsFullscreen = true;
      settleFullscreen(active);
    }
    else if (active.ownsFullscreen) {
      // Browser-handled Esc may not dispatch keydown to the page. Keep the
      // same cinema session, playback position, and sound after it exits.
      active.ownsFullscreen = false;
      settleFullscreen(active);
      showControls();
    }
    updateControls();
  });

  function reset(reason) { clearCandidate(); leave(reason); }
  document.addEventListener('yt-navigate-start', () => reset('navigation'));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    clearCandidate();
    if (active && !fullscreenIsSettling(active)) leave('document-hidden');
  });
  window.addEventListener('resize', () => { if (active) settleFullscreen(active); }, { passive: true });
  window.addEventListener('pagehide', () => reset('pagehide'));
  window.addEventListener('popstate', () => reset('history-navigation'));

  function applySettings(values) {
    settings.enabled = typeof values.enabled === 'boolean' ? values.enabled : defaults.enabled;
    settings.autoUnmute = typeof values.autoUnmute === 'boolean' ? values.autoUnmute : defaults.autoUnmute;
    settings.hoverDelay = Number.isFinite(values.hoverDelay) ? Math.max(300, Math.min(2500, values.hoverDelay)) : defaults.hoverDelay;
    if (!settings.enabled) reset('disabled');
  }
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(defaults).then(applySettings).catch(() => {});
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const values = { ...settings };
      for (const key of Object.keys(defaults)) if (changes[key]) values[key] = changes[key].newValue ?? defaults[key];
      applySettings(values);
    });
  }
})();
