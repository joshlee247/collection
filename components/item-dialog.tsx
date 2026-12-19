"use client"

import { Button } from "@ui-sdk/react/button"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog"
import { DateInput } from "@ui-sdk/react/date-input"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { createNumberInputController } from "@ui-sdk/react/number-input"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { Textarea } from "@ui-sdk/react/textarea"
import { toast } from "@ui-sdk/react/toast"
import { UnlinkIcon, XIcon } from "lucide-react"
import { useState, useTransition } from "react"
import { saveItem } from "@/app/actions"
import { formatMoney } from "@/lib/format"
import { variantLabel, type CardResult } from "@/lib/pricing"
import { DEFAULT_SETTINGS } from "@/lib/msrp"
import { isSealedId, type SealedResult } from "@/lib/sealed"
import type { PortfolioOption } from "@/lib/queries"
import {
  CONDITIONS,
  GRADERS,
  ITEM_KINDS,
  KIND_LABELS,
  SEALED_TYPES,
  type Item,
  type ItemKind,
  type PurchaseSettings,
} from "@/lib/types"
import { CardSearch, SealedSearch } from "./card-search"
import { MsrpShortcuts } from "./msrp-shortcuts"
import { useDialogs, type ItemPayload } from "./dialogs-context"
import { MoneyField, QuantityField, SelectField, TextField } from "./fields"

