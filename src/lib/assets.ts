export const STATES = {
  ready: { name: "Ready", about: "Waves a chequered flag" },
  in_progress: { name: "In Progress", about: "Thumbs up beside a blue flag" },
  overdue: { name: "Overdue", about: "Worried, with a warning sign" },
  loan_completed: { name: "Loan Completed", about: "Jumps with a gold flag" },
} as const
export const RATIOS = {
  "3x2": [1620, 1080],
  "1x1": [1080, 1080],
  "4x5": [1080, 1350],
  "16x9": [1920, 1080],
  "9x16": [1080, 1920],
} as const
// Same colours as rig3d/export_colors.py
export const GROUNDS = {
  transparent: { name: "Transparent", color: null },
  light: { name: "Light", color: "#ffffff" },
  dark: { name: "Dark", color: "#161b26" },
} as const

export type State = keyof typeof STATES
export type Ratio = keyof typeof RATIOS
export type Ground = keyof typeof GROUNDS
export type Choice = { state: State; ratio: Ratio; ground: Ground }
export type Audience = "developers" | "designers"
export type Format = { end: string; name: string; about: string; for: Audience[] }

export const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[]
export const ratioName = (r: Ratio) => r.replace("x", ":")

const FORMATS: Format[] = [
  {
    end: ".json",
    name: "Lottie JSON",
    about: "Best for apps: web, Android, iOS, Flutter and React Native",
    for: ["developers"],
  },
  { end: ".lottie", name: "dotLottie", about: "Smallest file, for dotLottie players", for: ["developers"] },
  {
    end: ".mp4",
    name: "MP4 video",
    about: "Plays on every phone, slide deck and social app",
    for: ["designers", "developers"],
  },
  { end: ".gif", name: "GIF", about: "Email, chat and documents", for: ["designers"] },
  { end: ".png", name: "PNG image", about: "Still picture, full size", for: ["designers"] },
  {
    end: ".avif",
    name: "Animated AVIF",
    about: "Sharp and small. iOS 16.4 or later, Android 12 or Chrome 85",
    for: ["developers", "designers"],
  },
  {
    end: ".webp",
    name: "Animated WebP",
    about: "Works like an image. iOS 14 or later and Android",
    for: ["developers", "designers"],
  },
  {
    end: ".webm",
    name: "WebM video",
    about: "Android, Chrome, Edge and Firefox. Not for iPhone",
    for: ["developers", "designers"],
  },
  {
    end: "_design.json",
    name: "Lottie for design tools",
    about: "For LottieFiles, Figma and After Effects import plugins",
    for: ["designers"],
  },
]

declare global {
  interface Window {
    MOMO_FILES?: Record<string, number>
    MOMO_LOCAL?: Record<string, Record<string, string>>
    MOMO_DATA?: Record<string, Record<string, string>>
    momo?: { mount(el: HTMLElement, o: { state: string; url(f: string): string }): Player }
  }
}
export type Player = { play(): void; pause(): void; replay(): void; destroy(): void }

export const baseName = (c: Choice) => `momo_${c.state}_${c.ratio}_${c.ground}`
export const KIT = "momo_kbzpay_kit.zip"
export const sizeOf = (path: string) => window.MOMO_FILES?.[path] ?? 0
export type Asset = Format & { file: string; path: string; bytes: number }

/** Exactly the files that match the chosen animation, ratio and background. */
export function assetsFor(c: Choice): Asset[] {
  return FORMATS.map((f) => {
    const file = baseName(c) + f.end
    const path = `${c.state}/${c.ratio}/${file}`
    return { ...f, file, path, bytes: sizeOf(path) }
  }).filter((f) => f.bytes > 0)
}

export function formatSize(b: number) {
  return b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`
}

export const SNIPPETS = {
  Web: (c: Choice) => `<div id="momo"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie_light.min.js"></script>
<script>
  var momo = lottie.loadAnimation({
    container: document.getElementById("momo"),
    renderer: "svg",
    autoplay: false,
    path: "${baseName(c)}.json"
  });
  // intro once, then loop
  momo.addEventListener("DOMLoaded", function () {
    momo.playSegments([[0, 30], [30, 120]], true);
  });
</script>`,
  KBZPay: (c: Choice) => `<div id="momo" style="width:100%;height:66vw"></div>
<script src="momo-player.js"></script>
<script>
  // fits any box, plays the intro once, then loops
  var player = momo.mount(document.getElementById("momo"), {
    state: "${c.state}",
    base: ""   // folder with the kit files, e.g. "momo/"
  });
</script>`,
  Android: (c: Choice) => `// app/src/main/assets/${baseName(c)}.json
// implementation("com.airbnb.android:lottie-compose:<version>")
val momo by rememberLottieComposition(
    LottieCompositionSpec.Asset("${baseName(c)}.json"))
val player = rememberLottieAnimatable()

LaunchedEffect(momo) {
    player.animate(momo, clipSpec = LottieClipSpec.Marker("intro"))
    player.animate(momo, clipSpec = LottieClipSpec.Marker("loop"),
        iterations = LottieConstants.IterateForever)
}
LottieAnimation(momo, { player.progress })`,
  iOS: (c: Choice) => `// Add ${baseName(c)}.json to the app target
import Lottie

let momo = LottieAnimationView(name: "${baseName(c)}")
momo.contentMode = .scaleAspectFit
momo.play(fromFrame: 0, toFrame: 30, loopMode: .playOnce) { _ in
    momo.play(fromFrame: 30, toFrame: 120, loopMode: .loop)
}`,
} as const
export type Platform = keyof typeof SNIPPETS
