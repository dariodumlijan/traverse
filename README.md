# Traverse Studio

**Cinematic presentations, at your pace.**

Create stories from looping video, still images and camera movements. Traverse is a local-first presentation studio built for concerts, live events, keynotes and immersive visual storytelling. Each scene holds for as long as you need, then moves into the next at your cue.

[Online studio (planned)](http://traverse.dariodumlijan.com/) · [Quick start](#quick-start) · [User guide](docs/guide.md)

![Traverse Studio editor showing the Alpine Passage sample, with a scene list, video canvas and transition inspector](docs/images/traverse-cover.jpg)

*The Alpine Passage sample in Traverse's visual editor.*

## From scene to scene

A presentation in Traverse is a sequence of scenes. Each has a looping video or static image, optional text and image layers, and an optional camera movement into the next scene. Advance whenever you're ready.

```text
  Idle loop  ── Next ──►  Finish loop  ──►  Play movement once  ──►  Next scene
      ↻                                                                  ↻
```

The player prepares the next clip in a second video element while the current picture is still visible. It waits for the loop boundary and a decoded incoming frame before switching, letting you match camera endpoints across your footage for continuous visual storytelling. Static scenes advance after their layer exit fades.

## What you can do

| Feature | How it helps |
| --- | --- |
| **Visual scene editor** | Arrange, duplicate and reorder scenes. Preview loops and transitions as you work. |
| **Custom layers** | Position text, JPGs and PNGs with size, opacity, typography, order and entry/exit fade controls. |
| **Manual cinematic transitions** | Move forward or backward with dedicated motion clips and queue advances at loop boundaries. |
| **Presenter view** | Control a separate audience tab, with current/next/previous previews, live countdowns, a scene strip and presentation controls. |
| **Projector screen fit** | Adjust the entire audience picture's dimensions, position and background color in real time. |
| **Local-first projects** | Browser drafts store your work and imported media locally. Download `.traverse` archives for editing on another computer. |
| **Offline player** | Export a self-contained ZIP with the player and media. Extract it and open it directly on your presentation laptop. |

## In action at a concert

![Traverse presenter view for a 17-scene Christmas concert, showing stage visuals, scene previews and navigation controls](docs/images/concert-presenter.jpg)

The 17-scene *Božić 2026* Christmas concert project combines animated winter interludes, still backgrounds, musical titles as image layers and camera transitions. The audience sees the full cinematic visuals while the presenter can prepare the next cue, check timing and jump to a different scene during the performance.

Try the built-in sample, **The Alpine Passage**, to explore the same tools with a four-scene story.

## Quick start

Clone the repository and open `index.html` in a modern desktop browser.

```sh
git clone https://github.com/dariodumlijan/traverse.git
cd traverse
```

For a local development server with Node.js 18 or newer:

```sh
npm run dev
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The app uses native HTML, CSS and JavaScript with no runtime dependencies or backend. You can also open `player.html` directly to try the sample in the standalone player.

### Make your own presentation

1. Start a new presentation or explore the included sample.
2. Import an MP4, JPG or PNG background for each scene.
3. Add optional forward and backward transition videos, then arrange your scenes and text or image layers.
4. Preview the sequence, choose **Present** for fullscreen output, or **Presenter view** for a separate audience screen.
5. Choose **Save project** to keep an editable `.traverse` archive, or **Export → Offline presentation** to produce a portable playback ZIP.

For the best visual continuity, match clip endpoints, resolution, frame rate and color treatment. Start with muted H.264 MP4s at 1920 × 1080 and 24 or 30 fps. The [media preparation guide](docs/guide.md#preparing-footage) includes an FFmpeg encoding example.

### Presentation controls

| Keys | Action |
| --- | --- |
| Space / Right / Page Down / Enter / click | Next scene |
| Left / Page Up | Previous scene |
| Scene number + Enter | Jump directly to a scene |
| Backspace | Cancel queued transition |
| P | Pause or resume |
| F | Toggle fullscreen |
| Esc | Exit fullscreen or editor preview |

Standard presentation clickers work with the same keys.

## Built to work offline

Traverse has two independent entry points, the editor and the audience player, with a common playback engine. The player runs directly from exported local files. During editing, imported media is stored in the browser's IndexedDB when available. Archive a `.traverse` file to make a portable copy of your editable project and its referenced media.

The offline presentation ZIP contains all playback code, the project configuration and the referenced media. Transfer the extracted folder to a different computer and open `index.html` there. See the [complete guide](docs/guide.md) for two-tab presenting, file recovery, supported formats and hardware rehearsal.

## Development and deployment

The project uses browser APIs, plain JavaScript and Node's built-in development tools. The main components are:

| Path | Purpose |
| --- | --- |
| `index.html`, `app.js`, `styles.css` | Visual editor and local project management |
| `player.html`, `player-ui.js` | Standalone presentation player |
| `core/player.js`, `core/machine.js` | Double-buffered playback and scene state machine |
| `core/link.js`, `core/output.js`, `presenter.js` | Presenter view, audience messaging and screen fit |
| `core/model.js`, `core/media.js`, `core/zip.js` | Project validation, media and portable archives |

```sh
npm test                 # Run the automated tests
npm run prepare:runtime  # Regenerate embedded player and demo sources
npm run build            # Generate the static dist/ directory
```

The GitHub Pages workflow in `.github/workflows/deploy.yml` runs the build and tests, then deploys `dist/`. Run it manually from the Actions tab or push a version tag such as `v1.0.0` or `v1.12.3`.

For the first deployment, select **GitHub Actions** as the publishing source in the repository's **Settings → Pages**. If the `github-pages` environment has deployment restrictions, allow the version tags and any branches used for manual deployments.

The planned public address is [traverse.dariodumlijan.com](http://traverse.dariodumlijan.com/). Configure this custom domain in Pages settings and point its DNS CNAME to `dariodumlijan.github.io`. See [GitHub Pages custom domain setup](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).

Read the [user and developer guide](docs/guide.md) for the full workflow, playback details, manifest format, architecture and verification steps.

## Credits and release

Traverse Studio is a project by [Dario Dumlijan](https://dariodumlijan.com/). The built-in Alpine Passage demo uses a [photograph from Unsplash](https://images.unsplash.com/photo-1470770841072-f978cf4d019e), bundled locally for offline use.

Licensing details will accompany the planned open-source release.
