import { useState } from "react"
import {
  CheckIcon,
  CodeXmlIcon,
  CopyIcon,
  DownloadIcon,
  FileImageIcon,
  FileVideoIcon,
  ImagePlayIcon,
  LoaderCircleIcon,
  PackageIcon,
  PenToolIcon,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { GroundTabs } from "@/components/pickers"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useMediaQuery } from "@/hooks/use-media-query"
import {
  GROUNDS,
  KIT,
  SNIPPETS,
  STATES,
  assetsFor,
  baseName,
  formatSize,
  keys,
  ratioName,
  sizeOf,
  type Asset,
  type Audience,
  type Choice,
  type Platform,
} from "@/lib/assets"
import { OFFLINE, saveAll, saveOne } from "@/lib/download"
import { cn } from "@/lib/utils"

const ICONS: Record<string, LucideIcon> = {
  ".json": CodeXmlIcon,
  ".lottie": PackageIcon,
  ".mp4": FileVideoIcon,
  ".webm": FileVideoIcon,
  ".png": FileImageIcon,
  "_design.json": PenToolIcon,
}
const FAILED = "The file did not load. Check that the files folder sits next to index.html, then try again."

type Props = { open: boolean; onOpen: (o: boolean) => void; choice: Choice; onPick: (c: Partial<Choice>) => void }

export function DownloadPanel({ open, onOpen, choice, onPick }: Props) {
  const wide = useMediaQuery("(min-width: 1024px)")
  const [busy, setBusy] = useState("")
  const all = assetsFor(choice),
    total = all.reduce((n, a) => n + a.bytes, 0)

  async function run(id: string, job: () => Promise<void>) {
    if (busy) return
    setBusy(id)
    try {
      await job()
      toast(`Downloaded ${id}`)
    } catch {
      toast.error(FAILED)
    } finally {
      setBusy("")
    }
  }
  const list = (who: Audience) => (
    <TabsContent value={who} className="flex flex-col gap-3">
      <ItemGroup className="gap-2">
        {all
          .filter((a) => a.for.includes(who))
          .map((a) => (
            <FileRow key={a.end} asset={a} choice={choice} busy={busy === a.file} run={run} />
          ))}
      </ItemGroup>
      {choice.ground === "transparent" && (
        <Item variant="muted" className="flex-nowrap">
          <ItemContent>
            <ItemDescription className="line-clamp-none">
              MP4 cannot be transparent. Choose a background to get it.
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button variant="outline" size="sm" onClick={() => onPick({ ground: "light" })}>
              Light
            </Button>
            <Button variant="outline" size="sm" onClick={() => onPick({ ground: "dark" })}>
              Dark
            </Button>
          </ItemActions>
        </Item>
      )}
    </TabsContent>
  )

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
          document.getElementById("open-downloads")?.focus()
        }}
        onInteractOutside={(e) => {
          if (wide) e.preventDefault()
        }}
      >
        <SheetHeader className="gap-3 p-5 pb-4">
          <SheetTitle className="text-lg font-semibold">Download</SheetTitle>
          <SheetDescription className="sr-only">
            Files for the selected animation, ratio and background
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
        <ScrollArea className="min-h-0 flex-1 [&_[data-slot=scroll-area-viewport]>div]:block!">
          <Tabs defaultValue="developers" className="gap-4 p-5">
            <TabsList className="w-full group-data-horizontal/tabs:h-10">
              <TabsTrigger value="developers">Developers</TabsTrigger>
              <TabsTrigger value="designers">Designers</TabsTrigger>
            </TabsList>
            {list("developers")}
            {list("designers")}
            <TabsContent value="developers">
              <CodeBlock choice={choice} />
            </TabsContent>
          </Tabs>
        </ScrollArea>
        <Separator />
        <SheetFooter className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <Button
            size="lg"
            className="h-11 w-full text-base"
            disabled={!!busy || !all.length}
            onClick={() => run(`${baseName(choice)}.zip`, () => saveAll(choice, all))}
          >
            {busy.endsWith(".zip") ? <LoaderCircleIcon className="animate-spin" /> : <DownloadIcon />}
            Download all {all.length} files ({formatSize(total)})
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function FileRow({
  asset: a,
  choice,
  busy,
  run,
}: {
  asset: Asset
  choice: Choice
  busy: boolean
  run: (id: string, job: () => Promise<void>) => void
}) {
  const Icon = ICONS[a.end] ?? ImagePlayIcon
  return (
    <Item role="listitem" variant="outline" className="flex-nowrap">
      <ItemMedia variant="icon" className="size-9 rounded-md bg-muted">
        <Icon />
      </ItemMedia>
      <ItemContent className="min-w-0 gap-0.5">
        <ItemTitle className="font-semibold">{a.name}</ItemTitle>
        <ItemDescription className="text-xs">{a.about}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button variant="outline" size="lg" className="min-w-24 justify-between tabular-nums" asChild>
          <a
            href={`files/${a.path}`}
            download={a.file}
            aria-label={`Download ${a.name}, ${formatSize(a.bytes)}`}
            onClick={(e) => {
              if (OFFLINE) {
                e.preventDefault()
                run(a.file, () => saveOne(choice, a))
              }
            }}
          >
            {formatSize(a.bytes)} {busy ? <LoaderCircleIcon className="animate-spin" /> : <DownloadIcon />}
          </a>
        </Button>
      </ItemActions>
    </Item>
  )
}

