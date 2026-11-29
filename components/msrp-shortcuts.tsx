"use client"

import { Button } from "@ui-sdk/react/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import {
  NumberInput,
  NumberInputControl,
  NumberInputGroup,
  type NumberInputController,
} from "@ui-sdk/react/number-input"
import { toast } from "@ui-sdk/react/toast"
import { ReceiptIcon, SlidersHorizontalIcon } from "lucide-react"
import { useRef, useState, useTransition } from "react"
import { savePurchaseSettings } from "@/app/actions"
import { formatMoney } from "@/lib/format"
import { MSRP_TYPES, msrpFor, withTax } from "@/lib/msrp"
import type { PurchaseSettings } from "@/lib/types"
import { MoneyField } from "./fields"

// One-tap fills for "Paid (each)": MSRP plus your sales tax, MSRP alone, or tax on what's typed.
export function MsrpShortcuts({
  name,
  sealedType,
  paid,
  settings,
  onSettingsChange,
}: {
  name: string
  sealedType: string
  paid: NumberInputController
  settings: PurchaseSettings
  onSettingsChange: (settings: PurchaseSettings) => void
}) {
  const msrp = msrpFor(name, sealedType, settings)
  const tax = settings.taxRate
  const fill = (value: number) => paid.setValue(value)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {msrp ? (
          <>
            <Button
              data-variant="solid"
              onClick={() => fill(withTax(msrp.price, tax))}
            >
              <ReceiptIcon aria-hidden="true" />
              MSRP + tax · {formatMoney(withTax(msrp.price, tax))}
            </Button>
            <Button
              onClick={() => fill(msrp.price)}
            >
              MSRP · {formatMoney(msrp.price)}
            </Button>
          </>
        ) : (
          <span className="text-sm text-muted-fg">No MSRP set for {sealedType || "this type"}.</span>
        )}
        <Button
          data-variant="ghost"
          disabled={!tax}
          onClick={() => {
            const value = paid.getValue()
            if (value) fill(withTax(value, tax))
            else paid.focus()
          }}
        >
          + {tax}% tax
        </Button>
      </div>
      <Collapsible>
        <CollapsibleTrigger className="h-auto w-fit border-0 bg-transparent p-0 text-xs text-muted-fg hover:bg-transparent hover:text-fg">
          <SlidersHorizontalIcon aria-hidden="true" className="size-3.5" />
          {tax ? `${tax}% sales tax` : "Set your sales tax"} · edit MSRPs
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <SettingsEditor settings={settings} onSaved={onSettingsChange} />
        </CollapsiblePanel>
      </Collapsible>
    </div>
  )
}

function SettingsEditor({
  settings,
  onSaved,
}: {
  settings: PurchaseSettings
  onSaved: (settings: PurchaseSettings) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [pending, startTransition] = useTransition()

  function save() {
    const values = (name: string) => {
      const input = ref.current?.querySelector<HTMLInputElement>(`input[type="hidden"][name="${CSS.escape(name)}"]`)
      return input?.value ? Number(input.value) : null
    }
    const msrp = Object.fromEntries(MSRP_TYPES.map((type) => [type, values(`msrp:${type}`)]))
    startTransition(async () => {
      const result = await savePurchaseSettings({ taxRate: values("taxRate"), msrp })
      if (!result.ok) {
        toast.error("Couldn't save", { description: result.error })
        return
      }
      onSaved(result.data)
      toast.success("Saved MSRPs and tax")
    })
  }

  return (
    <div ref={ref} className="bento mt-3 flex flex-col gap-4 p-4">
      <Field>
        <FieldLabel>Sales tax rate</FieldLabel>
        <NumberInput
          name="taxRate"
          defaultValue={settings.taxRate}
          min={0}
          max={25}
          step={0.001}
          format={{ style: "unit", unit: "percent", maximumFractionDigits: 3 }}
        >
          <NumberInputGroup className="money w-full sm:w-40">
            <NumberInputControl placeholder="0%" />
          </NumberInputGroup>
        </NumberInput>
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {MSRP_TYPES.map((type) => (
          <MoneyField
            key={type}
            label={`${type} MSRP`}
            name={`msrp:${type}`}
            defaultValue={settings.msrp[type] ?? null}
          />
        ))}
      </div>
      <p className="m-0 text-xs text-muted-fg">
        Starting values are typical US MSRPs; check them against Pokémon Center. Leave one empty for no MSRP.
      </p>
      <Button data-variant="solid" className="self-end" disabled={pending} onClick={save}>
        {pending ? "Saving…" : "Save MSRPs and tax"}
      </Button>
    </div>
  )
}
