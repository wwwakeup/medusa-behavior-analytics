"use client"

import { useEffect } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { trackEvent } from "./mixpanel"

export default function PageTracker() {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    const query = searchParams.toString()
    const url = query ? `${pathname}?${query}` : pathname
    const trafficType = searchParams.get("traffic_type")
    const testBatch = searchParams.get("test_batch")
    const scenario = searchParams.get("scenario")

    if (trafficType) {
      window.sessionStorage.setItem("traffic_type", trafficType)
    }

    if (testBatch) {
      window.sessionStorage.setItem("test_batch", testBatch)
    }

    if (scenario) {
      window.sessionStorage.setItem("scenario", scenario)
    }

    trackEvent("page_view", {
      path: pathname,
      url,
      ...(trafficType ? { traffic_type: trafficType } : {}),
      ...(testBatch ? { test_batch: testBatch } : {}),
      ...(scenario ? { scenario } : {}),
    })
  }, [pathname, searchParams])

  return null
}