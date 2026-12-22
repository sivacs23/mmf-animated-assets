import { useCallback, useEffect, useState } from "react"
import { DownloadIcon } from "lucide-react"
import { AppSidebar } from "@/components/app-sidebar"
import { DownloadPanel } from "@/components/download-panel"
import { GroundTabs, RatioTabs } from "@/components/pickers"
import { Stage } from "@/components/stage"
import { Button } from "@/components/ui/button"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { GROUNDS, RATIOS, STATES, type Choice, type Ground, type Ratio, type State } from "@/lib/assets"
import { cn } from "@/lib/utils"

const START: Choice = { state: "ready", ratio: "16x9", ground: "transparent" }

// Links look like index.html#overdue/1x1/dark
function fromLink(old: Choice): Choice {
  const [s, r, g] = location.hash.slice(1).split("/")
  return {
    state: s in STATES ? (s as State) : old.state,
    ratio: r in RATIOS ? (r as Ratio) : old.ratio,
    ground: g in GROUNDS ? (g as Ground) : old.ground,
  }
}

export default function App() {
  const [choice, setChoice] = useState(() => fromLink(START))
  const [open, setOpen] = useState(false)
  const pick = useCallback((part: Partial<Choice>) => setChoice((c) => ({ ...c, ...part })), [])

  useEffect(() => {
    try {
      history.replaceState(null, "", `#${choice.state}/${choice.ratio}/${choice.ground}`)
    } catch {
      /* some file viewers block this */
    }
  }, [choice])
  useEffect(() => {
    const go = () => setChoice(fromLink)
    addEventListener("hashchange", go)
    return () => removeEventListener("hashchange", go)
  }, [])

  const [w, h] = RATIOS[choice.ratio]
  return (
    <TooltipProvider>
      <SidebarProvider style={{ "--sidebar-width": "17.5rem" } as React.CSSProperties}>
        <AppSidebar state={choice.state} onPick={(state) => pick({ state })} />
        <SidebarInset
          className={cn(
            "@container h-svh min-w-0 overflow-hidden bg-canvas transition-[padding] duration-200",
            open && "lg:pr-[27rem]",
          )}
        >
          <header className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 px-4 pt-4 md:px-6 md:pt-5 @min-[54rem]:grid-cols-[1fr_auto_1fr]">
            <div className="flex min-w-0 items-center gap-3">
              <SidebarTrigger className="size-10 bg-background md:hidden" variant="outline" />
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold md:text-xl">{STATES[choice.state].name}</h1>
                <p className="truncate text-sm text-muted-foreground tabular-nums">
                  {w} × {h} px, 30 fps
                </p>
              </div>
            </div>
            <Button
              size="lg"
              className={cn("h-10 px-4 @min-[54rem]:order-3 @min-[54rem]:justify-self-end", open && "lg:invisible")}
              id="open-downloads"
              aria-expanded={open}
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
            >
              <DownloadIcon data-icon="inline-start" /> Download
            </Button>
            <RatioTabs
              className="col-span-2 justify-self-center @min-[54rem]:order-2 @min-[54rem]:col-span-1"
              value={choice.ratio}
              onPick={(ratio) => pick({ ratio })}
            />
          </header>
          <Stage choice={choice}>
            <GroundTabs compact value={choice.ground} onPick={(ground) => pick({ ground })} />
          </Stage>
          <footer className="px-4 pb-4 text-center text-xs text-muted-foreground">
            MoMo Finance Assets | Crafted by Design Team at CodeStax.Ai
          </footer>
        </SidebarInset>
        <DownloadPanel open={open} onOpen={setOpen} choice={choice} onPick={pick} />
      </SidebarProvider>
      <Toaster theme="light" position="bottom-center" />
    </TooltipProvider>
  )
}
