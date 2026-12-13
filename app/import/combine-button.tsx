"use client"

import { Button } from "@ui-sdk/react/button"
import { toast } from "@ui-sdk/react/toast"
import { useTransition } from "react"
import { combineDuplicateItems } from "../actions"

// Once combined, this section goes away, so the result is a toast.
export function CombineButton() {
  const [pending, startTransition] = useTransition()
  return (
    <Button
      data-variant="solid"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await combineDuplicateItems()
          if (!result.ok) {
            toast.error("Couldn't combine them", { description: result.error })
            return
          }
          const rows = result.data.reduce((sum, entry) => sum + entry.rows, 0)
          toast.success("Duplicates combined", {
            description: `${rows} rows are now ${result.data.length}, with every purchase kept.`,
          })
        })
      }
    >
      {pending ? "Combining…" : "Combine duplicates"}
    </Button>
  )
}
