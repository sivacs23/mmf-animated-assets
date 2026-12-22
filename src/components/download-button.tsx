import { useState } from "react"
import { DownloadIcon, LoaderCircleIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { KIT, formatSize, sizeOf, type Asset, type Choice } from "@/lib/assets"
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

export function KitButton() {
  const size = formatSize(sizeOf(KIT))
  return (
    <Button variant="outline" size="lg" className="min-w-24 justify-between tabular-nums" asChild>
      <a href={`files/${KIT}`} download={KIT} aria-label={`Download mini app kit, ${size}`}>
        {size} <DownloadIcon />
      </a>
    </Button>
  )
}
