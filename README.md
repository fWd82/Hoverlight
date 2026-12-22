<div align="center">
  <img src="assets/icons/hoverlight-128.png" alt="Hoverlight icon" width="96" height="96">
  <h1>Hoverlight</h1>
  <p><strong>Hover a video. Bring it into the spotlight.</strong></p>
  <p>A distraction-free cinema view for YouTube’s native hover previews.</p>
  <p><strong>v0.2.4</strong> · Chrome 114+ · Manifest V3</p>
  <p><a href="#install">Install</a> · <a href="#controls">Controls</a> · <a href="#development">Development</a> · <a href="https://github.com/fWd82/Hoverlight/issues">Report an issue</a></p>
</div>

## What it does

Hover over a regular YouTube video thumbnail. When YouTube starts its preview, Hoverlight brings that same player into a black, window-filling cinema view. Move the pointer to reveal the controls, or press **F** for fullscreen.

- **One video, fewer distractions.** Surrounding content is covered while the preview fills the browser window.
- **Automatic sound.** Previews unmute when cinema opens, subject to Chrome’s autoplay rules.
- **Fullscreen on demand.** F and the fullscreen button toggle fullscreen while retaining the cinema session.
- **Familiar controls.** Pause, mute, and return to browsing with a click or a keypress.
- **Adjustable hover delay.** Choose a delay from 0.3 to 2.5 seconds; the default is 0.7 seconds.
- **Local settings.** Enable or disable Hoverlight and automatic sound from its toolbar popup.

Hoverlight uses the existing YouTube player in place. Video stays fitted to its original aspect ratio, with black bars where needed.

## Install

The extension is ready to load directly from the source files.

1. [Download the ZIP](https://github.com/fWd82/Hoverlight/archive/refs/heads/main.zip) and extract it, or clone the repository:

   ```sh
   git clone https://github.com/fWd82/Hoverlight.git
   cd Hoverlight
   ```

2. In Chrome, open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the **`extension/`** directory inside this project.
4. Open or refresh [YouTube](https://www.youtube.com/). Hover over a regular video thumbnail until its native preview starts.

Pin **Hoverlight — Cinema for YouTube** from Chrome’s extensions menu for quick access to settings. Installation uses Chrome’s **Load unpacked** feature; this repository does not provide a Chrome Web Store listing.

### Updating

After pulling changes or replacing the source files, click **Reload** on Hoverlight’s card in `chrome://extensions`, then refresh your YouTube tabs. The extension keeps its locally saved settings.

## Controls

| Action | Control |
| --- | --- |
| Open cinema | Hover over a thumbnail until YouTube’s preview starts |
| Pause or resume | Click the video, press **Space**, or use **Play / Pause** |
| Mute or unmute | Press **M** or use **Mute / Unmute** |
| Toggle fullscreen | Press **F** or use **Fullscreen · F** |
| Leave fullscreen and keep watching | Press **F** or **Esc** |
| Return to the feed | Press **Esc** from window cinema, or use **Close cinema** |
| Open the regular watch page | Use **Watch on YouTube** |

**Esc works in two steps:** fullscreen → window cinema → browsing. Closing cinema pauses the preview and restores its original mute and volume settings and prior keyboard focus. Move away from the original card before hovering over it again.

When a button has keyboard focus, Space follows that button’s normal activation behavior.

## Sound and fullscreen

**Start with sound** is enabled by default. Hoverlight keeps the existing volume; if it was zero, sound starts at 50%. You can switch automatic sound off in the popup.

Chrome may require a click before allowing audio. If that happens, the preview keeps playing muted and shows a prompt: click the video or **Unmute** to enable sound. True fullscreen also requires a user action, such as pressing F or clicking the fullscreen button. See [Chrome’s autoplay policy](https://developer.chrome.com/blog/autoplay) and [fullscreen activation requirements](https://developer.mozilla.org/en-US/docs/Web/API/Element/requestFullscreen#security_considerations).

## Privacy and permissions

- Runs only on **`https://www.youtube.com/*`**.
- Uses Chrome’s **`storage`** permission for the enabled state, hover delay, and automatic sound preference.
- Sends no analytics or additional network requests and stores no browsing history.
- Keeps a small exit diagnostic in the page’s DOM for troubleshooting. It contains lifecycle flags, is cleared when the next cinema session begins, and is never transmitted.

YouTube’s own playback, network requests, and watch-history behavior still apply. Hoverlight does not download videos or create a separate playback stream.

## Compatibility and limits

Hoverlight is an experimental desktop Chrome extension for regular videos with native hover playback, including supported Home and search-result layouts.

- YouTube controls preview availability, duration, and quality. Cards without a real video preview and Shorts do not expand.
- Ads remain controlled by YouTube. Hoverlight does not block ads or provide Premium features.
- YouTube changes its page structure and player behavior over time, so compatibility may vary.
- The current test suite covers simulated player lifecycles. Browser fullscreen and audio behavior also need testing against live YouTube.

## Troubleshooting

**A preview does not open:** wait for YouTube’s own preview to start and try another regular video thumbnail. Check that Hoverlight is enabled in the popup.

**Sound stays muted:** check **Start with sound**, then click **Unmute** if Chrome requests an interaction. M remains available as a manual toggle.

**Fullscreen closes, or a black screen appears:** reload the extension and refresh YouTube. If the problem persists, [open an issue](https://github.com/fWd82/Hoverlight/issues) with your Chrome version, operating system, and the action that triggered it. Exit-state diagnostics are described in the [development notes](docs/DEVELOPMENT.md#exit-diagnostics).

## Development

Use **Node.js 24.15+ in the 24.x series**, or another Node version supported by the locked jsdom dependency. Node is needed for development tools only; the extension itself has no runtime npm dependencies.

```sh
npm ci
npm test
npm run check
npm run demo
```

Open **http://127.0.0.1:4173/demo/** to try the local lab. It generates a landscape video locally and uses the same content script and CSS as the extension. The demo has no audio track; it verifies player state and UI behavior.

The `demo/` folder also works as a standalone landing page, with GitHub downloads and Chrome installation instructions. Run `npm run package:demo` to build its upload ZIP, or follow the [website upload guide](demo/README.md). All website assets are included inside that folder.

The test suite currently contains **38 checks** for hover timing, preview selection, fullscreen transitions, native loader recovery, sound synchronization, user pause/mute choices, and cleanup.

```text
extension/  Chrome manifest, content script, styles, popup, and icons
demo/       Local interactive test lab
tests/      DOM and media-lifecycle regression tests
scripts/    Loopback-only demo server
assets/     Icon master and design notes
docs/       Architecture and debugging notes
```

See [development notes](docs/DEVELOPMENT.md) for the player lifecycle and regression workflow, and [brand notes](assets/BRAND.md) for the icon source and generation prompt.

---

Hoverlight is an independent project and is not affiliated with or endorsed by YouTube or Google.
