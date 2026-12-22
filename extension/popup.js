'use strict';
const enabled = document.querySelector('#enabled');
const autoUnmute = document.querySelector('#auto-unmute');
const delay = document.querySelector('#delay');
const output = document.querySelector('#delay-value');
const status = document.querySelector('#status');
const defaults = { enabled: true, hoverDelay: 700, autoUnmute: true };
function showDelay() { output.value = `${(Number(delay.value) / 1000).toFixed(1)}s`; }
chrome.storage.local.get(defaults).then(values => {
  enabled.checked = values.enabled;
  autoUnmute.checked = values.autoUnmute;
  delay.value = values.hoverDelay;
  showDelay();
}).catch(() => { status.textContent = 'Could not read settings. Reopen this popup.'; });
async function save() {
  try {
    await chrome.storage.local.set({ enabled: enabled.checked, hoverDelay: Number(delay.value), autoUnmute: autoUnmute.checked });
    status.textContent = 'Saved. Applies to open YouTube tabs.';
  } catch { status.textContent = 'Could not save. Reopen this popup and try again.'; }
}
enabled.addEventListener('change', save);
autoUnmute.addEventListener('change', save);
delay.addEventListener('input', showDelay);
delay.addEventListener('change', save);
