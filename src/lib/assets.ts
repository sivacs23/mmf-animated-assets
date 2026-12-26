// Characters were made at 30 fps in five ratios, objects at 60 fps in 1:1. intro and end are frame numbers: 0 to intro plays once, intro to end loops.
const CHARACTER = {
  kind: "character",
  ratios: ["3x2", "1x1", "4x5", "16x9", "9x16"],
  fps: 30,
  intro: 30,
  end: 120,
} as const
const OBJECT = { kind: "object", ratios: ["1x1"], fps: 60, intro: 180, end: 360 } as const

/** name: menu and title. use: when to show it. shows: what is in the picture, read out by screen readers. */
export const STATES = {
  application_submitted: {
    ...OBJECT,
    name: "Application submitted",
    use: "The application has been sent",
    shows: "A paper plane flies out of a folder with a ticked form",
  },
  loan_application_in_review: {
    ...OBJECT,
    name: "In Review",
    use: "The bank is checking the files",
    shows: "A magnifying glass with a bank in its lens moves over a stack of files",
  },
  loan_application_needs_correction: {
    ...OBJECT,
    name: "Needs correction",
    use: "Something needs to be fixed",
    shows: "A form with one empty box and a warning sign",
  },
  loan_application_preparing_offer: {
    ...OBJECT,
    name: "Preparing offer",
    use: "The bank is writing the offer",
    shows: "Two arrows turn in front of an offer that is being written",
  },
  loan_application_offer_ready: {
    ...OBJECT,
    name: "Offer ready",
    use: "The offer can be opened",
    shows: "An offer in a folder with a green tick and stars",
  },
  rejected: {
    ...OBJECT,
    name: "Rejected",
    use: "The bank said no",
    shows: "A sad face and a warning sign in a magnifying glass over a loan document",
  },
  cancelled: {
    ...OBJECT,
    name: "Cancelled",
    use: "The application was cancelled",
    shows: "A sad face and a red cross in front of a loan document",
  },
  eligible_again: {
    ...OBJECT,
    name: "Eligible again",
    use: "The customer can apply again",
    shows: "A laughing face and a thumbs up in front of a loan document",
  },
  loan_amount_processing: {
    ...OBJECT,
    name: "Processing",
    use: "The loan money is on its way",
    shows: "An arrow swings from two stacks of notes to a wallet and an hourglass runs",
  },
  loan_amount_disbursed: {
    ...OBJECT,
    name: "Disbursed",
    use: "The loan money is in the wallet",
    shows: "Two stacks of notes grow in front of a wallet with a green tick",
  },
  loan_amount_error: {
    ...OBJECT,
    name: "Error",
    use: "The loan money did not arrive",
    shows: "An arrow bounces off a wallet beside a warning sign",
  },
  ready: { ...CHARACTER, name: "Ready", use: "Everything is ready to start", shows: "Momo waves a chequered flag" },
  in_progress: {
    ...CHARACTER,
    name: "In Progress",
    use: "The loan is running",
    shows: "Momo gives a thumbs up beside a blue flag",
  },
  overdue: {
    ...CHARACTER,
    name: "Overdue",
    use: "A payment is late",
    shows: "Momo looks worried beside a warning sign",
  },
  loan_completed: {
    ...CHARACTER,
    name: "Loan Completed",
    use: "The loan is fully paid",
    shows: "Momo jumps with a gold flag",
  },
  checking_payment: {
    ...OBJECT,
    name: "Checking payment",
    use: "Looking for the payment",
    shows: "A magnifying glass moves between a wallet and a bank",
  },
  processing_payment: {
    ...OBJECT,
    name: "Processing payment",
    use: "The money is on its way to the bank",
    shows: "Two arrows turn between a wallet and a bank",
  },
  processing_reverse: {
    ...OBJECT,
    name: "Processing reverse",
    use: "The money is on its way back",
    shows: "An arrow swings from a bank back to a wallet",
  },
} as const

export type State = keyof typeof STATES
/** The menu: one heading per scenario, in the order a customer meets them. */
export const SCENARIOS: { name: string; states: State[] }[] = [
  {
    name: "Loan application",
    states: [
      "application_submitted",
      "loan_application_in_review",
      "loan_application_needs_correction",
      "loan_application_preparing_offer",
      "loan_application_offer_ready",
      "rejected",
      "cancelled",
      "eligible_again",
    ],
  },
  { name: "Loan amount", states: ["loan_amount_processing", "loan_amount_disbursed", "loan_amount_error"] },
  { name: "Loan status", states: ["ready", "in_progress", "overdue", "loan_completed"] },
  { name: "Payment", states: ["checking_payment", "processing_payment", "processing_reverse"] },
]
export const scenarioOf = (s: State) => SCENARIOS.find((g) => g.states.includes(s))!.name
export type Kind = (typeof STATES)[State]["kind"]

export const RATIOS = {
  "3x2": [1620, 1080],
  "1x1": [1080, 1080],
  "4x5": [1080, 1350],
  "16x9": [1920, 1080],
  "9x16": [1080, 1920],
} as const
// Same colours as tools/pipeline/export_colors.py
export const GROUNDS = {
  transparent: { name: "Transparent", color: null },
  light: { name: "Light", color: "#ffffff" },
  dark: { name: "Dark", color: "#161b26" },
} as const

export type Ratio = keyof typeof RATIOS
export type Ground = keyof typeof GROUNDS
export type Choice = { state: State; ratio: Ratio; ground: Ground }
export type Audience = "developers" | "designers"
export type Format = { end: string; name: string; about: string; for: Audience[] }

export const ratiosOf = (s: State): readonly Ratio[] => STATES[s].ratios
/** Objects come in 1:1 only. The wanted ratio is kept, so it is back when a character is chosen again. */
export const settle = (c: Choice): Choice =>
  ratiosOf(c.state).includes(c.ratio) ? c : { ...c, ratio: ratiosOf(c.state)[0] }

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
export const kitName = (s: State) => `momo_kbzpay_${s}.zip`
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
