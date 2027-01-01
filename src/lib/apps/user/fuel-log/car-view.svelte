<script lang="ts">
  import { Button, Section } from "$lib/core/components/ui";
  import { ClockCounterClockwise, GasPump, Plus, Question } from "phosphor-svelte";
  import { BarChart, LineChart, type ChartTick } from "$kit/components/chart";
  import {
    consumption_by_month_of_year,
    consumption_per_month,
    format_consumption,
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
    type Interval,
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

  const first_full = $derived(fills.find((fill) => fill.full));

  function state_of(fill: Fill) {
    if (fill.missed && fill.id !== fills[0].id) return { label: fill.full ? "Missed fill-up before" : "Partial fill", note: fill.full ? "Counting starts again here" : "Missed fill-up before" };
    if (!fill.full) return { label: "Partial fill", note: "Counts in the next tank" };
    if (fill === first_full) return { label: "Starting point", note: "Counting starts here" };
    if (restarts.has(fill.id)) return { label: "New starting point", note: "After a missed fill-up" };
    return { label: "Full tank", note: "No distance to measure" };
  }

  function details_of(fill: Fill, interval: Interval | undefined) {
    const total = total_of(fill);
    const per_litre = per_litre_of(fill);
    return [
      ...(interval ? [{ label: "Driven", value: format_km(interval.km) }] : []),
      { label: "Fuel", value: format_litres(fill.litres) },
      ...(total === null ? [] : [{ label: "Paid", value: money(total) }]),
      ...(interval && interval.cost !== null ? [{ label: "Cost per 100 km", value: money((interval.cost / interval.km) * 100) }] : []),
      ...(per_litre === null ? [] : [{ label: "Price per litre", value: format_unit_price(per_litre, currency) }]),
      { label: "Odometer", value: format_km(fill.odometer) },
    ];
  }

  function comparison_of(interval: Interval) {
    if (stats.average === null || intervals.length < 2) return null;
    const difference = Math.round((interval.l_per_100 - stats.average) * 10) / 10;
    if (difference === 0) return { text: "Same as average", tone: "text-foreground/65" };
    const amount = format_consumption(Math.abs(difference));
    return difference > 0 ? { text: `${amount} above average`, tone: "text-error" } : { text: `${amount} below average`, tone: "text-success" };
  }

  function index_ticks(count: number, text: (i: number) => string): ChartTick[] {
    if (count === 0) return [];
    const at = count > 4 ? [0, Math.floor((count - 1) / 2), count - 1] : [0, count - 1];
    return [...new Set(at)].map((i) => ({ at: i, text: text(i), align: i === 0 ? "start" : i === count - 1 ? "end" : "center" }));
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
            series={[
              {
                id: "consumption",
                name: "Litres per 100 km",
                color: "primary",
                values: intervals.map((interval) => interval.l_per_100),
                breaks: intervals.map((interval) => interval.after_gap),
              },
            ]}
            from_zero={false}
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
              series={[{ id: "price", name: "Price per litre", color: "primary", values: priced.map((fill) => per_litre_of(fill)!) }]}
              from_zero={false}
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

    <Section title="Fills" description="Newest first. Open one to fix or delete it." flush>
      <ul class="grid gap-3">
        {#each newest_first.slice(0, shown) as fill (fill.id)}
          {@const interval = by_fill.get(fill.id)}
          {@const details = details_of(fill, interval)}
          {@const comparison = interval ? comparison_of(interval) : null}
          <li class="overflow-hidden rounded-xl bg-background-light ring-1 ring-foreground/8">
            <button
              type="button"
              class="grid w-full gap-5 p-4 text-left hover:bg-foreground/4 focus-visible:rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cottontail @md:p-5"
              onclick={() => onedit(fill)}
            >
              <span class="flex items-start justify-between gap-4">
                <span class="grid min-w-0 gap-1">
                  <span class="text-base font-semibold">{format_day(fill.at, now)}</span>
                  {#if fill.station}<span class="text-ui text-foreground/65">{fill.station}</span>{/if}
                </span>
                <span class="grid shrink-0 justify-items-end gap-1 text-right">
                  {#if interval}
                    <span class="flex items-baseline gap-1.5"><span class="text-2xl leading-6 font-semibold tabular-nums">{format_consumption(interval.l_per_100)}</span><span class="text-ui text-foreground/65">L/100 km</span></span>
                    {#if comparison}<span class="text-ui {comparison.tone}">{comparison.text}</span>{/if}
                  {:else}
                    {@const state = state_of(fill)}
                    <span class="text-ui font-medium">{state.label}</span>
                    <span class="max-w-36 text-2xs text-foreground/65 @md:max-w-none">{state.note}</span>
                  {/if}
                </span>
              </span>
              <span class="grid grid-cols-2 gap-4 {details.length === 4 ? '' : '@sm:grid-cols-3'} @3xl:grid-cols-6">
                {#each details as detail (detail.label)}
                  <span class="grid gap-0.5">
                    <span class="text-2xs text-foreground/65">{detail.label}</span>
                    <span class="text-sm tabular-nums">{detail.value}</span>
                  </span>
                {/each}
              </span>
            </button>
            {#if hints.has(fill.id)}
              <div class="grid gap-3 border-t border-foreground/8 bg-primary/8 p-4 text-ui @md:px-5">
                <span class="flex items-start gap-2"><Question class="mt-0.5 size-4 shrink-0 text-primary" />Missed a fill-up? This tank reads far below your others.</span>
                <span class="flex flex-wrap gap-2">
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
