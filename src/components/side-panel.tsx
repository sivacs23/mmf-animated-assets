import { useEffect, useRef, useState } from "react"
import { ArrowLeftIcon, BookOpenIcon } from "lucide-react"
import { DownloadList } from "@/components/download-list"
import { InstallGuide } from "@/components/install-guide"
import { GroundTabs } from "@/components/pickers"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useMediaQuery } from "@/hooks/use-media-query"
import { GROUNDS, ratioName, type Choice } from "@/lib/assets"
import type { Platform } from "@/lib/guide"
import { cn } from "@/lib/utils"

export type View = "download" | "guide"
/** The last step taken inside the open panel: downloads to guide, or back. Null when opened from the page. */
export type Move = "forward" | "back" | null
type Props = {
  open: boolean
  view: View
  onOpen: (o: boolean) => void
  moved: Move
  onMove: (m: "forward" | "back") => void
  choice: Choice
  onPick: (c: Partial<Choice>) => void
}

export function SidePanel({ open, view, moved, onOpen, onMove, choice, onPick }: Props) {
  const wide = useMediaQuery("(min-width: 1024px)")
  const guide = view === "guide"
  const cameFromDownloads = guide && moved === "forward"
  const [platform, setPlatform] = useState<Platform>("Web")
  const back = useRef<HTMLButtonElement>(null),
    toGuide = useRef<HTMLButtonElement>(null)

  // The button that was pressed is gone after a step, so hand the focus to its counterpart
  useEffect(() => {
    if (moved) (moved === "forward" ? back : toGuide).current?.focus({ preventScroll: true })
  }, [moved])

  return (
    <Sheet open={open} onOpenChange={onOpen} modal={!wide}>
      <SheetContent
        side={wide ? "right" : "bottom"}
        className="gap-0 outline-none *:data-[slot=sheet-close]:top-6 data-[side=bottom]:h-[88svh] data-[side=bottom]:rounded-t-2xl data-[side=right]:w-[27rem] data-[side=right]:shadow-none data-[side=right]:sm:max-w-none"
        tabIndex={-1}
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          const from = guide && !cameFromDownloads && document.getElementById("open-guide")
          const shown = from && from.offsetParent ? from : document.getElementById("open-downloads")
          shown?.focus()
        }}
        onInteractOutside={(e) => {
          if (wide) e.preventDefault()
        }}
      >
        <SheetHeader className="gap-3 p-5 pb-4">
          <div className="flex h-9 items-center gap-3">
            {cameFromDownloads && (
              <Button
                ref={back}
                variant="outline"
                size="icon-lg"
                aria-label="Back to downloads"
                title="Back to downloads"
                onClick={() => onMove("back")}
              >
                <ArrowLeftIcon />
              </Button>
            )}
            <SheetTitle className="text-lg font-semibold">{guide ? "Install guide" : "Download"}</SheetTitle>
          </div>
          <SheetDescription className="sr-only">
            {guide
              ? "Steps to add the selected animation to your app"
              : "Files for the selected animation, ratio and background"}
          </SheetDescription>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-sm text-muted-foreground">Selected</span>
            <Badge variant="secondary" className="h-7 px-2.5 text-sm tabular-nums">
              {ratioName(choice.ratio)}
            </Badge>
            <Badge variant="secondary" className="h-7 px-2.5 text-sm">
              {GROUNDS[choice.ground].name}
            </Badge>
          </div>
          {!wide && <GroundTabs value={choice.ground} onPick={(ground) => onPick({ ground })} />}
        </SheetHeader>
        <Separator />
        {/* key: each view starts at the top */}
        <ScrollArea key={view} className="min-h-0 flex-1 [&_[data-slot=scroll-area-viewport]>div]:block!">
          <div
            className={cn(
              "p-5",
              guide && "pb-[max(1.25rem,env(safe-area-inset-bottom))]",
              moved && "animate-in duration-200 fade-in motion-reduce:animate-none",
              moved === "forward" && "slide-in-from-right-6",
              moved === "back" && "slide-in-from-left-6",
            )}
          >
            {guide ? (
              <InstallGuide choice={choice} platform={platform} onPlatform={setPlatform} />
            ) : (
              <DownloadList choice={choice} onPick={onPick} />
            )}
          </div>
        </ScrollArea>
        {!guide && (
          <SheetFooter className="border-t p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <Button ref={toGuide} variant="outline" size="lg" className="h-11 w-full" onClick={() => onMove("forward")}>
              <BookOpenIcon data-icon="inline-start" /> Install guide
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  )
}
