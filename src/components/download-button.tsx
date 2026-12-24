import { useState } from "react"
import { DownloadIcon, LoaderCircleIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { formatSize, kitName, sizeOf, type Asset, type Choice, type State } from "@/lib/assets"
import { OFFLINE, saveOne } from "@/lib/download"

const FAILED = "The file did not load. Check that the files folder sits next to index.html, then try again."

export function DownloadButton({ asset: a, choice }: { asset: Asset; choice: Choice }) {
  const [busy, setBusy] = useState(false)
  async function saveOffline() {
    if (busy) return
    setBusy(true)
    try {
      await saveOne(choice, a)
      toast(`Downloaded ${a.file}`)
    } catch {
      toast.error(FAILED)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button variant="outline" size="lg" className="min-w-24 justify-between tabular-nums" asChild>
      <a
        href={`files/${a.path}`}
        download={a.file}
        aria-label={`Download ${a.name}, ${formatSize(a.bytes)}`}
        onClick={(e) => {
          if (OFFLINE) {
            e.preventDefault()
            saveOffline()
          }
        }}
      >
        {formatSize(a.bytes)} {busy ? <LoaderCircleIcon className="animate-spin" /> : <DownloadIcon />}
      </a>
    </Button>
  )
}

export function KitButton({ state }: { state: State }) {
  const kit = kitName(state),
    size = formatSize(sizeOf(kit))
  return (
    <Button variant="outline" size="lg" className="min-w-24 justify-between tabular-nums" asChild>
      <a href={`files/${kit}`} download={kit} aria-label={`Download mini app kit, ${size}`}>
        {size} <DownloadIcon />
      </a>
    </Button>
  )
}
