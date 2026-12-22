import { useMediaQuery } from "@/hooks/use-media-query"

/** Used by the shadcn/ui sidebar. Same breakpoint as Tailwind's md. */
export function useIsMobile() {
  return useMediaQuery("(max-width: 767px)")
}
