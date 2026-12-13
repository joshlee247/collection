"use client"

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@ui-sdk/react/command"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog"
import { useState } from "react"
import { formatMoney } from "@/lib/format"
import type { LocatedItem } from "@/lib/queries"
import { figuresOf, formatPercent, paceColor, paceOf } from "@/lib/tui"

export function CommandPalette({
  items,
  onAdd,
  onRefresh,
  onPortfolio,
  onExport,
  onOpenItem,
}: {
  items: LocatedItem[]
  onAdd: () => void
  onRefresh: () => void
  onPortfolio: () => void
  onExport: () => void
  onOpenItem: (id: string) => void
}) {
  const [open, setOpen] = useState(false)

  function run(action: () => void) {
    action()
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="tui-search" shortcut="mod+k" aria-label="Search the vault">
        <span className="tui-search-label">search…</span>
        <DialogShortcut />
      </DialogTrigger>
      <DialogBackdrop className="tui-backdrop" />
      <DialogContent className="tui-palette" initialFocus="input">
        <div className="tui-shade" aria-hidden="true" />
        <div className="tui-palette-face">
          <header className="tui-palette-head">
            <DialogTitle>command</DialogTitle>
            <DialogClose className="tui-text-btn">esc close</DialogClose>
          </header>
          <Command
            onAction={(value) => {
              if (value === "add") run(onAdd)
              else if (value === "refresh") run(onRefresh)
              else if (value === "portfolio") run(onPortfolio)
              else if (value === "export") run(onExport)
              else if (value.startsWith("item:")) run(() => onOpenItem(value.slice(5)))
            }}
          >
            <div className="tui-prompt">
              <span aria-hidden="true">❯</span>
              <CommandInput aria-label="Search commands" placeholder="search cards, sealed, sets or run a command" />
            </div>
            <CommandEmpty>No matches.</CommandEmpty>
            <CommandList>
              <CommandGroup>
                <CommandGroupLabel>actions</CommandGroupLabel>
                <CommandItem value="add" keywords={["new", "create", "card"]}>
                  <span className="tui-key">a</span>
                  add item
                </CommandItem>
                <CommandItem value="refresh" keywords={["prices", "tcgplayer", "update"]}>
                  <span className="tui-key">r</span>
                  refresh tcgplayer prices
                </CommandItem>
                <CommandItem value="portfolio" keywords={["bin", "binder", "new"]}>
                  <span className="tui-key">n</span>
                  new portfolio
                </CommandItem>
                <CommandItem value="export" keywords={["csv", "download", "ledger"]}>
                  <span className="tui-key">csv</span>
                  export ledger as csv
                </CommandItem>
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                <CommandGroupLabel>vault · by market value</CommandGroupLabel>
                {items.map((item) => {
                  const figures = figuresOf(item)
                  return (
                    <CommandItem key={item.id} value={`item:${item.id}`} keywords={[item.set, item.number, item.grader, item.grade]}>
                      <i className="tui-dot" style={{ background: paceColor(paceOf(figures.percent)) }} />
                      <span className="truncate">{item.name}</span>
                      <span className="tui-dim">{formatMoney(figures.value)}</span>
                      <span className={figures.gain !== null && figures.gain < 0 ? "tui-loss" : "tui-gain"}>
                        {formatPercent(figures.percent)}
                      </span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </div>
      </DialogContent>
    </Dialog>
  )
}
