"use client"

import { useEffect, useRef } from "react"
import { trackEvent } from "@lib/analytics/mixpanel"

type ProductViewTrackerProps = {
  product: any
}

export default function ProductViewTracker({
  product,
}: ProductViewTrackerProps) {
  const trackedProductId = useRef<string | null>(null)

  useEffect(() => {
    if (!product?.id) return
    if (trackedProductId.current === product.id) return

    trackedProductId.current = product.id

    trackEvent("view_item", {
      product_id: product.id,
      product_title: product.title,
      product_handle: product.handle,
      product_type: product.type?.value,
      collection_title: product.collection?.title,
      category_names: product.categories?.map((category: any) => category.name),
      tag_values: product.tags?.map((tag: any) => tag.value),
      variant_count: product.variants?.length || 0,
    })
  }, [product])

  return null
}