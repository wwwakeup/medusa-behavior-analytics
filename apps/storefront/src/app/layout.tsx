import ContentsquareScript from "@lib/analytics/contentsquare"
import PageTracker from "@lib/analytics/page-tracker"

import { getBaseURL } from "@lib/util/env"
import { Metadata } from "next"
import "../styles/globals.css"

export const metadata: Metadata = {
  metadataBase: new URL(getBaseURL()),
}

export default function RootLayout(props: { children: React.ReactNode }) {
  return (
    <html lang="en" data-mode="light">
      <body>
        <main className="relative">
          <ContentsquareScript />
          <PageTracker />
          {props.children}
        </main>
      </body>
    </html>
  )
}
