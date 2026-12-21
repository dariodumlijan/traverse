# Traverse Studio

A local cinematic presentation editor and a separate, two-video playback engine. HTML, CSS and plain JavaScript. No runtime dependencies, network requests to third parties, accounts, or backend.

## Open the studio

Open **index.html** directly in a modern desktop browser. This also works with the internet disconnected. No installation or build is needed; the generated export sources are included.

For development, Node 18 or newer can serve the same files:

```sh
npm run dev
```

Open `http://127.0.0.1:4173`. There is nothing to install. `player.html` opens the separate player with the sample project.

## Make a presentation

1. Use the sample project or choose **New presentation** in the top bar.
2. Select a scene. Import an MP4, JPG or PNG into **Background**. A still image stays on screen indefinitely and advances on Next after any layer exit fades. Video backgrounds still wait for their current loop to finish. Import its outgoing camera movement into **Transition to next scene**. Optionally add a separate MP4 in **Transition to previous scene** for backward navigation; use **Preview backward transition** to rehearse it. Drop files onto either field, or reuse imported clips from **Media library**.
3. Add, remove, duplicate or drag scenes to reorder them. The scene options menu also has Move up / Move down for keyboard access. Forward and backward transitions stay attached to their scene when reordered; check its visual match to the new destination. Use **Remove from library** on a media card to remove a file; if scenes use it, confirm to clear its backgrounds, transitions and image layers. Close the library and use **Undo** to restore it.
4. Open the **Layers** tab or use **Add text** / **Add image** below the canvas. Import JPG / PNG image layers or reuse an image from the media library. Select and drag any layer, or set its exact percentage position, width, opacity, and entry / exit fades. Image layers keep their original proportions and PNG transparency. Text layers also have font, color, alignment and spacing controls. Use Send backward / Bring forward to arrange overlapping layers; duplicate or delete either type in the inspector. Layers are independent of the background. Sidebar thumbnails show every layer in its position, order and final opacity after fading in.
5. **Preview** plays from the selected scene. **Preview transition** queues its next movement immediately; the movement still waits for the current loop boundary. **Present** also requests fullscreen. By default, the player and its letterbox space use a pure black (`#000000`) background. Playback shows only your background and layers: no HUD, progress bar, cursor, or input notifications. Mouse movement and navigation never reveal controls. The exported player has a start screen before playback to satisfy browser autoplay requirements.
6. **Presenter view** presents across two tabs. It opens a second tab, the *audience screen*: drag it to the projector or the screen you share, then click it to go fullscreen. It shows exactly what **Present** shows, with no HUD. The editor tab becomes your private presenter view, described below. **End presentation** closes the audience screen and returns to the editor.
7. **Save project** downloads a `.traverse` archive with the editable JSON and media used by its scenes. Unused library imports stay in the local draft. **Open project** restores it, including on another computer. The editor also accepts its exported playback ZIP or a version 1 JSON manifest.
8. **Export → Offline presentation** downloads a ZIP. Extract the entire ZIP into one folder, then open its `index.html`. Keep its `assets/` or `media/` folders beside it. Nothing is fetched from the internet.

Edits autosave to this browser's IndexedDB when available, including owned copies of imported media. Moving or deleting an original file after a successful import does not affect that copy. If media in an older draft is unavailable, Save / Export names the missing files and offers **Locate files**; reselect the originals to repair their references without changing scenes or layers. Missing optional thumbnails are omitted. This is a working draft, not a backup. Save a `.traverse` copy before changing browsers or computers. JSON imports resolve media paths relative to the editor; use the portable archive for presentations containing files elsewhere on disk. Save and export use an uncompressed ZIP because MP4s are already compressed. Archives are limited to 4 GB and use memory during packaging; for older laptops, keep projects substantially smaller. Individual video imports are limited to 1 GB and images to 50 MB.

## Presenter view (two tabs)

The exported player's start screen offers **Start presentation** (one tab, unchanged) and **Presenter view · two tabs**. In the editor, use **Presenter view** next to **Present**.

- **Audience screen** — the new tab. Before it starts, it asks you to move it and click to go fullscreen; the presenter view can also start it in a window. After that it shows only the background and layers, exactly like single-tab playback. It owns the two video elements, so playback timing does not depend on the presenter tab.
- **Presenter view** — your tab. It shows the current scene, the next and previous scenes, and how each would be reached: camera movement and its length, backward movement, or a direct cut, and whether it waits for the loop or for layer fades. A status panel shows the loop position, and after Next or Previous it shows **queued**, the destination and a live countdown until the movement starts, then a countdown until arrival. It also warns when the destination is still loading. Buttons mirror what the player will accept: Next is disabled while a movement is queued or playing. A scene strip jumps directly to any scene. It also shows elapsed time, the clock, and whether the audience screen is live, fullscreen, or closed.

