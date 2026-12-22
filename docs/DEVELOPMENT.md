# Development notes

Hoverlight is a plain JavaScript Manifest V3 extension. Load `extension/` directly in Chrome; there is no build step.

## Local checks

```sh
npm ci
npm test
npm run check
npm run demo
```

The demo binds to `127.0.0.1:4173`. Its landscape is rendered into a video stream with `canvas.captureStream()`, with a fixture resembling YouTube’s shared preview loader and native sound control. No external video asset is fetched. The stream has no audio track.

After editing extension files, reload Hoverlight in `chrome://extensions` and refresh YouTube. Reload the demo page separately to pick up its source changes.

## Player lifecycle

1. A delegated pointer handler recognizes a supported card with a YouTube watch link.
2. After the configured dwell time, polling looks for a visible, playing native preview that belongs to that card.
3. Cinema marks the existing player and its ancestor path with scoped CSS attributes. The video remains attached to its original parent.
4. Controls live in a shadow root inside the player’s ancestry. This keeps their hover events within the preview and isolates their styles.
5. Close, navigation, disabled settings, a finished video, or permanent player/source loss clean up timers, listeners, attributes, focus, and media state.

The code supports current `yt-lockup-view-model` cards and several older renderer types. A shared preview’s watch link is checked against the hovered card so a stale player is not expanded for a different video.

## Native sound state

The video element’s `muted` flag can disagree with YouTube’s player state. When recognized, the native `ytmMuteButtonButton` or `ytp-mute-button` label is used as the authoritative mute state, and the native button is activated to synchronize the pipeline. Unrecognized controls fall back to the media element.

Recognized native mute labels are currently English. Test localized layouts separately.

Sound changes avoid unnecessary calls to `play()` on an already playing video. If Chrome blocks unmuted playback, the extension restores muted playback and offers a click-to-enable path. Original volume and mute state are restored on close.

## Fullscreen and native loader recovery

Fullscreen is requested only after a keypress or button action. F toggles fullscreen, Esc leaves fullscreen before closing cinema, and the extension exits only the fullscreen session it owns.

YouTube can retain a loaded player while adding `ytdVideoPreviewLoaderHidden` to its shared loader. This hides the preview even when its fullscreen session remains active. A settling delay alone cannot handle a loader that stays hidden.

After a fullscreen request, Hoverlight pins only the existing video’s path through that loader using temporary CSS attributes. The player and source stay in place. A bounded recovery restores playback and the requested sound state after native dismissal, while preserving deliberate Pause and Mute choices. Manual controls or a new fullscreen transition can allow another recovery attempt. Close removes all pin attributes and restores native visibility.

A two-second settling window also tolerates brief document-visibility or media-reset signals. Lasting source loss or a hidden document still closes the session after that window. Explicit Close, navigation, disabling the extension, a finished video, and a removed player remain immediate cleanup paths.

### Reproduce a native loader dismissal locally

1. Run the demo and open cinema with **Try the cinema view**.
2. Attempt fullscreen with **F** or its button. Some automated browsers deny the Fullscreen API; the loader path can still be exercised.
3. Press **Shift+D** in the lab to simulate YouTube hiding its loader, pausing playback, and resetting mute.
4. Verify that cinema remains rendered and restores playback and the requested sound state.
5. Repeat after a deliberate Pause or Mute choice, then close and confirm cleanup.

This shortcut exists only in the local demo.

## Exit diagnostics

After cinema closes, inspect this page attribute in DevTools:

```js
document.documentElement.getAttribute('data-yhc-last-exit')
```

It records the reason, fullscreen/transition flags, document visibility, media readiness, player connectivity, and pin/recovery state. Common reasons include `user-close`, `escape`, `player-hidden`, `player-removed`, `source-unavailable`, `document-hidden`, `media-emptied`, `video-ended`, and navigation events.

The attribute contains no video URL or browsing history. It stays in the current page and is cleared when the next cinema session begins. Fullscreen API failures are also recorded on the controls host in `data-yhc-fullscreen-error`.

## Browser verification

DOM tests model media and fullscreen APIs, so passing tests do not guarantee compatibility with every live YouTube layout. For changes to playback or fullscreen, verify on live YouTube:

- Hover entry and correct preview selection.
- Automatic sound and manual M toggles.
- F and button entry, repeated toggles, Esc return, and Close.
- Playback position and sound after entering and leaving fullscreen.
- Deliberate Pause and Mute choices during native loader changes.
- Cleanup after navigation, source loss, and tab changes.

The regression suite includes the persistent hidden-loader failure observed on live YouTube. The local browser fixture verifies recovery from that condition; full end-to-end verification of the latest patch remains a live-browser check.
