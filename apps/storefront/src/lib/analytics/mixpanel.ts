"use client"

import mixpanel from "mixpanel-browser"

let initialized = false

function getSimulationProperties() {
  if (typeof window === "undefined") {
    return {}
  }

  const trafficType = window.sessionStorage.getItem("traffic_type")
  const testBatch = window.sessionStorage.getItem("test_batch")
  const scenario = window.sessionStorage.getItem("scenario")

  return {
    ...(trafficType ? { traffic_type: trafficType } : {}),
    ...(testBatch ? { test_batch: testBatch } : {}),
    ...(scenario ? { scenario } : {}),
  }
}

export function initMixpanel() {
  if (initialized) return

  const token = process.env.NEXT_PUBLIC_MIXPANEL_TOKEN

  if (!token) {
    return
  }

  mixpanel.init(token, {
    debug: process.env.NODE_ENV === "development",
    track_pageview: false,
    persistence: "localStorage",
  })

  initialized = true
}

export function trackEvent(
  eventName: string,
  properties?: Record<string, unknown>
) {
  initMixpanel()

  if (!process.env.NEXT_PUBLIC_MIXPANEL_TOKEN) {
    return
  }

  mixpanel.track(eventName, {
    ...getSimulationProperties(),
    ...properties,
    environment: process.env.NODE_ENV,
  })
}

export function identifyUser(userId: string, traits?: Record<string, unknown>) {
  initMixpanel()
  mixpanel.identify(userId)

  if (traits) {
    mixpanel.people.set(traits)
  }
}

export function resetAnalyticsUser() {
  initMixpanel()
  mixpanel.reset()
}