Open **Screen fit** in the presenter view to fit the audience picture onto a physical projection canvas. Reduce **Width** or **Height** from 100%; **Keep 16:9 proportions** links them by default so the complete picture, including every layer, shrinks together. Turn it off to adjust width and height independently. Sizes are percentages of the largest 16:9 picture that fits the audience screen. **X offset** and **Y offset** move the picture from its centered position, in percentages of the audience screen: positive X moves right, positive Y moves down. The remaining area uses **Background**, which defaults to pure black (`#000000`); choose a color or enter its hex value. All adjustments apply live without restarting playback and stay proportional when the audience window enters fullscreen or changes size. The panel reports the picture and screen dimensions in pixels. **Reset screen fit** restores full size, centered position, linked proportions, and black. Settings are remembered in this browser when local storage is available and are restored when reopening the audience screen. These controls are available in both the editor and newly exported offline players.

Use **Reset** in the presenter controls to jump directly to the first scene, including while a movement is queued or playing.

The presentation keys below work in either tab. A clicker sends keys to the focused window, normally the presenter view. Clicking in the presenter view operates its buttons and does not advance. Escape does not end a presentation from the presenter view; use **End presentation**.

The tabs talk through `window.postMessage`, which works from `file://` and from a local server; nothing goes over the network. Imported media is handed to the audience tab as in-memory file references, not copied. If the browser blocks the new tab, allow pop-ups for the page and choose **Reopen audience screen**. If the audience tab is closed, the presenter view says so and can reopen it. If the presenter tab is closed or reloaded, the audience screen keeps playing and still accepts its own keys and clicks. Opening the presenter view again from the exported player reconnects to the running audience tab without interrupting it.

## Presentation keys

| Key | Action |
| --- | --- |
| Click anywhere, Space, Right, Page Down, Enter | Queue one Next |
| Left, Page Up | Previous scene using its optional backward transition; otherwise switch directly |
| Scene number, Enter | Jump directly to a scene |
| F | Toggle fullscreen |
| P | Pause / resume |
| Backspace | Cancel a queued transition |
| Escape | Exit fullscreen; return from editor preview |

Standard clickers sending Page Up / Page Down or left mouse clicks work without setup. Pause, queue cancellation and numeric scene selection are silent. G, D and ? do not open overlays during playback. Use the editor's Keyboard shortcuts command for the key reference. Playback errors hold the existing picture and are recorded in the browser console; editor previews report them after returning to the editor. In the editor, Ctrl/Command S saves and Ctrl/Command Z or Shift Z undoes / redoes. Arrow keys select adjacent scenes. Tab and Enter operate controls.

## Playback behavior

The engine creates exactly **two HTML video elements**. The editor releases its videos while the presentation preview is open.

```text
Idle (native loop)
    Next → queued (disable loop; ignore further Next inputs)
        End of current cycle → transition (one play)
            End of transition → next idle (native loop)
```

Static images use two lightweight image layers alongside the two video elements. Images are decoded before they become visible. Next from an image fades out its text and image layers, then starts its camera movement or directly enters the next background when no movement is configured; there is no loop wait. Set exit fades to zero for an immediate advance. Repeated inputs are still discarded while advancing.

Image layers share the text fade timing: they fade in when a scene arrives and out before it advances. Layers are rendered in manifest order, with later layers in front. Their images are decoded before entering a scene and preloaded for the next scene.

