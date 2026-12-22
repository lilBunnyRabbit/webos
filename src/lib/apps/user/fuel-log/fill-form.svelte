<script lang="ts">
  import { Button, Input, Segmented, Switch } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";
  import { Trash } from "phosphor-svelte";
  import { untrack } from "svelte";
  import {
    format_km,
    is_earliest,
    format_money,
    format_unit_price,
    from_datetime_local,
    odometer_bounds,
    parse_decimal,
    PriceKind,
    read_draft,
    start_prefill,
    to_datetime_local,
    type Fill,
    type FillDraft,
    type FillValues,
  } from "./log";
  import { parse_amount } from "$lib/apps/user/iou/ledger";

  interface Props {
    initial: FillDraft;
    fills: Fill[];
    start: number | null;
    editing: string | null;
    car_name: string;
    currency: string;
    stations: string[];
    onsave: (values: FillValues, start: number | null | undefined) => string | null;
    ondelete: () => void;
    oncancel: () => void;
  }

  let { initial, fills, start, editing, car_name, currency, stations, onsave, ondelete, oncancel }: Props = $props();

  let draft = $state<FillDraft>(untrack(() => ({ ...initial })));
  let tried = $state(false);
  let save_error = $state<string | null>(null);

  const prefill = $derived(start_prefill(draft, fills, start, editing ?? undefined));
  let started_full = $derived(prefill !== null || draft.started_full);
  let started_km = $derived(prefill ?? draft.started_km);
  const read = $derived(read_draft({ ...draft, started_full, started_km }, fills, currency, editing ?? undefined));
  const error = $derived("error" in read ? read.error : null);
  const bounds = $derived(odometer_bounds(fills, draft.at, editing ?? undefined));
  const litres = $derived(parse_decimal(draft.litres));
  const earliest = $derived(is_earliest(fills, draft.at, editing ?? undefined));

  const other_price = $derived.by(() => {
    if (!litres || litres <= 0 || !draft.price.trim()) return null;
    if (draft.price_kind === PriceKind.TOTAL) {
      const total = parse_amount(draft.price, currency);
      return total ? `${format_unit_price(total / litres, currency)} per litre` : null;
    }
    const per_litre = parse_decimal(draft.price);
    return per_litre ? `${format_money(per_litre * litres, currency)} in total` : null;
  });

  const station_matches = $derived.by(() => {
    const typed = draft.station.trim().toLocaleLowerCase();
    if (stations.some((station) => station.toLocaleLowerCase() === typed)) return [];
    return stations.filter((station) => station.toLocaleLowerCase().includes(typed)).slice(0, 5);
  });

  const odometer_hint = $derived.by(() => {
    if (bounds.min !== null && bounds.max !== null) return `Between ${format_km(bounds.min)} and ${format_km(bounds.max)}`;
    if (bounds.min !== null) return `Last reading ${format_km(bounds.min)}`;
    if (bounds.max !== null) return `Next reading ${format_km(bounds.max)}`;
    return "The total on the dashboard, in km";
  });

  const price_kinds = [
    { value: PriceKind.PER_LITRE, label: "Per litre" },
    { value: PriceKind.TOTAL, label: "Total" },
  ];

  function focus_on_add(input: HTMLInputElement) {
    if (!editing) input.focus();
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    tried = true;
    save_error = "values" in read ? onsave(read.values, read.start) : null;
  }

  const overline = "text-2xs font-medium tracking-wide text-foreground/65 uppercase";
</script>

