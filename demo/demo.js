(() => {
  'use strict';
  const preview = document.querySelector('#video-preview');
  const video = preview.querySelector('video');
  const previewShell = preview.querySelector('.ytdVideoPreviewLoaderVideoPreviewContainer');
  const nativeSound = preview.querySelector('.ytmMuteButtonButton');
  const status = document.querySelector('#test-status');
  const address = document.querySelector('#extensions-address');
  document.querySelector('#copy-address').addEventListener('click', async () => {
    const copyStatus = document.querySelector('#copy-status');
    try {
      await navigator.clipboard.writeText(address.value);
      copyStatus.textContent = 'Copied. Paste it into Chrome’s address bar.';
    } catch {
      address.focus();
      address.select();
      copyStatus.textContent = 'Address selected. Press Ctrl+C (⌘C on Mac) to copy.';
    }
  });
  // Demo cards have local fixture URLs so the shared controller can match them.
  // The demo's watch action opens real YouTube rather than a nonexistent fixture.
  document.addEventListener('click', event => {
    const path = event.composedPath();
    if (!path.some(node => node instanceof Element && node.id === 'yhc-controls')) return;
    if (!path.some(node => node instanceof Element && node.id === 'watch')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    location.assign('https://www.youtube.com/');
  }, true);
  nativeSound.addEventListener('click', event => {
    event.preventDefault();
    const muted = nativeSound.getAttribute('aria-label') === 'Mute';
    nativeSound.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
    nativeSound.setAttribute('title', muted ? 'Unmute' : 'Mute');
    nativeSound.textContent = muted ? 'Unmute' : 'Mute';
    video.muted = muted;
  });
  document.addEventListener('keydown', event => {
    if (event.shiftKey && event.code === 'KeyD' && document.documentElement.hasAttribute('data-yhc-active')) {
      event.preventDefault();
      previewShell.classList.add('ytdVideoPreviewLoaderHidden');
      nativeSound.setAttribute('aria-label', 'Unmute');
      nativeSound.setAttribute('title', 'Unmute');
      nativeSound.textContent = 'Unmute';
      video.muted = true;
      video.pause();
    }
  });
  const link = preview.querySelector('a');
  const cards = [...document.querySelectorAll('yt-lockup-view-model')];
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  const palettes = [
    ['#303246', '#e99d86', '#fbd9a4', '#927a86', '#212a40'],
    ['#10192e', '#777497', '#eeebff', '#555b80', '#111e35'],
    ['#4b6866', '#d9c69b', '#ffedb7', '#9db7a1', '#2c4e51']
  ];
  let scene = 0;
  let frames = null;
  let expanded = false;
  function draw(time) {
    const [top, horizon, sun, water, bottom] = palettes[scene];
    const sky = ctx.createLinearGradient(0, 0, 0, 420);
    sky.addColorStop(0, top); sky.addColorStop(1, horizon);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 1280, 420);
    const sunX = scene === 1 ? 360 : 840;
    const sunY = scene === 2 ? 350 : 260;
    const glow = ctx.createRadialGradient(sunX, sunY, 20, sunX, sunY, 220);
    glow.addColorStop(0, `${sun}55`); glow.addColorStop(1, `${sun}00`);
    ctx.fillStyle = glow; ctx.fillRect(0, 0, 1280, 420);
    ctx.beginPath(); ctx.arc(sunX, sunY, scene === 1 ? 28 : 48, 0, Math.PI * 2); ctx.fillStyle = sun; ctx.fill();
    const sea = ctx.createLinearGradient(0, 420, 0, 720);
    sea.addColorStop(0, water); sea.addColorStop(1, bottom);
    ctx.fillStyle = sea; ctx.fillRect(0, 420, 1280, 300);
    for (let i = 0; i < 90; i++) {
      const depth = i / 90;
      const y = 421 + depth * depth * 320;
      const wave = Math.sin(time / 1900 + i * 1.8) * (8 + depth * 22);
      const width = 28 + depth * 420 + Math.sin(i * 6.7) * 36;
      ctx.strokeStyle = `${sun}${Math.round(8 + 26 * (1 - depth)).toString(16).padStart(2, '0')}`;
      ctx.lineWidth = 1 + depth;
      ctx.beginPath(); ctx.moveTo(sunX - width / 2 + wave, y); ctx.lineTo(sunX + width / 2 + wave, y); ctx.stroke();
      ctx.strokeStyle = '#c4d1e217'; ctx.beginPath(); ctx.moveTo((i * 177 + wave * 4) % 1280, y + 4); ctx.lineTo((i * 177 + wave * 4) % 1280 + 50 + depth * 150, y + 4); ctx.stroke();
    }
    ctx.fillStyle = '#ffffff75'; ctx.font = '12px system-ui'; ctx.fillText('HOVERLIGHT / LOCAL MOTION STUDY', 36, 680);
    frames = requestAnimationFrame(draw);
  }
  async function start(card) {
    if (document.documentElement.hasAttribute('data-yhc-active')) return;
    scene = Number(card.dataset.scene);
    previewShell.classList.remove('ytdVideoPreviewLoaderHidden');
    const bounds = card.querySelector('.thumbnail').getBoundingClientRect();
    preview.style.left = `${bounds.left + scrollX}px`;
    preview.style.top = `${bounds.top + scrollY}px`;
    preview.style.width = `${bounds.width}px`;
    preview.style.height = `${bounds.height}px`;
    link.href = card.querySelector('a').href;
    preview.hidden = false;
    if (frames === null) draw(0);
    if (!video.srcObject) video.srcObject = canvas.captureStream(24);
    await video.play();
  }
  async function activate(card) {
    try {
      await start(card);
    } catch {
      preview.hidden = true;
      cancelAnimationFrame(frames); frames = null;
      status.textContent = 'Try this demo in desktop Chrome. The download and install guide are still available.';
      return;
    }
    // The lab's explicit test button emulates a card hover for keyboard/UI testing.
    document.querySelector('#start-test').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    card.querySelector('a').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
  }
  cards.forEach(card => {
    card.addEventListener('pointerenter', () => start(card).catch(() => {
      status.textContent = 'Use Try the cinema view to start the demo.';
    }));
    card.querySelector('a').addEventListener('click', event => {
      event.preventDefault();
      activate(card);
    });
  });
  document.querySelector('#start-test').addEventListener('click', () => activate(cards[0]));
  new MutationObserver(() => {
    const isActive = document.documentElement.hasAttribute('data-yhc-active');
    if (isActive && !expanded) {
      const controls = document.querySelector('#yhc-controls')?.shadowRoot;
      const watch = controls?.querySelector('#watch');
      if (watch) { watch.href = 'https://www.youtube.com/'; watch.textContent = 'Open YouTube ↗'; }
      const title = controls?.querySelector('h2');
      if (title) title.textContent += ' · Demo scene';
      status.textContent = 'Cinema is open. Press Esc to return.';
    }
    if (expanded && !isActive) {
      preview.hidden = true;
      cancelAnimationFrame(frames); frames = null;
      document.querySelector('#test-status').textContent = 'Cinema closed. The page is restored.';
    }
    expanded = isActive;
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-yhc-active'] });
})();
