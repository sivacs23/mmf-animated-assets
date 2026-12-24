import { useEffect, useRef, useState } from "react"
import { PauseIcon, PlayIcon, RotateCcwIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { GROUNDS, RATIOS, STATES, type Choice, type Player } from "@/lib/assets"
import { cn } from "@/lib/utils"

// Pictures and motion load one animation at a time, from a script, so the preview also works without a server.
function previewData(state: string) {
  return new Promise<Record<string, string>>((done) => {
    const all = (window.MOMO_DATA ??= {})
    if (all[state]) return done(all[state])
    const s = document.createElement("script")
    s.src = `assets/preview_${state}.js?v=${ASSETS_VERSION}`
    s.onload = () => done(all[state] ?? {})
    s.onerror = () => done({})
    document.head.appendChild(s)
  })
}

export function Stage({ choice, children }: { choice: Choice; children: React.ReactNode }) {
  const area = useRef<HTMLDivElement>(null),
    box = useRef<HTMLDivElement>(null),
    player = useRef<Player | null>(null)
  const [fit, setFit] = useState({ w: 0, h: 0 })
  const [paused, setPaused] = useState(false)
  const held = useRef(false)
  const [w, h] = RATIOS[choice.ratio],
    k = Math.min(fit.w / w, fit.h / h)

  useEffect(() => {
    const o = new ResizeObserver(([e]) => setFit({ w: e.contentRect.width, h: e.contentRect.height }))
    o.observe(area.current!)
    return () => o.disconnect()
  }, [])
  useEffect(() => {
    let live = true
    let mine: Player | undefined
    const host = box.current!
    previewData(choice.state).then((d) => {
      if (!live || !window.momo) return
      mine = player.current = window.momo.mount(host, {
        state: choice.state,
        url: (f) => d[f] ?? `assets/${f}?v=${ASSETS_VERSION}`,
      })
      if (held.current) mine.pause()
    })
    return () => {
      live = false
      mine?.destroy()
      player.current = null
      host.innerHTML = ""
    }
  }, [choice.state])

  const hold = (on: boolean) => {
    held.current = on
    setPaused(on)
    if (on) player.current?.pause()
    else player.current?.play()
  }
  return (
    <>
      <div className="min-h-0 flex-1 p-4 md:px-6 md:py-5">
        <div ref={area} className="grid size-full place-items-center overflow-hidden">
          <div
            className={cn(
              "overflow-hidden rounded-xl shadow-sm ring-1 ring-black/5",
              choice.ground === "transparent" && "checker",
            )}
            style={{
              width: Math.floor(w * k),
              height: Math.floor(h * k),
              backgroundColor: GROUNDS[choice.ground].color ?? undefined,
            }}
          >
            {/* Laid out at the real pixel size and scaled down, so the framing is exactly that of the downloaded file */}
            <div
              ref={box}
              role="img"
              aria-label={`${STATES[choice.state].name}: ${STATES[choice.state].shows}`}
              className="origin-top-left"
              style={{ width: w, height: h, transform: `scale(${k})` }}
            />
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center gap-2 px-4 pb-4 md:gap-3 md:px-6">
        <span className="hidden text-sm font-medium text-muted-foreground @min-[36rem]:block" aria-hidden>
          Background
        </span>
        {children}
        <div className="flex gap-2">
          <IconButton label={paused ? "Play" : "Pause"} onClick={() => hold(!paused)}>
            {paused ? <PlayIcon /> : <PauseIcon />}
          </IconButton>
          <IconButton
            label="Replay from the start"
            onClick={() => {
              held.current = false
              setPaused(false)
              player.current?.replay()
            }}
          >
            <RotateCcwIcon />
          </IconButton>
        </div>
      </div>
    </>
  )
}

function IconButton({ label, children, onClick }: { label: string; children: React.ReactNode; onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size="icon-lg"
          className="size-11 rounded-full shadow-xs"
          aria-label={label}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
