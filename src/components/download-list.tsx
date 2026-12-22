import {
  BookOpenIcon,
  CodeXmlIcon,
  FileImageIcon,
  FileVideoIcon,
  ImagePlayIcon,
  PackageIcon,
  PenToolIcon,
  type LucideIcon,
} from "lucide-react"
import { DownloadButton } from "@/components/download-button"
import { Button } from "@/components/ui/button"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { assetsFor, type Audience, type Choice } from "@/lib/assets"

const ICONS: Record<string, LucideIcon> = {
  ".json": CodeXmlIcon,
  ".lottie": PackageIcon,
  ".mp4": FileVideoIcon,
  ".webm": FileVideoIcon,
  ".png": FileImageIcon,
  "_design.json": PenToolIcon,
}

type Props = {
  choice: Choice
  onPick: (c: Partial<Choice>) => void
  onGuide: () => void
  guideRef: React.Ref<HTMLButtonElement>
}

export function DownloadList({ choice, onPick, onGuide, guideRef }: Props) {
  const list = (who: Audience) => (
    <ItemGroup className="gap-2">
      {assetsFor(choice)
        .filter((a) => a.for.includes(who))
        .map((a) => {
          const Icon = ICONS[a.end] ?? ImagePlayIcon
          return (
            <Item key={a.end} role="listitem" variant="outline" className="flex-nowrap">
              <ItemMedia variant="icon" className="size-9 rounded-md bg-muted">
                <Icon />
              </ItemMedia>
              <ItemContent className="min-w-0 gap-0.5">
                <ItemTitle className="font-semibold">{a.name}</ItemTitle>
                <ItemDescription className="text-xs">{a.about}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <DownloadButton asset={a} choice={choice} />
              </ItemActions>
            </Item>
          )
        })}
    </ItemGroup>
  )
  const noVideo = choice.ground === "transparent" && (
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
  )
  return (
    <Tabs defaultValue="developers" className="gap-4">
      <TabsList className="w-full group-data-horizontal/tabs:h-10">
        <TabsTrigger value="developers">Developers</TabsTrigger>
        <TabsTrigger value="designers">Designers</TabsTrigger>
      </TabsList>
      <TabsContent value="developers" className="flex flex-col gap-3">
        <Button ref={guideRef} variant="outline" size="lg" className="h-11 w-full" onClick={onGuide}>
          <BookOpenIcon data-icon="inline-start" /> Install guide
        </Button>
        {list("developers")}
        {noVideo}
      </TabsContent>
      <TabsContent value="designers" className="flex flex-col gap-3">
        {list("designers")}
        {noVideo}
      </TabsContent>
    </Tabs>
  )
}
