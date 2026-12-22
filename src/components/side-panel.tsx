import { DownloadList } from "@/components/download-list"
import { InstallGuide } from "@/components/install-guide"
import { GroundTabs } from "@/components/pickers"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useMediaQuery } from "@/hooks/use-media-query"
import { GROUNDS, STATES, ratioName, type Choice } from "@/lib/assets"

export type View = "download" | "guide"
type Props = {
  open: boolean
  view: View
  onOpen: (o: boolean) => void
  onView: (v: View) => void
  choice: Choice
  onPick: (c: Partial<Choice>) => void
}

export function SidePanel({ open, view, onOpen, onView, choice, onPick }: Props) {
  const wide = useMediaQuery("(min-width: 1024px)")
  const guide = view === "guide"
  return (
    <Sheet open={open} onOpenChange={onOpen} modal={!wide}>
      <SheetContent
        side={wide ? "right" : "bottom"}
        className="gap-0 outline-none data-[side=bottom]:h-[88svh] data-[side=bottom]:rounded-t-2xl data-[side=right]:w-[27rem] data-[side=right]:shadow-none data-[side=right]:sm:max-w-none"
        tabIndex={-1}
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          const from = guide && document.getElementById("open-guide")
          const shown = from && from.offsetParent ? from : document.getElementById("open-downloads")
          shown?.focus()
        }}
        onInteractOutside={(e) => {
          if (wide) e.preventDefault()
        }}
      >
        <SheetHeader className="gap-3 p-5 pb-4">
          <SheetTitle className="text-lg font-semibold">{guide ? "Install guide" : "Download"}</SheetTitle>
          <SheetDescription className="sr-only">
            {guide
              ? "Steps to add the selected animation to your app"
              : "Files for the selected animation, ratio and background"}
          </SheetDescription>
          <div className="flex flex-wrap gap-1.5" aria-label="Your selection">
            <Badge variant="secondary" className="h-7 px-2.5 text-sm">
              {STATES[choice.state].name}
            </Badge>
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
          <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            {guide ? (
              <InstallGuide choice={choice} />
            ) : (
              <DownloadList choice={choice} onPick={onPick} onGuide={() => onView("guide")} />
            )}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  )
}
