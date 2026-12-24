import { STATES, baseName, type Choice } from "@/lib/assets"

export type Step = { title: string; text?: string; file?: "json" | "kit"; code?: (c: Choice) => string }
export type Guide = { steps: Step[]; note: string }

const intro = (c: Choice) => STATES[c.state].intro
const end = (c: Choice) => STATES[c.state].end

/** Install steps per platform. The Web, React and KBZPay code is run by tools/checks/check-guide.cjs. */
export const GUIDES = {
  Web: {
    steps: [
      { title: "Download the animation", file: "json" },
      { title: "Put it in the same folder as your page" },
      {
        title: "Paste this where it should appear",
        code: (c) => `<div id="momo"></div>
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
    momo.playSegments([[0, ${intro(c)}], [${intro(c)}, ${end(c)}]], true);
  });
</script>`,
      },
    ],
    note: "Open the page through a web server. Double-clicking the file will not load the animation.",
  },
  React: {
    steps: [
      { title: "Download the animation", file: "json" },
      { title: "Put it in your public folder" },
      { title: "Install the player", code: () => "npm install lottie-web" },
      {
        title: "Save this as Momo.jsx, then use <Momo />",
        code: (c) => `"use client"
import { useEffect, useRef } from "react"

export default function Momo() {
  const box = useRef(null)
  useEffect(() => {
    let momo, gone = false
    import("lottie-web/build/player/lottie_light").then(({ default: lottie }) => {
      if (gone) return
      momo = lottie.loadAnimation({
        container: box.current,
        renderer: "svg",
        autoplay: false,
        path: "/${baseName(c)}.json",
      })
      // intro once, then loop
      momo.addEventListener("DOMLoaded", () =>
        momo.playSegments([[0, ${intro(c)}], [${intro(c)}, ${end(c)}]], true))
    })
    return () => {
      gone = true
      momo?.destroy()
    }
  }, [])
  return <div ref={box} />
}`,
      },
    ],
    note: "Works with Vite and Next.js. If your app runs in a subfolder, add it to the start of path.",
  },
  KBZPay: {
    steps: [
      { title: "Download the mini app kit", file: "kit" },
      { title: "Unzip it into a folder named momo, next to your page" },
      {
        title: "Paste this where it should appear",
        code: (c) => `<div id="momo" style="width:100%;height:${STATES[c.state].kind === "object" ? 80 : 66}vw"></div>
<script src="momo/momo-player.js"></script>
<script>
  // plays the intro once, then loops
  var player = momo.mount(document.getElementById("momo"), {
    state: "${c.state}",
    base: "momo/"
  });
</script>`,
      },
    ],
    note: "The kit holds this one animation, is always transparent and fits any box size. For more animations, unzip their kits into the same folder and change state.",
  },
  Android: {
    steps: [
      { title: "Download the animation", file: "json" },
      { title: "Put it in app/src/main/assets" },
      {
        title: "Add the player to app/build.gradle.kts, then sync",
        code: () => `dependencies {
    implementation("com.airbnb.android:lottie-compose:6.7.1")
}`,
      },
      {
        title: "Add this, then use Momo() on your screen",
        code: (c) => `import androidx.compose.runtime.*
import com.airbnb.lottie.compose.*

@Composable
fun Momo() {
    val momo by rememberLottieComposition(
        LottieCompositionSpec.Asset("${baseName(c)}.json"))
    val player = rememberLottieAnimatable()

    // intro once, then loop
    LaunchedEffect(momo) {
        player.animate(momo, clipSpec = LottieClipSpec.Marker("intro"))
        player.animate(momo, clipSpec = LottieClipSpec.Marker("loop"),
            iterations = LottieConstants.IterateForever)
    }
    LottieAnimation(momo, { player.progress })
}`,
      },
    ],
    note: "For apps built with Jetpack Compose.",
  },
  iOS: {
    steps: [
      { title: "Download the animation", file: "json" },
      { title: "Drag it into Xcode and tick your app target" },
      {
        title: "Add the player",
        text: "In Xcode, choose File, Add Package Dependencies, and paste:",
        code: () => "https://github.com/airbnb/lottie-spm.git",
      },
      {
        title: "Add this to your view controller",
        code: (c) => `import Lottie
import UIKit

class MomoViewController: UIViewController {
    let momo = LottieAnimationView(name: "${baseName(c)}")

    override func viewDidLoad() {
        super.viewDidLoad()
        momo.frame = view.bounds
        momo.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        momo.contentMode = .scaleAspectFit
        view.addSubview(momo)
        // intro once, then loop
        momo.play(fromFrame: 0, toFrame: ${intro(c)}, loopMode: .playOnce) { [weak self] _ in
            self?.momo.play(fromFrame: ${intro(c)}, toFrame: ${end(c)}, loopMode: .loop)
        }
    }
}`,
      },
    ],
    note: "Needs iOS 15 or later.",
  },
} satisfies Record<string, Guide>
export type Platform = keyof typeof GUIDES
