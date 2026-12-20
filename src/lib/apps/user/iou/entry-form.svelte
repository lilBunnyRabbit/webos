<script lang="ts" module>
  import type { LoanDirection } from "./ledger";

  export interface EntryDraft {
    direction: LoanDirection;
    amount: string;
    currency: string;
    date: string;
    purpose: string;
    note: string;
  }

  export interface EntryValues {
    direction: LoanDirection;
    amount: number;
    currency: string;
    date: string;
    purpose: string;
    note: string;
  }
</script>

<script lang="ts">
  import { Button, Input, Segmented, Select } from "$lib/core/components/ui";
  import { ArrowDownLeft, ArrowUpRight } from "phosphor-svelte";
  import { untrack } from "svelte";
  import { Direction as Directions, amount_error, format_money, minor_sum, parse_amount, to_minor } from "./ledger";

  interface Props {
    initial: EntryDraft;
    name: string;
    currencies: { value: string; label: string }[];
    submit_label: string;
    let_offs?: number[];
    onsubmit: (values: EntryValues) => void;
    oncancel?: () => void;
  }

  let { initial, name, currencies, submit_label, let_offs = [], onsubmit, oncancel }: Props = $props();

  let draft = $state<EntryDraft>(untrack(() => ({ ...initial })));
  let tried = $state(false);
  const amount = $derived(parse_amount(draft.amount, draft.currency));
  const let_off_minor = $derived(minor_sum(let_offs, draft.currency));
  const error = $derived.by(() => {
    const typed = amount_error(draft.amount, draft.currency);
    if (typed) return typed;
    if (amount !== null && to_minor(amount, draft.currency) < let_off_minor) return `At least ${format_money(let_off_minor, draft.currency)}, that much is let off`;
    return !draft.date ? "Pick a date" : "";
  });

  const directions = $derived([
    { value: Directions.GAVE, label: "I gave", icon: ArrowUpRight },
    { value: Directions.GOT, label: "I got", icon: ArrowDownLeft },
  ]);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    tried = true;
    if (error || amount === null) return;
    onsubmit({ direction: draft.direction, amount, currency: draft.currency, date: draft.date, purpose: draft.purpose.trim(), note: draft.note.trim() });
  }
</script>

<form class="@container/form grid gap-2" onsubmit={submit}>
  <div class="flex flex-wrap items-center gap-2">
    <Segmented bind:value={draft.direction} options={directions} label="Direction" size="sm" />
    <span class="min-w-0 flex-1 truncate text-2xs text-foreground/65">
      {draft.direction === Directions.GAVE ? `${name} owes you more` : `You owe ${name} more`}
    </span>
  </div>
  <div class="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2 @sm/form:grid-cols-[minmax(0,1fr)_6.5rem_minmax(0,1fr)]">
    <label class="grid gap-1">
      <span class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">Amount</span>
      <Input size="sm" class="font-mono tabular-nums" inputmode="decimal" autocomplete="off" bind:value={draft.amount} required />
    </label>
    <label class="grid gap-1">
      <span class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">Currency</span>
      <Select size="sm" class="font-mono" bind:value={draft.currency} options={currencies} />
    </label>
    <label class="col-span-2 grid gap-1 @sm/form:col-span-1">
      <span class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">Date</span>
      <Input type="date" size="sm" bind:value={draft.date} required />
    </label>
  </div>
  <Input size="sm" bind:value={draft.purpose} placeholder="What was it for?" aria-label="What it was for" />
  <Input size="sm" bind:value={draft.note} placeholder="Note (optional)" aria-label="Note" />
  <div class="flex items-center gap-2">
    <p class="min-w-0 flex-1 truncate text-2xs text-error" aria-live="polite">{tried && error ? error : ""}</p>
    {#if oncancel}<Button variant="quiet" size="sm" onclick={oncancel}>Cancel</Button>{/if}
    <Button variant="primary" size="sm" type="submit">{submit_label}</Button>
  </div>
</form>
