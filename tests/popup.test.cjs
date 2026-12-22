const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { JSDOM } = require('jsdom');

test('existing installations default to automatic sound and the popup persists its toggle', async t => {
  const html = readFileSync(new URL('../extension/popup.html', `file://${__filename}`), 'utf8');
  const js = readFileSync(new URL('../extension/popup.js', `file://${__filename}`), 'utf8');
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  t.after(() => dom.window.close());
  const saved = { enabled: true, hoverDelay: 1200 };
  dom.window.chrome = { storage: { local: {
    get: defaults => Promise.resolve({ ...defaults, ...saved }),
    set: values => { Object.assign(saved, values); return Promise.resolve(); }
  } } };
  dom.window.eval(js);
  await Promise.resolve();
  const input = dom.window.document.querySelector('#auto-unmute');
  assert.equal(input.checked, true);
  assert.equal(dom.window.document.querySelector('#delay-value').value, '1.2s');
  input.checked = false;
  input.dispatchEvent(new dom.window.Event('change'));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(saved, { enabled: true, hoverDelay: 1200, autoUnmute: false });
  assert.match(dom.window.document.querySelector('#status').textContent, /Saved/);
});