The standby element preloads the outgoing transition during idle. When the transition becomes active, the old element prepares the destination idle. A decoded-frame callback gates each visibility swap; browsers without that API use loaded video data and two animation frames. The old visible element remains in place until the incoming clip is ready. See the [video frame callback specification](https://wicg.github.io/video-rvfc/) for the browser API.

If the next clip is not ready at the queued boundary, the current loop repeats and the queue is retained. If the destination idle is still loading at the end of the camera movement, its last frame stays visible. Media errors are shown with instructions to reselect or reimport a clip. No transition is played twice automatically. Missing optional transition clips cause a direct switch to the next idle at the boundary. The last scene loops indefinitely.

Previous uses the current scene’s optional `backwardTransition` MP4: video backgrounds wait for the loop boundary and static backgrounds wait for layer exit fades, then the movement plays once into the previous scene. Repeated inputs are ignored during a backward advance. Backspace cancels a queued movement. Without a backward clip, Previous preloads and cuts directly to the previous idle. Direct scene selection always preloads and cuts. Supply footage traveling in the backward direction; the player does not reverse a forward video. Videos are muted by design. Idle audio would otherwise repeat and click at boundaries.

## Preparing footage

Use the **same resolution, frame rate, color treatment and camera endpoints** for a loop and its adjacent transitions. A seamless loop needs matching first and last views. Its outgoing movement should start there and end on the destination loop's first view. The engine can avoid clearing the picture, but cannot repair mismatched source footage.

For the intended office laptop, start with **1920 × 1080, 24 or 30 fps, H.264, yuv420p, SDR**, with no audio, a moderate bitrate, and a keyframe at the start. Avoid 4K, 60 fps, HDR and HEVC for the initial hardware test. A suggested development-side encoding command:

```sh
ffmpeg -i input.mp4 -an -vf "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p" -r 24 -c:v libx264 -profile:v high -level 4.1 -crf 20 -preset medium -g 48 -movflags +faststart output.mp4
```

FFmpeg is only for preparing assets, never needed for playback. Other aspect ratios are cropped to fill the 16:9 canvas. Browser hardware decoding depends on the device, browser, driver and codec; it cannot be forced by JavaScript.

## Configuration and code

`example-project.json` is a complete editable manifest. Scene `loop`, `transition`, optional `backwardTransition` and `poster` values reference asset IDs. A backward transition belongs to the scene being left and leads to its previous scene. Older manifests without this field keep direct Previous navigation. For compatibility, `loop` is the background asset field for both videos and static images; `image/jpeg` and `image/png` asset types select static playback. Transitions must be `video/mp4`. Asset paths are local and relative. Scenes store both text and image layers in `overlays`. Existing text layers remain compatible. Image layers use `type: "image"` and an `asset` ID referencing a JPG or PNG, with `x`, `y`, `width`, `opacity`, `fadeIn` and `fadeOut` settings shared with text. Saves and offline exports include images referenced only by layers. Layer coordinates and widths are percentages of a 16:9 stage; font sizes and letter spacing are pixels at a 1920-pixel stage width and scale with the canvas. Built-in fonts require no webfont downloads.

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | Local visual editor, IndexedDB drafts, scene management, import / export |
| `core/controls.js` | Shared keyboard and click input without presentation UI |
| `core/link.js` | Two-tab link: the audience tab's player, remote-controlled from the presenter tab |
| `core/output.js` | Audience screen sizing, position, background color and local fit settings |
| `presenter.js`, `presenter.css` | Presenter view: current / next / previous scenes, queue countdown and controls |
| `core/machine.js` | Media-independent idle / queued / transition state machine |
| `core/player.js`, `playback.css` | Two-video playback and independently rendered text / image layers |
| `core/model.js` | Project validation and layer settings |
| `core/zip.js` | Portable ZIP writing / reading with CRC checks, no library |
| `player.html`, `player-style.css`, `player-ui.js` | Separate offline presentation interface |
| `runtime-source.js` | Generated player source for export without fetch or a server |
| `demo-media.js` | Lazy-loaded sample bytes, used only to save / export samples from `file://` |
| `scripts/make-demo.py` | Optional FFmpeg sample regeneration |

After changing player sources, run `npm run prepare:runtime`. `npm run build` updates generated sources and creates a distributable `dist/` folder. No bundler or package installation is needed.

## Verification

Run `npm test` for state-machine behavior, two-buffer orchestration, presenter link messages and status countdowns, delayed preparation, decode failure handling, direct navigation, pause, project validation and binary archive round trips. These automated media tests use simulated video elements; they verify orchestration, not a real browser compositor or hardware decoding. `python3 scripts/check-media.py` checks the bundled clips using FFprobe / FFmpeg, including loop closure and transition endpoint similarity.

Before a live presentation, test the actual exported folder on the actual laptop:

- Disconnect the network and open the exported `index.html` from disk.
- Remain on each idle for at least 10 minutes. Watch for drift or a visible loop seam.
- Queue Next near the start, middle and end of an idle. Rapidly press Next 20 times: only one scene must advance. Check transitions are played once and the destination keeps looping.
- Test Previous, direct selection, queue cancellation, pause and fullscreen with the physical clicker.
- For two-tab presenting, connect the projector as an extended display. Open the presenter view, move the audience tab to the projector, and click it for fullscreen. Click back into the presenter view so the clicker drives it, then check the countdown against the projector.
- Inspect `TraversePlayback.player.diagnostics()` in browser developer tools for active buffer, standby readiness, resolution, total and dropped video frames. The editor preview exposes the same data at `TraverseStudio.player.diagnostics()`; no diagnostics overlay is drawn on the presentation. If frames drop consistently, reduce the bitrate or resolution and retest. Check memory use during a full-length rehearsal.
- Save a `.traverse`, reopen it, and compare text / image layers, scene order and imported media. Export it again and play it from another local folder.

Real-browser visual continuity and six-year-old laptop performance remain hardware acceptance checks; automated tests alone do not establish those guarantees.

## Sample attribution

The four 1080p loops and three movements are lightweight, photo-based camera simulations, not AI-generated environment videos. Replace them with your own clean looping footage. The underlying alpine photograph is bundled locally from [this Unsplash image](https://images.unsplash.com/photo-1470770841072-f978cf4d019e). The reference URL is documentation only; the bundled app never requests it. No generated AI image assets are used.
