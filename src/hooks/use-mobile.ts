import * as React from "react"

const mobileQuery = "(max-width: 767px)"

function subscribeMobile(listener: () => void) {
  const media = window.matchMedia(mobileQuery)
  media.addEventListener("change", listener)
  return () => media.removeEventListener("change", listener)
}

const getMobile = () => window.matchMedia(mobileQuery).matches

export function useIsMobile() {
  // The initial sidebar must match the server markup before switching to the mobile sheet.
  return React.useSyncExternalStore(subscribeMobile, getMobile, () => false)
}
