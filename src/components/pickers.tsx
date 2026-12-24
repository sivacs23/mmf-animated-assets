import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { GROUNDS, RATIOS, keys, ratioName, type Ground, type Ratio } from "@/lib/assets"
import { cn } from "@/lib/utils"

const CAPSULE = "rounded-full border bg-background p-1 shadow-xs group-data-horizontal/tabs:h-11"
const PILL =
  "rounded-full text-sm data-active:bg-foreground data-active:text-background data-active:hover:text-background"

export function RatioTabs({
  ratios,
  value,
  onPick,
  className,
}: {
  ratios: readonly Ratio[]
  value: Ratio
  onPick: (r: Ratio) => void
  className?: string
}) {
  return (
    <Tabs value={value} onValueChange={(v) => onPick(v as Ratio)} className={className}>
      <TabsList aria-label="Image ratio" className={CAPSULE}>
        {ratios.map((r) => {
          const [w, h] = RATIOS[r],
            k = 14 / Math.max(w, h)
          return (
            <TabsTrigger key={r} value={r} className={cn(PILL, "gap-2 px-3.5 tabular-nums sm:px-4")}>
              <span
                aria-hidden
                className="hidden rounded-[2px] border-[1.5px] border-current sm:block"
                style={{ width: w * k, height: h * k }}
              />
              {ratioName(r)}
            </TabsTrigger>
          )
        })}
      </TabsList>
    </Tabs>
  )
}

const SWATCH: Record<Ground, string> = { transparent: "checker-sm", light: "bg-white", dark: "bg-[#161b26]" }

/** compact: on narrow phones the swatches give way so the row fits */
export function GroundTabs({
  value,
  onPick,
  compact,
}: {
  value: Ground
  onPick: (g: Ground) => void
  compact?: boolean
}) {
  return (
    <Tabs value={value} onValueChange={(v) => onPick(v as Ground)}>
      <TabsList aria-label="Background" className={cn(CAPSULE, "w-full")}>
        {keys(GROUNDS).map((g) => (
          <TabsTrigger key={g} value={g} className={cn(PILL, "gap-2 px-2.5 sm:px-4")}>
            <span
              aria-hidden
              className={cn(
                "size-4 rounded-full border border-zinc-400",
                SWATCH[g],
                compact && "hidden min-[27rem]:block",
              )}
            />
            {GROUNDS[g].name}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
