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
import { roleLabel, type DirectoryNode } from "@/lib/directory"
import { formatMoney } from "@/lib/format"
import type { LocatedItem } from "@/lib/queries"
import { figuresOf, formatPercent, paceColor, paceOf } from "@/lib/tui"

export function CommandPalette({
  items,
  onAdd,
  onRefresh,
  onPortfolio,
  onFolder,
  onBin,
  onBinder,
  onQr,
  onLabel,
  onMove,
  places,
  onOpenPlace,
  onExport,
  onOpenItem,
}: {
  items: LocatedItem[]
  onAdd: () => void
  onRefresh: () => void
  onPortfolio: () => void
  onFolder?: () => void
  onBin?: () => void
  onBinder?: () => void
  onQr?: () => void
  onLabel?: () => void
  onMove?: () => void
  places: DirectoryNode[]
  onOpenPlace: (id: string) => void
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
              else if (value === "folder" && onFolder) run(onFolder)
              else if (value === "bin" && onBin) run(onBin)
              else if (value === "binder" && onBinder) run(onBinder)
              else if (value === "qr" && onQr) run(onQr)
              else if (value === "label" && onLabel) run(onLabel)
              else if (value === "move" && onMove) run(onMove)
              else if (value.startsWith("place:")) run(() => onOpenPlace(value.slice(6)))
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
                <CommandItem value="portfolio" keywords={["bin", "binder", "folder", "new", "collection", "portfolio"]}>
                  <span className="tui-key">n</span>
                  new collection
                </CommandItem>
                {onFolder && (
                  <CommandItem value="folder" keywords={["inside", "group"]}>
                    <span className="tui-key">+</span>
                    new folder inside
                  </CommandItem>
                )}
                {onBin && (
                  <CommandItem value="bin" keywords={["inside", "label", "qr"]}>
                    <span className="tui-key">+</span>
                    new bin inside
                  </CommandItem>
                )}
                {onBinder && (
                  <CommandItem value="binder" keywords={["singles", "pages", "cards", "inside"]}>
                    <span className="tui-key">+</span>
                    new binder inside
                  </CommandItem>
                )}
                {onQr && (
                  <CommandItem value="qr" keywords={["code", "scan"]}>
                    <span className="tui-key">qr</span>
                    qr code for this place
                  </CommandItem>
                )}
                {onLabel && (
                  <CommandItem value="label" keywords={["print", "qr", "sticker"]}>
                    <span className="tui-key">label</span>
                    print qr label
                  </CommandItem>
                )}
                {onMove && (
                  <CommandItem value="move" keywords={["bin", "folder", "collection", "transfer"]}>
                    <span className="tui-key">m</span>
                    move
                  </CommandItem>
                )}
                <CommandItem value="export" keywords={["csv", "download", "ledger"]}>
                  <span className="tui-key">csv</span>
                  export ledger as csv
                </CommandItem>
              </CommandGroup>
              {places.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup>
                    <CommandGroupLabel>collections · folders · bins</CommandGroupLabel>
                    {places.map((place) => (
                      <CommandItem
                        key={place.portfolio.id}
                        value={`place:${place.portfolio.id}`}
                        keywords={[place.role, place.path, place.portfolio.name]}
                      >
                        <span className="tui-key">{roleLabel(place.role)}</span>
                        <span className="truncate">{place.path}</span>
                        <span className="tui-dim">{formatMoney(place.value, { compact: true })}</span>
                        <span className="tui-dim">{place.count}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}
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