<form class="h-full overflow-auto" onsubmit={submit} novalidate>
  <div class="mx-auto grid max-w-lg gap-5 p-4 @md:p-6">
    <div class="grid gap-0.5">
      <h2 class="text-lg font-semibold">{editing ? "Edit fill" : "Add fill"}</h2>
      <p class="text-ui text-foreground/65">{car_name}</p>
    </div>

    <label class="grid gap-1.5">
      <span class={overline}>Date</span>
      <Input
        type="datetime-local"
        class="font-mono"
        value={Number.isFinite(draft.at) ? to_datetime_local(draft.at) : ""}
        onchange={(event) => (draft.at = from_datetime_local(event.currentTarget.value))}
      />
    </label>

    <div class="grid grid-cols-2 gap-3">
      <label class="grid content-start gap-1.5">
        <span class={overline}>Odometer</span>
        <Input bind:value={draft.odometer} inputmode="decimal" autocomplete="off" class="font-mono tabular-nums" placeholder="km" {@attach focus_on_add} />
        <span class="text-2xs text-foreground/65">{odometer_hint}</span>
      </label>
      <label class="grid content-start gap-1.5">
        <span class={overline}>Litres</span>
        <Input bind:value={draft.litres} inputmode="decimal" autocomplete="off" class="font-mono tabular-nums" placeholder="L" />
      </label>
    </div>

    <label class="flex items-center gap-3 rounded-lg bg-background-light px-3 py-2.5 ring-1 ring-foreground/8">
      <span class="grid min-w-0 flex-1">
        <span class="text-ui font-medium">Full tank</span>
        <span class="text-2xs text-foreground/65">{draft.full ? "Filled to the brim: closes the stretch since the last full tank." : "Partial: its litres count toward the next full tank."}</span>
      </span>
      <Switch bind:checked={draft.full} />
    </label>

    {#if earliest}
      <div class="grid gap-3 rounded-lg bg-background-light px-3 py-2.5 ring-1 ring-foreground/8">
        <label class="flex items-center gap-3">
          <span class="grid min-w-0 flex-1">
            <span class="text-ui font-medium">Tank was full before this fill</span>
            <span class="text-2xs text-foreground/65">
              {started_full ? "This fill counts on its own: its litres over the km since then." : "The car's first fill. Turn on if you had filled to the brim last time."}
            </span>
          </span>
          <Switch bind:checked={started_full} />
        </label>
        {#if started_full}
          <label class="grid gap-1.5">
            <span class={overline}>Km since then</span>
            <Input bind:value={started_km} inputmode="decimal" autocomplete="off" class="w-32 font-mono tabular-nums" placeholder="km" />
            <span class="text-2xs text-foreground/65">From the trip meter. The earlier fill needs no price.</span>
          </label>
        {/if}
      </div>
    {/if}

    <fieldset class="grid gap-1.5">
      <legend class={cn(overline, "mb-1.5")}>Price <span class="normal-case">· {currency}, optional</span></legend>
      <div class="flex flex-wrap items-center gap-2">
        <Segmented bind:value={draft.price_kind} options={price_kinds} label="Price is" />
        <Input
          bind:value={draft.price}
          inputmode="decimal"
          autocomplete="off"
          class="w-32 font-mono tabular-nums"
          aria-label={draft.price_kind === PriceKind.TOTAL ? "Total paid" : "Price per litre"}
        />
      </div>
      {#if other_price}<span class="text-2xs text-foreground/65">{other_price}</span>{/if}
    </fieldset>

    <div class="grid gap-1.5">
      <label class="grid gap-1.5">
        <span class={overline}>Station</span>
        <Input bind:value={draft.station} maxlength={60} autocomplete="off" placeholder="Optional" />
      </label>
      {#if station_matches.length > 0}
        <div class="flex flex-wrap gap-1" role="group" aria-label="Stations you used before">
          {#each station_matches as station (station)}
            <Button size="sm" variant="quiet" class="bg-foreground/6" onclick={() => (draft.station = station)}>{station}</Button>
          {/each}
        </div>
      {/if}
    </div>

    {#if tried && (error ?? save_error)}
      <p class="text-ui text-error" role="alert">{error ?? save_error}</p>
    {/if}

    <div class="flex flex-wrap items-center gap-2">
      {#if editing}
        <Button variant="quiet" onclick={ondelete}><Trash />Delete</Button>
      {/if}
      <span class="flex-1"></span>
      <Button variant="quiet" onclick={oncancel}>Cancel</Button>
      <Button variant="primary" type="submit">Save</Button>
    </div>
  </div>
</form>
