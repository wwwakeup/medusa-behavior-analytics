"use client"

import Script from "next/script"

export default function ContentsquareScript() {
  const src = process.env.NEXT_PUBLIC_CONTENTSQUARE_SRC

  if (!src) {
    return null
  }

  return (
    <Script id="contentsquare-script" src={src} strategy="afterInteractive" />
  )
}
