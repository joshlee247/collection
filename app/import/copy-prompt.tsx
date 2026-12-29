"use client"

import { Button } from "@ui-sdk/react/button"
import { useState } from "react"

export function CopyPrompt({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      data-variant="solid"
      onClick={async () => {
        await navigator.clipboard.writeText(prompt)
        setCopied(true)
      }}
    >
      {copied ? "Copied" : "Copy prompt"}
    </Button>
  )
}
