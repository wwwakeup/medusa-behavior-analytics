"use client"

import { useEffect, useRef } from "react"
import { trackEvent } from "@lib/analytics/mixpanel"

type PurchaseTrackerProps = {
  order: any
}

export default function PurchaseTracker({ order }: PurchaseTrackerProps) {
  const trackedOrderId = useRef<string | null>(null)

  useEffect(() => {
    if (!order?.id) return
    if (trackedOrderId.current === order.id) return

    trackedOrderId.current = order.id

    trackEvent("purchase", {
      order_id: order.id,
      display_id: order.display_id,
      value: order.total,
      subtotal: order.subtotal,
      tax_total: order.tax_total,
      shipping_total: order.shipping_total,
      discount_total: order.discount_total,
      currency: order.currency_code,
      item_count: order.items?.length || 0,
      customer_id: order.customer_id,
      email: order.email,
    })
  }, [order])

  return null
}