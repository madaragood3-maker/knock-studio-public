# knock-studio

Render engine for short vertical videos built entirely in code: Three.js scenes rendered by Remotion.

## What is here

- `src/engine` scene engine: sets, characters, camera, looks, effects
- `src/remotion` the `Final` composition and the caption renderer
- `data/cast.json`, `params/*.json` default character and set parameters
- `scripts/` authoring tools (TypeScript and Python)

The video content itself (story text, render props, narration, sound) is not in this repository. It lives in a private repository and is only used at render time.

## Render

    npm ci
    npx remotion render src/index.ts Final out/video.mp4 \
      --props=<project>/final.json --gl=swangle --crf=18 --concurrency=2

`--props` points at a project directory holding `final.json` (cast, shots, captions) and the audio file it references under `public/audio/`.

## GitHub Actions

The `Render video` workflow renders on GitHub-hosted runners. It pulls the private content repository with a deploy key held as the `CONTENT_DEPLOY_KEY` repository secret, renders, and pushes the finished MP4 back to that private repository. No content is uploaded as an artifact here.

## Fonts

`public/fonts/Cairo-ExtraBold.woff2` and `public/fonts/Poppins-Bold.ttf` are SIL Open Font License; see `public/fonts/OFL-Poppins.txt`.
