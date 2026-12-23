<script lang="ts">
  import { Button, Section } from "$lib/core/components/ui";
  import { ClockCounterClockwise, GasPump, Plus, Question } from "phosphor-svelte";
  import BarChart from "./bar-chart.svelte";
  import LineChart from "./line-chart.svelte";
  import {
    consumption_by_month_of_year,
    consumption_per_month,
    format_consumption,
    format_difference,
    format_day,
    format_km,
    format_litres,
    format_money,
    format_unit_price,
    intervals_of,
    missed_hints,
    month_label,
    month_name,
    per_litre_of,
    RECENT,
    restarts_of,
    spend_per_month,
    stats_of,
    total_of,
    type Fill,
  } from "./log";

  interface Props {
    fills: Fill[];
    currency: string;
    now: number;
    onadd: () => void;
    onedit: (fill: Fill) => void;
    onmissed: (fill: Fill) => void;
    onchecked: (fill: Fill) => void;
  }

  let { fills, currency, now, onadd, onedit, onmissed, onchecked }: Props = $props();

  const PAGE = 30;
  const MONTHS = 12;
  let shown = $state(PAGE);

  const intervals = $derived(intervals_of(fills));
  const hints = $derived(missed_hints(intervals));
  const restarts = $derived(restarts_of(fills));
  const stats = $derived(stats_of(fills, intervals));
  const by_fill = $derived(new Map(intervals.map((interval) => [interval.to.id, interval])));
  const newest_first = $derived([...fills].reverse());
  const months = $derived(spend_per_month(fills, now, MONTHS));
  const monthly = $derived(consumption_per_month(intervals, now, MONTHS));
  const by_month = $derived(consumption_by_month_of_year(intervals));
  const month_ticks = $derived([2, 5, 8, 11].map((i) => ({ at: i, text: month_label(months[i].month) })));
  const priced = $derived(fills.filter((fill) => fill.price));
  const money = (amount: number) => format_money(amount, currency);

  const tiles = $derived([
    { label: "Average", value: stats.average === null ? "–" : `${format_consumption(stats.average)} L/100 km`, lead: true },
    { label: `Last ${RECENT} tanks`, value: stats.recent === null ? "–" : `${format_consumption(stats.recent)} L/100 km`, lead: false },
    { label: "Last tank", value: stats.last === null ? "–" : `${format_consumption(stats.last)} L/100 km`, lead: false },
    { label: "Cost per 100 km", value: stats.cost_per_100 === null ? "–" : money(stats.cost_per_100), lead: false },
    { label: "Distance", value: format_km(stats.km), lead: false },
    { label: "Fuel", value: format_litres(stats.litres), lead: false },
    { label: "Spent", value: money(stats.spent), lead: false },
  ]);

  const COLUMNS = "3.5rem 3rem 5rem minmax(0,1fr) 4.5rem 4.5rem 4.5rem 4.5rem 4.5rem";
  const first_full = $derived(fills.find((fill) => fill.full));
  type RowKind = "interval" | "missed" | "partial" | "start" | "restart" | "full";
  const KIND_LABEL: Record<RowKind, string> = { interval: "", missed: "Gap", partial: "Partial", start: "Start", restart: "New start", full: "Full" };

  function row_of(fill: Fill) {
    const interval = by_fill.get(fill.id) ?? null;
    const missed = fill.missed && fill.id !== fills[0].id;
    const kind: RowKind = missed ? "missed" : !fill.full ? "partial" : interval ? "interval" : fill === first_full ? "start" : restarts.has(fill.id) ? "restart" : "full";
    const difference = interval && stats.average !== null && intervals.length >= 2 ? interval.l_per_100 - stats.average : null;
    const cost_per_100 = interval && interval.cost !== null ? (interval.cost / interval.km) * 100 : null;
    const note = kind === "restart" ? "After a missed fill-up" : kind !== "missed" ? "" : fill.full ? "Missed fill-up before" : "Partial, missed fill-up before";
    return { interval, kind, note, difference, cost_per_100, total: total_of(fill), per_litre: per_litre_of(fill) };
  }

  function difference_tone(difference: number) {
    const rounded = Math.round(difference * 10);
    return rounded > 0 ? "text-error" : rounded < 0 ? "text-success" : "text-foreground/65";
  }

  function index_ticks(count: number, text: (i: number) => string) {
    if (count === 0) return [];
    const at = count > 4 ? [0, Math.floor((count - 1) / 2), count - 1] : [0, count - 1];
    return [...new Set(at)].map((i) => ({ at: i, text: text(i) }));
  }
</script>

