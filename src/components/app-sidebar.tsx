import { useState } from "react"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SCENARIOS, STATES, type Kind, type State } from "@/lib/assets"

type Show = Kind | "all"
const SHOW: Record<Show, string> = { all: "All", character: "Character", object: "Objects" }

// A link can point to an animation further down the menu. On phones the menu is built each time it opens
const reveal = (e: HTMLButtonElement | null) => e?.scrollIntoView({ block: "nearest" })

export function AppSidebar({ state, onPick }: { state: State; onPick: (s: State) => void }) {
  const { setOpenMobile } = useSidebar()
  const [show, setShow] = useState<Show>("all")

  const groups = SCENARIOS.map((g) => ({
    ...g,
    states: g.states.filter((s) => show === "all" || STATES[s].kind === show),
  })).filter((g) => g.states.length > 0)
  return (
    <Sidebar>
      <SidebarHeader className="items-center gap-5 px-4 pt-7 pb-3">
        <img src="assets/logo.png" alt="MoMo Finance" width={294} height={143} className="h-auto w-28" />
        <Tabs value={show} onValueChange={(v) => setShow(v as Show)} className="w-full">
          <TabsList aria-label="Kind of animation" className="w-full group-data-horizontal/tabs:h-10">
            {(Object.keys(SHOW) as Show[]).map((k) => (
              <TabsTrigger key={k} value={k}>
                {SHOW[k]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </SidebarHeader>
      <SidebarContent className="gap-1 pb-4">
        {groups.map((g) => (
          <SidebarGroup key={g.name} className="px-3 py-1">
            <SidebarGroupLabel className="px-2 text-sm text-muted-foreground">{g.name}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {g.states.map((s) => (
                  <SidebarMenuItem key={s}>
                    <SidebarMenuButton
                      ref={s === state ? reveal : undefined}
                      data-animation={s}
                      isActive={s === state}
                      aria-current={s === state || undefined}
                      className="h-auto gap-3 rounded-lg p-1.5 data-active:bg-sidebar-accent"
                      onClick={() => {
                        onPick(s)
                        setOpenMobile(false)
                      }}
                    >
                      <img
                        src={`assets/thumb_${s}.webp`}
                        alt=""
                        width={64}
                        height={64}
                        className="size-12 shrink-0 rounded-md border bg-canvas object-cover"
                      />
                      <span className="grid min-w-0 gap-0.5 whitespace-normal!">
                        <span className="text-sm font-semibold">{STATES[s].name}</span>
                        <span className="text-xs font-normal text-muted-foreground">{STATES[s].use}</span>
                      </span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  )
}
