# Hoverlight website

This folder is a self-contained static website. Its scripts, styles, icons, and preview screenshot are all inside `demo/`; there are no CDN, npm, or parent-directory dependencies.

## Upload to your website

1. Extract `hoverlight-website.zip`.
2. Open the extracted `demo/` folder.
3. Upload **the contents of `demo/`** to your existing `/tools/hoverlight/` directory, replacing `index.html`, `demo.css`, and `demo.js`, and including the entire `assets/` directory.
4. Open https://fawadiqbal.com/tools/hoverlight/ and refresh. If an older page is cached, use a hard refresh.

The resulting server structure should be:

```text
tools/hoverlight/
  index.html
  demo.css
  demo.js
  assets/
    cinema.js
    cinema.css
    cinema-preview.jpg
    hoverlight-32.png
    hoverlight-48.png
    hoverlight-128.png
```

Do not upload only `index.html`, or place an extra `demo/` level inside `/tools/hoverlight/` unless you want that extra path in the URL. No Node server is needed on your hosting.

## Local preview and updates

From the repository root, run `npm run demo` and visit http://127.0.0.1:4173/demo/.

The website's demo uses copies of the extension's actual content script and styles. After changing the extension, run `npm run prepare:demo` to refresh those copies. Run `npm run package:demo` to refresh them and build the upload ZIP (Python 3.9+ required).

The sunset screenshot is a real capture of the demo's Hoverlight controls with locally generated media. It contains no YouTube account or feed information. The interactive scenes have no audio track; actual sound is tested on YouTube.

Download and source links point to https://github.com/fWd82/Hoverlight. The page accurately describes manual Chrome installation; it does not claim a Chrome Web Store release.
