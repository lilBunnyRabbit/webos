<script lang="ts">
  import { Button, Input } from "$lib/core/components/ui";
  import { untrack } from "svelte";
  import { amount_error, format_money, parse_amount, to_minor } from "./ledger";

  interface Props {
    title: string;
    currency: string;
    initial: { amount: string; note: string };
    room_minor: number;
    submit_label: string;
    onsubmit: (values: { amount: number; note: string }) => void;
    oncancel: () => void;
  }

  let { title, currency, initial, room_minor, submit_label, onsubmit, oncancel }: Props = $props();

  let draft = $state(untrack(() => ({ ...initial })));
  let tried = $state(false);
  function reveal(form: HTMLFormElement) {
    const input = form.querySelector("input");
    input?.focus({ preventScroll: true });
    input?.select();
    form.scrollIntoView({ block: "nearest" });
  }
  const amount = $derived(parse_amount(draft.amount, currency));
  const error = $derived(
    amount_error(draft.amount, currency) ?? (amount !== null && to_minor(amount, currency) > room_minor ? `At most ${format_money(room_minor, currency)}` : "")
  );

  function submit(event: SubmitEvent) {
    event.preventDefault();
    tried = true;
    if (error || amount === null) return;
    onsubmit({ amount, note: draft.note.trim() });
  }
</script>

<form class="@container/form grid scroll-mb-4 gap-2" onsubmit={submit} {@attach reveal}>
  <p class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">{title}</p>
  <div class="grid gap-2 @sm/form:grid-cols-[10rem_minmax(0,1fr)]">
    <label class="grid gap-1">
      <span class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">Amount ({currency})</span>
      <Input size="sm" class="font-mono tabular-nums" inputmode="decimal" autocomplete="off" bind:value={draft.amount} required />
    </label>
    <label class="grid gap-1">
      <span class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">Note</span>
      <Input size="sm" bind:value={draft.note} placeholder="Optional" />
    </label>
  </div>
  <div class="flex items-center gap-2">
    <p class="min-w-0 flex-1 truncate text-2xs text-error" aria-live="polite">{tried && error ? error : ""}</p>
    <Button variant="quiet" size="sm" onclick={oncancel}>Cancel</Button>
    <Button variant="primary" size="sm" type="submit">{submit_label}</Button>
  </div>
</form>
