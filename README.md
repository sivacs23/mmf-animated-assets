# MoMo Finance animated assets

Animations for the MoMo Finance loan app, and a page to preview and download them.

**Download page:** https://sivacs23.github.io/mmf-animated-assets/

The page is ordered by scenario, so start from what the customer sees:

| Scenario         | Objects                                                                                                               | Character                                   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Loan application | Application submitted, In Review, Needs correction, Preparing offer, Offer ready, Rejected, Cancelled, Eligible again |                                             |
| Loan amount      | Processing, Disbursed, Error                                                                                          |                                             |
| Loan status      |                                                                                                                       | Ready, In Progress, Overdue, Loan Completed |
| Payment          | Checking payment, Processing payment, Processing reverse                                                              |                                             |

The character comes in five ratios (3:2, 1:1, 4:5, 16:9, 9:16), objects in 1:1. Everything comes on three backgrounds: transparent, light and dark. Links can point to one selection, for example `#overdue/1x1/dark` or `#checking_payment`.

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

Lottie files play an intro once and then loop. Both parts are marked in the file as `intro` and `loop`.

|           | Speed  | Intro       | Loop          | MP4, WebM, GIF             | AVIF, WebP  |
| --------- | ------ | ----------- | ------------- | -------------------------- | ----------- |
| Character | 30 fps | frame 0–30  | frame 30–120  | loop                       | loop        |
| Objects   | 60 fps | frame 0–180 | frame 180–360 | whole story, then restarts | whole story |

Lottie files of objects also have an `outro` (frame 360–420) that leads back to the start. Leave it out in apps.

**Install guide** on the page has short steps and ready code for Web, React, KBZPay, Android and iOS.

The KBZPay mini app should use the kits from the install guide, one zip of 0.3 to 0.7 MB per animation: a small player that fits any screen, a working example and the animation. Unzip more kits into the same folder to use more animations. Their source is [`mini-app/`](mini-app).

## Folders

```
src/                 download page (React, TypeScript, Tailwind CSS, shadcn/ui)
public/files/        <animation>/<ratio>/momo_<animation>_<ratio>_<background>.<format>
public/assets/       logo and thumbnails
mini-app/            player, example and animations for the KBZPay mini app kits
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

Names, scenarios and descriptions are in [`src/lib/assets.ts`](src/lib/assets.ts). The steps are in [`src/lib/guide.ts`](src/lib/guide.ts). Android and iOS steps are not covered by the test.

## Add object animations

Put one folder per animation, with its exported files and `app/`, in one folder and run:

```
python tools/add-objects.py <folder>
```

Then list them in `src/lib/assets.ts`. The build stops if the list and the files do not agree.

## Change a character animation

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