function CodeBlock({ choice }: { choice: Choice }) {
  const [on, setOn] = useState<Platform>("Web"),
    [copied, setCopied] = useState(false),
    kit = sizeOf(KIT)
  async function copy() {
    const text = SNIPPETS[on](choice)
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const t = document.createElement("textarea")
      t.value = text
      t.style.cssText = "position:fixed;opacity:0"
      document.querySelector("[data-slot=sheet-content]")!.appendChild(t)
      t.select()
      const ok = document.execCommand("copy")
      t.remove()
      if (!ok) return void toast.error("Copying is blocked here. Select the code and press Ctrl or Cmd + C.")
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }
  return (
    <section className="mt-1 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Add it to your app</h2>
        <Button variant="ghost" size="lg" onClick={copy}>
          {copied ? <CheckIcon /> : <CopyIcon />}
          {copied ? "Copied" : "Copy code"}
        </Button>
      </div>
      <Tabs value={on} onValueChange={(v) => setOn(v as Platform)} className="gap-3">
        <TabsList className="w-full group-data-horizontal/tabs:h-10">
          {keys(SNIPPETS).map((p) => (
            <TabsTrigger key={p} value={p}>
              {p}
            </TabsTrigger>
          ))}
        </TabsList>
        {keys(SNIPPETS).map((p) => (
          <TabsContent key={p} value={p} className="flex min-w-0 flex-col gap-3">
            {p === "KBZPay" && kit > 0 && (
              <Item variant="outline" className="flex-nowrap">
                <ItemMedia variant="icon" className="size-9 rounded-md bg-muted">
                  <PackageIcon />
                </ItemMedia>
                <ItemContent className="min-w-0 gap-0.5">
                  <ItemTitle className="font-semibold">Mini app kit</ItemTitle>
                  <ItemDescription className="text-xs">
                    All four animations with a player that fits any screen
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button variant="outline" size="lg" className="min-w-24 justify-between tabular-nums" asChild>
                    <a href={`files/${KIT}`} download={KIT} aria-label={`Download mini app kit, ${formatSize(kit)}`}>
                      {formatSize(kit)} <DownloadIcon />
                    </a>
                  </Button>
                </ItemActions>
              </Item>
            )}
            <pre tabIndex={0} className={cn("overflow-x-auto rounded-lg border bg-muted p-3 text-xs")}>
              <code>{SNIPPETS[p](choice)}</code>
            </pre>
          </TabsContent>
        ))}
      </Tabs>
    </section>
  )
}
