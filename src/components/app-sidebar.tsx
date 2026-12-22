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
import { STATES, keys, type State } from "@/lib/assets"

export function AppSidebar({ state, onPick }: { state: State; onPick: (s: State) => void }) {
  const { setOpenMobile } = useSidebar()
  return (
    <Sidebar>
      <SidebarHeader className="items-center px-4 pt-7 pb-5">
        <img src="assets/logo.png" alt="MoMo Finance" width={294} height={143} className="h-auto w-28" />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup className="px-3">
          <SidebarGroupLabel className="px-2 text-sm text-muted-foreground">Animations</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {keys(STATES).map((s) => (
                <SidebarMenuItem key={s}>
                  <SidebarMenuButton
                    isActive={s === state}
                    aria-current={s === state || undefined}
                    className="h-auto gap-3 rounded-lg p-2 data-active:bg-sidebar-accent"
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
                      className="size-14 shrink-0 rounded-md border bg-canvas object-cover"
                    />
                    <span className="grid min-w-0 gap-0.5 whitespace-normal!">
                      <span className="text-sm font-semibold">{STATES[s].name}</span>
                      <span className="text-xs font-normal text-muted-foreground">{STATES[s].about}</span>
                    </span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  )
}
