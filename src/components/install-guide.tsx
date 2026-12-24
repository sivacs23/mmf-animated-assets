import { useState } from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { toast } from "sonner"
import { DownloadButton, KitButton } from "@/components/download-button"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { assetsFor, keys, type Choice } from "@/lib/assets"
import { GUIDES, type Guide, type Platform } from "@/lib/guide"

type Props = { choice: Choice; platform: Platform; onPlatform: (p: Platform) => void }

export function InstallGuide({ choice, platform, onPlatform }: Props) {
  const json = assetsFor(choice).find((a) => a.end === ".json")
  return (
    <Tabs value={platform} onValueChange={(p) => onPlatform(p as Platform)} className="gap-5">
      <TabsList className="w-full group-data-horizontal/tabs:h-10">
        {keys(GUIDES).map((p) => (
          <TabsTrigger key={p} value={p} className="px-1">
            {p}
          </TabsTrigger>
        ))}
      </TabsList>
      {keys(GUIDES).map((p) => {
        const { steps, note }: Guide = GUIDES[p]
        return (
          <TabsContent key={p} value={p} className="flex min-w-0 flex-col gap-5">
            <ol className="flex flex-col gap-5">
              {steps.map((s, i) => (
                <li key={s.title} className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5">
                  <span
                    aria-hidden
                    className="grid size-6 place-items-center rounded-full bg-foreground text-xs font-semibold text-background tabular-nums"
                  >
                    {i + 1}
                  </span>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm leading-6 font-semibold">{s.title}</h3>
                    {s.file === "json" && json && <DownloadButton asset={json} choice={choice} />}
                    {s.file === "kit" && <KitButton state={choice.state} />}
                  </div>
                  {s.text && <p className="col-start-2 text-sm text-muted-foreground">{s.text}</p>}
                  {s.code && <Code text={s.code(choice)} label={s.title} />}
                </li>
              ))}
            </ol>
            <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">{note}</p>
          </TabsContent>
        )
      })}
    </Tabs>
  )
}

function Code({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  const oneLine = !text.includes("\n")
  async function copy() {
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
  const button = (
    <Button variant="ghost" size="sm" onClick={copy} aria-label={`Copy code: ${label}`}>
      {copied ? <CheckIcon /> : <CopyIcon />}
      {copied ? "Copied" : "Copy"}
    </Button>
  )
  return (
    <div
      className={
        oneLine
          ? "col-start-2 flex items-center rounded-lg border bg-muted pr-1"
          : "col-start-2 rounded-lg border bg-muted"
      }
    >
      {!oneLine && <div className="flex justify-end border-b p-1">{button}</div>}
      <pre tabIndex={0} className="min-w-0 flex-1 overflow-x-auto p-3 text-xs">
        <code>{text}</code>
      </pre>
      {oneLine && button}
    </div>
  )
}