export function ItemDialog({
  options,
  settings = DEFAULT_SETTINGS,
}: {
  options: PortfolioOption[]
  settings?: PurchaseSettings
}) {
  const { item: controller } = useDialogs()
  const [session, setSession] = useState(0)

  return (
    <Dialog
      controller={controller}
      presentation="auto"
      onOpenChange={(open) => {
        if (open) setSession((value) => value + 1)
      }}
    >
      <DialogBackdrop className="tui-backdrop" />
      <DialogContent<ItemPayload> keepMounted className="tui-sheet tui-sheet-wide">
        {(state) => (
          <ItemForm
            key={session}
            item={state.payload?.item}
            settings={settings}
            portfolioId={state.payload?.portfolioId ?? options.find((option) => !option.binder)?.value ?? options[0]?.value}
            initialKind={state.payload?.kind}
            options={options}
            onSaved={() => controller.close()}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

type Linked = {
  id: string
  name: string
  detail: string
  image: string
  variants: { variant: string; market: number | null }[]
}

function linkedFrom(item?: Item): Linked | null {
  if (!item?.cardId) return null
  return {
    id: item.cardId,
    name: item.name,
    detail: [item.set, item.kind === "sealed" ? item.sealedType : item.number && `#${item.number}`]
      .filter(Boolean)
      .join(" · "),
    image: item.imageUrl,
    variants: (item.market?.variants ?? []).map((variant) => ({
      variant,
      market: variant === item.market?.variant ? item.market.market : null,
    })),
  }
}

type Prefill = Partial<
  Pick<Item, "name" | "set" | "number" | "imageUrl" | "marketValue" | "priceVariant" | "sealedType">
>

export function ItemForm({
  item,
  portfolioId,
  initialKind,
  options,
  settings: initialSettings = DEFAULT_SETTINGS,
  onSaved,
}: {
  item?: Item
  portfolioId?: string
  initialKind?: ItemKind
  options: PortfolioOption[]
  settings?: PurchaseSettings
  onSaved: () => void
}) {
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? initialKind ?? "card")
  const [link, setLinked] = useState<Linked | null>(() => linkedFrom(item))
  // A card link doesn't apply to sealed product and the other way round.
  const linked = link && isSealedId(link.id) === (kind === "sealed") ? link : null
  const [live, setLive] = useState(item ? item.livePrice : true)
  const [prefill, setPrefill] = useState<Prefill>({})
  const [fillKey, setFillKey] = useState(0)
  const [error, setError] = useState("")
  const [settings, setSettings] = useState(initialSettings)
  const [paid] = useState(createNumberInputController)
  const [name, setName] = useState(item?.name ?? "")
  const [sealedType, setSealedType] = useState(item?.sealedType || "Booster Box")
  const [pending, startTransition] = useTransition()
  const editing = Boolean(item)
  // With several purchases, quantity and price are changed one purchase at a time on the card.
  const purchases = item?.purchases ?? []
  const several = purchases.length > 1
  const value = <K extends keyof Prefill>(key: K) => (key in prefill ? prefill[key] : item?.[key])
  const followsLive = kind !== "graded" && Boolean(linked) && live
  // Binders hold raw singles, so a slab or sealed product can't be stored in one.
  const places = kind === "card" ? options : options.filter((option) => !option.binder)
  const home = item?.portfolioId ?? portfolioId

  function linkProduct(product: SealedResult) {
    setLinked({
      id: product.id,
      name: product.name,
      detail: [product.setName, product.sealedType].filter(Boolean).join(" · "),
      image: product.image,
      variants: [{ variant: "normal", market: product.market }],
    })
    setPrefill({
      name: product.name,
      set: product.setName,
      imageUrl: product.imageLarge,
      sealedType: product.sealedType,
      ...(product.market != null ? { marketValue: product.market } : {}),
    })
    setName(product.name)
    setSealedType(product.sealedType)
    setFillKey((key) => key + 1)
  }

  function linkCard(card: CardResult) {
    const best = card.variants.find((entry) => entry.market !== null) ?? card.variants[0]
    setLinked({
      id: card.id,
      name: card.name,
      detail: `${card.setName} · #${card.number}${card.setTotal ? `/${card.setTotal}` : ""}`,
      image: card.image,
      variants: card.variants,
    })
    setPrefill({
      name: card.name,
      set: card.setName,
      number: card.setTotal ? `${card.number}/${card.setTotal}` : card.number,
      imageUrl: card.imageLarge,
      priceVariant: best?.variant ?? "",
      ...(kind === "card" && best?.market != null ? { marketValue: best.market } : {}),
    })
    setFillKey((key) => key + 1)
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    data.set("kind", kind)
    // A new item without a date was bought today, by the phone's calendar rather than the server's.
    if (!editing && !data.get("bought")) data.set("bought", new Date().toLocaleDateString("en-CA"))
    startTransition(async () => {
      const result = await saveItem(data)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setError("")
      if (result.data.warning) {
        toast.warning(result.data.name, { description: result.data.warning })
      } else if (result.data.merged) {
        toast.success("Added another purchase", {
          description: `${result.data.name} was already in that spot, so this purchase was added to it.`,
        })
      } else {
        toast.success(editing ? "Item updated" : "Item added", { description: result.data.name })
      }
      onSaved()
    })
  }

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <DialogTitle>{editing ? `Edit ${item!.name}` : "Add to collection"}</DialogTitle>
          <DialogDescription>
            {editing
              ? several
                ? "Update the details or where it's stored."
                : "Update the details, quantity or where it's stored."
              : "Choose a raw card, a graded slab, or a sealed product, then where it lives."}
          </DialogDescription>
        </div>
        <DialogClose aria-label="Close" className="shrink-0">
          <XIcon aria-hidden="true" />
        </DialogClose>
      </div>

      <form
        onSubmit={submit}
        onInput={(event) => {
          const target = event.target as HTMLInputElement
          if (target.name === "name") setName(target.value)
        }}
        className="flex flex-col gap-4"
      >
        {item && <input type="hidden" name="id" value={item.id} />}
        {linked && <input type="hidden" name="cardId" value={linked.id} />}

        <Field>
          <FieldLabel>Type</FieldLabel>
          <SegmentedControl
            value={kind}
            onValueChange={(value) => value && setKind(value as ItemKind)}
            className="w-full"
          >
            <SegmentedControlIndicator />
            {ITEM_KINDS.map((value) => (
              <SegmentedControlItem key={value} value={value}>
                {KIND_LABELS[value]}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </Field>

        {linked ? (
            <div className="bento flex items-center gap-3 p-3">
              {linked.image && (
                <img
                  src={linked.image}
                  alt=""
                  className={
                    kind === "sealed"
                      ? "size-14 rounded-[4px] bg-white object-contain"
                      : "h-14 w-auto rounded-[3px]"
                  }
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 font-medium">{linked.name}</div>
                <div className="truncate text-xs text-muted-fg">{linked.detail}</div>
                <div className="text-xs text-gain">Linked to TCGplayer prices</div>
              </div>
              <Button data-variant="ghost" onClick={() => setLinked(null)}>
                <UnlinkIcon aria-hidden="true" />
                <span className="max-sm:sr-only">{kind === "sealed" ? "Unlink product" : "Unlink card"}</span>
              </Button>
            </div>
          ) : kind === "sealed" ? (
            <SealedSearch onSelect={linkProduct} />
          ) : (
            <CardSearch onSelect={linkCard} />
          )}

        <div key={fillKey} className="flex flex-col gap-4">
          <TextField
            label="Card or product name"
            name="name"
            defaultValue={value("name")}
            placeholder={kind === "sealed" ? "Evolving Skies" : "Charizard ex"}
            required
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_8rem]">
            <TextField
              label="Set"
              name="set"
              defaultValue={value("set")}
              placeholder={kind === "sealed" ? "Sword & Shield" : "Obsidian Flames"}
            />
            {kind !== "sealed" && (
              <TextField label="Card number" name="number" defaultValue={value("number")} placeholder="125/197" />
            )}
          </div>

          {linked && kind !== "sealed" && linked.variants.length > 1 && (
            <SelectField
              label="Price variant"
              name="priceVariant"
              options={linked.variants.map((entry) => ({
                value: entry.variant,
                label: `${variantLabel(entry.variant)}${entry.market === null ? "" : ` · ${formatMoney(entry.market)}`}`,
              }))}
              defaultValue={value("priceVariant") || linked.variants[0].variant}
            />
          )}

          {kind === "card" && (
            <SelectField
              label="Condition"
              name="condition"
              options={CONDITIONS}
              defaultValue={item?.condition || "Near Mint"}
            />
          )}

          {kind === "graded" && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-[1fr_6rem_1fr]">
              <SelectField
                label="Grading company"
                name="grader"
                options={GRADERS}
                defaultValue={item?.grader || "PSA"}
              />
              <TextField label="Grade" name="grade" defaultValue={item?.grade} placeholder="10" />
              <div className="col-span-2 sm:col-span-1">
                <TextField label="Cert number" name="certNumber" defaultValue={item?.certNumber} />
              </div>
            </div>
          )}

          {kind === "sealed" && (
            <SelectField
              label="Product type"
              name="sealedType"
              options={SEALED_TYPES}
              defaultValue={value("sealedType") || "Booster Box"}
              onValueChange={setSealedType}
            />
          )}

          {kind !== "graded" && linked && (
            <Field className="flex-row items-center gap-2">
              <Switch name="livePrice" checked={live} onCheckedChange={setLive}>
                <SwitchThumb />
              </Switch>
              <FieldLabel>Use live market price</FieldLabel>
            </Field>
          )}

          {several && (
            <Field>
              <FieldLabel>What you paid</FieldLabel>
              <p className="m-0 text-sm tabular-nums">
                {purchases.length} purchases · {item!.quantity} {item!.quantity === 1 ? "copy" : "copies"}
                {item!.purchasePrice !== null && ` · ${formatMoney(item!.purchasePrice)} average`}
              </p>
              <FieldDescription>Add or change purchases on the item&apos;s page.</FieldDescription>
            </Field>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {!several && (
              <>
                <Field>
                  <FieldLabel>Date bought</FieldLabel>
                  <DateInput name="bought" locale="en-US" defaultValue={purchases[0]?.date || null} />
                  {!editing && <FieldDescription>Leave it blank for today.</FieldDescription>}
                </Field>
                <QuantityField defaultValue={item?.quantity ?? 1} />
                <MoneyField
                  label="Paid (each)"
                  name="purchasePrice"
                  defaultValue={item?.purchasePrice ?? null}
                  controller={paid}
                />
              </>
            )}
            <MoneyField
              label="Market value (each)"
              name="marketValue"
              defaultValue={value("marketValue") ?? null}
              readOnly={followsLive}
              description={
                followsLive
                  ? "Updates from TCGplayer"
                  : kind === "graded" && linked
                    ? "Slab value; TCGplayer shows the raw card"
                    : undefined
              }
            />
          </div>

          {kind === "sealed" && !several && (
            <MsrpShortcuts
              name={name}
              sealedType={sealedType}
              paid={paid}
              settings={settings}
              onSettingsChange={setSettings}
            />
          )}

          <SelectField
            key={kind === "card" ? "any" : "no-binders"}
            label="Stored in"
            name="portfolioId"
            options={places}
            defaultValue={places.some((option) => option.value === home) ? home : places[0]?.value}
            description={
              kind === "card"
                ? "Collection, folder, bin, or binder. The whole stack moves, and joins the same product if it's already there."
                : "Collection, folder, or bin. Graded cards and sealed product don't go in binders."
            }
            required
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_10rem]">
            <TextField
              label="Image URL"
              name="imageUrl"
              type="url"
              defaultValue={value("imageUrl")}
              placeholder="https://…"
            />
            <TextField label="Language" name="language" defaultValue={item?.language ?? "English"} />
          </div>
        </div>

        <Field>
          <FieldLabel>Notes</FieldLabel>
          <Textarea name="notes" defaultValue={item?.notes} />
        </Field>

        {error && (
          <p role="alert" className="text-sm text-loss">
            {error}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <DialogClose>Cancel</DialogClose>
          <Button type="submit" data-variant="solid" disabled={pending}>
            {pending ? "Saving…" : editing ? "Save changes" : "Save item"}
          </Button>
        </div>
      </form>
    </>
  )
}