<div class="mx-auto grid max-w-4xl gap-6 p-4 @md:p-6">
  {#if fills.length === 0}
    <div class="grid justify-items-center gap-3 rounded-2xl bg-background-light px-4 py-8 text-center ring-1 ring-foreground/8">
      <GasPump class="size-8 text-primary" />
      <p class="max-w-sm text-ui text-foreground/80">Fill up to the brim and log it here with the odometer reading. From the next full tank on, you see the litres per 100 km.</p>
      <Button variant="primary" onclick={onadd}><Plus weight="bold" />Add fill</Button>
    </div>
  {:else}
    <div class="grid grid-cols-2 gap-2 @lg:grid-cols-4">
      {#each tiles as tile (tile.label)}
        <div class="rounded-lg bg-background-light px-3 py-2 ring-1 ring-foreground/8 {tile.lead ? 'col-span-2' : ''}">
          <div class="text-2xs tracking-wide text-foreground/65 uppercase">{tile.label}</div>
          <div class="truncate font-mono tabular-nums {tile.lead ? 'text-lg text-primary' : 'text-sm'}">{tile.value}</div>
        </div>
      {/each}
    </div>

    {#if intervals.length === 0}
      <p class="text-center text-ui text-foreground/65">
        {fills.some((fill) => fill.full) ? "Log the next full tank to see the first litres per 100 km." : "Log a full tank first: it's where counting starts."}
      </p>
    {:else if stats.pending > 0}
      <p class="text-center text-ui text-foreground/65">{format_litres(stats.pending)} in partial fills count toward the next full tank.</p>
    {/if}

    <Section title="Litres per 100 km" description="Each full tank, oldest first. The line breaks at a missed fill-up.">
      <div class="p-3">
        {#if intervals.length > 1}
          <LineChart
            values={intervals.map((interval) => interval.l_per_100)}
            breaks={intervals.map((interval) => interval.after_gap)}
            titles={intervals.map((interval) => `${format_day(interval.to.at, now)}: ${format_consumption(interval.l_per_100)} L/100 km over ${format_km(interval.km)}`)}
            ticks={index_ticks(intervals.length, (i) => format_day(intervals[i].to.at, now))}
            level={stats.average === null ? null : { value: stats.average, label: `Average ${format_consumption(stats.average)}` }}
            format={format_consumption}
            label="Litres per 100 km per full tank"
          />
        {:else}
          <p class="py-6 text-center text-ui text-foreground/65">The line starts after two full tanks.</p>
        {/if}
      </div>
    </Section>

    <div class="grid gap-6 @3xl:grid-cols-2">
      <Section title="Litres per 100 km per month" description="The last {MONTHS} months, by the fill that closes each tank.">
        <div class="p-3">
          {#if monthly.some((m) => m.l_per_100 !== null)}
            <BarChart
              values={monthly.map((m) => m.l_per_100 ?? 0)}
              titles={monthly.map((m) => `${month_label(m.month, true)}: ${m.l_per_100 === null ? "no full tank" : `${format_consumption(m.l_per_100)} L/100 km`}`)}
              ticks={month_ticks}
              format={format_consumption}
              label="Litres per 100 km per month"
            />
          {:else}
            <p class="py-6 text-center text-ui text-foreground/65">No full tank closed in the last {MONTHS} months.</p>
          {/if}
        </div>
      </Section>

      <Section title="Spend per month" description="The last {MONTHS} months.">
        <div class="p-3">
          {#if months.some((m) => m.spent > 0)}
            <BarChart
              values={months.map((m) => m.spent)}
              titles={months.map((m) => `${month_label(m.month, true)}: ${money(m.spent)}`)}
              ticks={month_ticks}
              format={(value) => format_money(value, currency, true)}
              label="Spend per month"
            />
          {:else}
            <p class="py-6 text-center text-ui text-foreground/65">Add a price to a fill to see what you spend.</p>
          {/if}
        </div>
      </Section>

      <Section title="Price per litre" description="Each fill with a price." class={by_month ? "" : "@3xl:col-span-2"}>
        <div class="p-3">
          {#if priced.length > 1}
            <LineChart
              values={priced.map((fill) => per_litre_of(fill)!)}
              titles={priced.map((fill) => `${format_day(fill.at, now)}: ${format_unit_price(per_litre_of(fill)!, currency)}${fill.station ? ` at ${fill.station}` : ""}`)}
              ticks={index_ticks(priced.length, (i) => format_day(priced[i].at, now))}
              format={(value) => format_unit_price(value, currency)}
              label="Price per litre per fill"
            />
          {:else}
            <p class="py-6 text-center text-ui text-foreground/65">The trend starts after two fills with a price.</p>
          {/if}
        </div>
      </Section>

      {#if by_month}
        {@const values = by_month}
        <Section title="By month of year" description="Every January together, every February together, across the years.">
          <div class="p-3">
            <BarChart
              values={values.map((value) => value ?? 0)}
              titles={values.map((value, i) => `${month_name(i)}: ${value === null ? "no full tank" : `${format_consumption(value)} L/100 km`}`)}
              ticks={[0, 3, 6, 9].map((i) => ({ at: i, text: month_name(i) }))}
              format={format_consumption}
              label="Litres per 100 km by month of year"
            />
          </div>
        </Section>
      {/if}
    </div>

    <Section title="Fills" description="Newest first, each full tank with its litres per 100 km and the difference from the average. Click one to fix it or delete it.">
      <div class="hidden grid-cols-(--fill-columns) gap-x-3 px-4 pt-3 pb-1.5 text-2xs tracking-wide text-foreground/65 uppercase @3xl:grid" style:--fill-columns={COLUMNS}>
        <span class="text-right">L/100 km</span><span class="text-right">Avg</span><span>Date</span><span>Station</span>
        <span class="text-right">Driven</span><span class="text-right">Litres</span><span class="text-right">Per litre</span><span class="text-right">Paid</span><span class="text-right">Per 100 km</span>
      </div>
      <ul class="divide-y divide-foreground/8">
        {#each newest_first.slice(0, shown) as fill (fill.id)}
          {@const row = row_of(fill)}
          <li class="grid">
            <button
              type="button"
              class="grid w-full grid-cols-[3.5rem_minmax(0,1fr)_auto] gap-x-3 px-4 py-2.5 text-left hover:bg-foreground/4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cottontail @3xl:grid-cols-(--fill-columns) @3xl:items-baseline"
              style:--fill-columns={COLUMNS}
              onclick={() => onedit(fill)}
            >
              {#if row.interval}
                <span class="row-span-3 grid content-start justify-items-end @3xl:contents">
                  <span class="text-right font-mono text-base leading-5 tabular-nums">{format_consumption(row.interval.l_per_100)}</span>
                  <span class="text-right font-mono text-2xs tabular-nums {row.difference === null ? 'text-foreground/65' : difference_tone(row.difference)}">
                    {row.difference === null ? "" : format_difference(row.difference)}
                  </span>
                </span>
              {:else}
                <span class="row-span-3 pt-0.5 text-right text-2xs text-foreground/65 @3xl:col-span-2 @3xl:pt-0">{KIND_LABEL[row.kind]}</span>
              {/if}
              <span class="grid">
                <span class="text-ui leading-5 font-medium">{format_day(fill.at, now)}</span>
                <span class="hidden font-mono text-2xs text-foreground/65 tabular-nums @3xl:block">{format_km(fill.odometer)}</span>
              </span>
              <span class="text-right font-mono text-ui leading-5 tabular-nums @3xl:hidden">{row.total === null ? "" : money(row.total)}</span>
              <span class="col-span-2 grid min-w-0 @3xl:col-span-1">
                {#if fill.station}<span class="truncate text-2xs text-foreground/65 @3xl:text-ui @3xl:text-foreground/80" title={fill.station}>{fill.station}</span>{/if}
                {#if row.note}<span class="text-2xs text-foreground/65">{row.note}</span>{/if}
              </span>
              <span class="col-span-2 mt-0.5 flex flex-wrap gap-x-2.5 font-mono text-2xs text-foreground/65 tabular-nums @3xl:hidden">
                <span>{row.interval ? `${format_km(row.interval.km)} driven` : format_km(fill.odometer)}</span>
                <span>{format_litres(fill.litres)}</span>
                {#if row.per_litre !== null}<span>{format_unit_price(row.per_litre, currency)}/L</span>{/if}
                {#if row.cost_per_100 !== null}<span>{money(row.cost_per_100)}/100 km</span>{/if}
              </span>
              <span class="hidden text-right font-mono text-2xs tabular-nums @3xl:block">{row.interval ? format_km(row.interval.km) : "–"}</span>
              <span class="hidden text-right font-mono text-2xs tabular-nums @3xl:block">{format_litres(fill.litres)}</span>
              <span class="hidden text-right font-mono text-2xs tabular-nums @3xl:block">{row.per_litre === null ? "–" : format_unit_price(row.per_litre, currency)}</span>
              <span class="hidden text-right font-mono text-2xs tabular-nums @3xl:block">{row.total === null ? "–" : money(row.total)}</span>
              <span class="hidden text-right font-mono text-2xs tabular-nums @3xl:block">{row.cost_per_100 === null ? "–" : money(row.cost_per_100)}</span>
            </button>
            {#if hints.has(fill.id)}
              <div class="mx-4 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-primary/8 px-3 py-2 text-2xs text-foreground/80">
                <span class="flex min-w-0 grow basis-56 items-center gap-2"><Question class="size-4 shrink-0 text-primary" />Missed a fill-up? This tank reads far below your others.</span>
                <span class="flex flex-wrap gap-1.5">
                  <Button size="sm" onclick={() => onmissed(fill)}>Yes, leave it out</Button>
                  <Button size="sm" onclick={() => onchecked(fill)}>No, it's right</Button>
                </span>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
      {#if fills.length > shown}
        <div class="flex justify-center pb-2">
          <Button variant="quiet" size="sm" onclick={() => (shown += PAGE)}><ClockCounterClockwise />Show older ({fills.length - shown} more)</Button>
        </div>
      {/if}
    </Section>
  {/if}
</div>
