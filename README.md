# Montage: video and cartoon editing for Spatula

Adds a **Montage** workspace to Spatula: a timeline for footage, pictures, sounds, rigged characters and Director cutscenes. English and Italian. GPL-3.0-or-later.

**Install:** Preferences ▸ Plug-ins ▸ Install (this folder or `spatula-montage.zip`), turn it on, reload Spatula, open the **Montage** tab.

## What it does

The panels are arranged as in Premiere Pro's Editing workspace. Drag their tabs or edges to change that; Workspace ▸ Reset brings it back.

| Where | Panel | For |
|---|---|---|
| Top left | **Source** | Look at one item, mark In and Out, then insert or overwrite it on the timeline. |
| | **Effect Controls** | Motion, opacity, volume, time, character and Pan, with a stopwatch and a key lane for each property. |
| Top right | **Program** | The montage at the playhead, with handles. In and Out here limit the render. |
| Bottom left | **Project** | *Files*, *Cast* (characters, animations, cutscenes) and *Renders*, as a list or as icons. |
| Bottom | **Timeline** | Tools, tracks with target / lock / hide / mute / solo, and level meters. |

**Shortcuts:** V Selection, A Track Select, B Ripple Edit, C Razor, Y Slip, H Hand, Z Zoom · Space, K, L play · I O mark, Shift+I O go to, X mark the clip, Alt+X clear · `,` insert, `.` overwrite, `;` lift, `'` extract · Ctrl+K split, Del, Shift+Del ripple delete · ↑ ↓ previous / next cut · `+` `-` `\` zoom · S snap · Ctrl+I import, Ctrl+M render. Space, I, O and the arrows act on the monitor with the outline.

- **Cartoons:** drag a character's animation from *Cast* onto the footage. Dropped `.skit` kits and `.sanim` packs go through Spatula's own importer. **Lip-sync** makes the mouth follow the voice below it; the character needs mouth pictures or face shapes.
- **Effects:** select a clip and press **Add effect** in *Effect Controls*. *Hold Frames* (animation on twos), *Squash & Stretch*, *Shake*, *Colour*, *Tint* (hit flashes, night), *Blur*, *Outline*, *Drop Shadow*, *Iris* (the closing circle; put it on the top clip). Every number can have keys; **fx** switches an effect off. They are always applied in this order, one of each per clip.
- **Renders kit:** a folder with the finished videos and a `renders.json`. It is made the first time you open Montage: next to the saved project (`<name> Renders`), or in `SpatulaData/Renders` while the project is unsaved.
- **Files:** pictures and sounds are stored in the `.spat`; movies are linked by path (up to 1 GB when a project is opened again).
- **Formats:** MP4 / MOV (H.264), WebM; PNG, JPG, WebP; WAV, MP3, OGG. Renders are WebM, or MP4 where the computer can encode it. Changing the speed also changes the pitch.
- **Exports:** the montage is not exported to Godot, Unreal or Blender.

## Edit in Pan

The button works when Pan is installed and has been started once.

1. **Edit in Pan** opens the clip in Pan as a small project, trimmed as in the montage.
2. In Pan press **Ctrl+E** and save the WAV in the folder that Montage shows, with the suggested name.
3. The clip updates by itself after every export. Turn that off to use **Re-sync** by hand. The Pan project stays editable, and **Edit in Pan** opens the same one again.

Saving in Pan is not enough: only Pan can play its effects, so Montage needs the exported WAV. Pan's export normalizes the volume unless you turn that off in its Export window.

## For developers

`host.js` is the only file that imports Spatula's internal modules (the documented plug-in API has no workspaces or rendering). It checks them at start and stops with a message if they changed. That is also why the plug-in is GPL (see `PLUGIN-EXCEPTION.md` in kitchen-suite). The montage is `P.doc.montage`; `model.js` describes it.

To publish: put this folder in its own repository (`plugin.json` says `notomm/kitchen-plugin-spatula-montage`), attach the zip to a release, and add an entry to `plugins-registry.json` (docs/PLUGINS.md).
