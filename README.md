<div align="center">

<img src="docs/img/icon.png" width="104" alt="Spatula">

# Montage

**Edit videos and cartoons, inside Spatula.**<br>
Footage, sounds and your own rigged characters on one timeline.

[![License: GPL v3](https://img.shields.io/badge/license-GPL--3.0--or--later-bfa226?style=flat-square)](LICENSE)
![Version](https://img.shields.io/badge/version-1.0.0-bfa226?style=flat-square)
![For Spatula](https://img.shields.io/badge/for-Spatula%201.0.0--beta.2%20or%20newer-555?style=flat-square)
![Languages](https://img.shields.io/badge/languages-English%20·%20Italiano-555?style=flat-square)

<a href="docs/Montage%20Manual.pdf"><img src="https://img.shields.io/badge/Read-the%20manual-bfa226?style=for-the-badge" alt="Read the manual"></a>
&nbsp;
<a href="https://github.com/notomm/kitchen-suite"><img src="https://img.shields.io/badge/Get-Kitchen%20Suite-333?style=for-the-badge" alt="Get Kitchen Suite"></a>

<br>

<img src="docs/img/preview.webp" alt="Montage: video, titles, sound and characters on one timeline">

</div>

## Video

https://github.com/user-attachments/assets/9d4613cc-ddec-42a6-956d-293dda40a6c2


<br>

> [!NOTE]
> An official plug-in for **Spatula**, part of [Kitchen Suite](https://github.com/notomm/kitchen-suite): free, open tools for making
> games. The suite is in open beta, so expect rough edges and please [tell us what breaks](https://github.com/notomm/spatula-montage/issues).

## What it does

<img src="docs/img/main.jpg" alt="Montage with a small cartoon">

<table>
<tr>
<td width="50%" valign="top">

### A real editing workspace
Source and Program monitors, a timeline with tracks and level meters, trimming, ripple, slip and razor. The shortcuts are the ones you know from Premiere Pro.
</td>
<td width="50%" valign="top">

### Your characters are clips
Drag a character's animation onto the footage, move it like a picture, and let its mouth follow a voice. Director cutscenes work too.
</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/img/source.jpg" alt="A real editing workspace"></td>
<td width="50%" valign="top"><img src="docs/img/cast.jpg" alt="Your characters are clips"></td>
</tr>
</table>

- **Keyframes** for position, size, rotation, opacity, volume and every effect.
- **Cartoon effects:** Hold Frames (animation on twos), Squash & Stretch, Shake, Tint, Outline, Drop Shadow, Blur, Colour, and the Iris that closes a cartoon.
- **Edit in Pan:** open a sound in Pan, and the clip updates by itself when you export it.
- **Renders kit:** finished videos stay together in a folder beside your project.

| | Works |
|---|---|
| Movies | MP4 and MOV (H.264), WebM |
| Pictures and sounds | PNG, JPG, WebP · WAV, MP3, OGG |
| Characters | `.skit`, `.sanim`, and any rigged character of the project |
| Renders | WebM, and MP4 where the computer can encode it |

The montage itself is not exported to Godot, Unreal or Blender. Render it as a video and use that.

## Install

1. In Spatula open **Preferences ▸ Plug-ins** and pick **Montage** from *Official plug-ins*. You can also install `spatula-montage.zip` there.
2. Switch it on and reload Spatula.
3. Open the **Montage** tab.

Press <kbd>F1</kbd> there for the manual, or hover over any control and choose **Open in docs ›**.

## For developers

The code is in [`plugin/src/`](plugin/src). `host.js` is the only file that imports Spatula's internal modules, because the documented plug-in API has no workspaces or rendering. It
checks them at start and stops with a message if they changed. That is also why the plug-in is GPL. The montage is saved as
`P.doc.montage`, and `model.js` describes it. The words are in `i18n.js`, in English and Italian.

- Install the folder with *Preferences ▸ Plug-ins ▸ Install*. Installing copies it, so install again after a change.
- The manual is [`docs/manual.html`](docs/manual.html), with its pictures in `docs/img`. `src/docs.js` shows it in Spatula's own manual window.
- How plug-ins work: [docs/PLUGINS.md](https://github.com/notomm/kitchen-suite/blob/main/docs/PLUGINS.md) in kitchen-suite.

## License

Montage is free software under the [GNU General Public License v3.0 or later](LICENSE).

<p align="center"><sub>Made by the Kitchen Suite contributors.</sub></p>
