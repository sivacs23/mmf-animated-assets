# MoMo Finance animated assets

Mascot animations for the MoMo Finance loan app, and a page to preview and download them.

**Download page:** https://sivacs23.github.io/mmf-animated-assets/

Four animations (Ready, In Progress, Overdue, Loan Completed), five ratios (3:2, 1:1, 4:5, 16:9, 9:16) and three backgrounds (transparent, light, dark). Links can point to one selection, for example `#overdue/1x1/dark`.

## Which file to use

| Format         | Size         | Use it for                                                                    |
| -------------- | ------------ | ----------------------------------------------------------------------------- |
| `.json`        | full         | Lottie players on web, Android, iOS, Flutter and React Native                 |
| `.lottie`      | full         | dotLottie players, smallest download                                          |
| `_design.json` | full         | LottieFiles, Figma and After Effects import plugins (PNG pictures inside)     |
| `.mp4`         | full         | H.264 video, light and dark only, because MP4 cannot be transparent           |
| `.webm`        | full         | transparent video for Android, Chrome, Edge and Firefox. Not for iPhone       |
| `.avif`        | two thirds   | animated image, sharp and small. iOS 16.4, Android 12 or Chrome 85, or later  |
| `.webp`        | half         | animated image. iOS 14 or later, Android                                      |
| `.gif`         | half, 15 fps | email and chat. The transparent one has no soft shadow, a limit of the format |
| `.png`         | full         | still picture                                                                 |

Lottie files run at 30 fps. Frames 0 to 30 are the intro, 30 to 120 the loop, marked `intro` and `loop`. The other animated formats hold the loop only.

**Install guide** on the page has short steps and ready code for Web, React, KBZPay, Android and iOS.

The KBZPay mini app should use [`mini-app/`](mini-app): a small player that fits any screen, with an [example](mini-app/example.html).

## Folders

```
src/                 download page (React, TypeScript, Tailwind CSS, shadcn/ui)
public/files/        <animation>/<ratio>/momo_<animation>_<ratio>_<background>.<format>
public/assets/       logo and thumbnails
mini-app/            KBZPay mini app kit
tools/               asset tools
  pipeline/          artwork to Lottie, video and pictures (Python, Blender)
  pipeline/source/   original artwork
  checks/            tests for frames, exported files and downloads
.github/workflows/   checks every change and publishes the page
```

## Work on the page

Needs Node.js 22.2 or later.

```
npm install
npm run dev            # local preview
npm run build          # page in dist/
npm run build:offline  # dist/ that also works by double-clicking index.html
npm run lint
npm run format
```

Every push to `main` is checked and published to GitHub Pages. This needs **Settings → Pages → Source** set to **GitHub Actions** once.

To test the install guide, run this after a build. It follows the Web, React and KBZPay steps and checks that each one plays:

```
node tools/checks/check-guide.cjs overdue/1x1/dark
```

To walk every route between the page, the downloads and the guide with real clicks:

```
node tools/checks/check-navigation.cjs desktop
node tools/checks/check-navigation.cjs phone
```

The steps are in [`src/lib/guide.ts`](src/lib/guide.ts). Android and iOS steps are not covered by the test.

## Change an animation

Needs Python 3.12 or later, Blender 5 for video, and Edge or Chrome (set `BROWSER` if it is not found).

```
pip install -r tools/requirements.txt
mkdir -p build/masters

# Lottie files, and masters to render from
python tools/pipeline/export_lottie.py ready build/masters
python tools/pipeline/export_mini_app.py ready

# frames, for each of 16x9, 1x1 and 9x16
node tools/render-frames.cjs 16x9 ready
HARD=1 node tools/render-frames.cjs 16x9 ready
python tools/checks/check_frames.py build/frames/*

# video and pictures, then test them
bash tools/export-media.sh ready
python tools/checks/check_files.py build/frames ready 3x2 1x1 4x5 16x9 9x16

# click every download on the built page
npm run build
node tools/checks/check-downloads.cjs http ready/1x1/transparent

# or the same on the published page
node tools/checks/check-downloads.cjs https://sivacs23.github.io/mmf-animated-assets/ ready/1x1/transparent phone
```

Screen captures occasionally glitch, so always run `check_frames.py`. If it reports a set, render the bad frame again with `F=<number>`.

## Credits

Crafted by Design Team at CodeStax.Ai. The mini app player includes [lottie-web](https://github.com/airbnb/lottie-web) (MIT).
