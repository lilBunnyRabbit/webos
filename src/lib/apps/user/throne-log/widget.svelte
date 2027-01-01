<script lang="ts">
  import kernel, { type AppsService, type WidgetProps, type WindowsService } from "$lib/core/api";
  import { Button, IconButton } from "$lib/core/components/ui";
  import { app_data_path, json_file } from "$lib/core/contexts/app";
  import { cn } from "$lib/core/utils";
  import { Ticker } from "$lib/core/utils/ticker.svelte";
  import { Play, Stop } from "phosphor-svelte";
  import { TINT } from "$kit/components/badge-picker";
  import { INK } from "./colors";
  import { APP_ID, clock_time, EMPTY_FILE, format_clock, LOG_FILE, LogFileSchema, is_overlong, running_of, start_timer, stats_of, stop_timer, visits_of } from "./log";

  let { props, size }: WidgetProps = $props();

  const windows = $derived(kernel.service<WindowsService>("windows"));
  const apps = $derived(kernel.service<AppsService>("apps"));

  const file = json_file(app_data_path(APP_ID, LOG_FILE), EMPTY_FILE, LogFileSchema);
  $effect(() => () => file.release());

  const wanted = $derived(typeof props.profile === "string" ? props.profile : null);
  const profile = $derived(wanted ? (file.value.profiles.find((p) => p.id === wanted) ?? null) : (file.value.profiles[0] ?? null));
  const running = $derived(profile ? running_of(file.value, profile.id) : null);

  const clock = new Ticker(
    () => !windows.page_hidden,
    () => (running ? 1000 : 60_000)
  );

  const today = $derived(profile ? stats_of(visits_of(file.value, profile.id), clock.now).today : 0);

  function toggle() {
    if (!profile || !file.ready) return;
    const now = Date.now();
    if (running && is_overlong(running, now)) {
      apps.launch(APP_ID, { profile: profile.id, finish: true });
      return;
    }
    file.value = running ? stop_timer(file.value, profile.id, now, crypto.randomUUID()).file : start_timer(file.value, profile.id, now);
  }

  function open() {
    apps.launch(APP_ID, profile ? { profile: profile.id } : {});
  }
</script>

{#if profile}
  {@const label = running ? "Stop and save" : "Start"}
  {#if size.h < 2}
    <div class="flex h-full items-center gap-2 px-3">
      <button type="button" class="flex min-w-0 flex-1 items-center gap-2 text-left" onclick={open} title="Open Throne Log">
        <span class={cn("grid size-8 shrink-0 place-items-center rounded-full text-base", TINT[profile.color])} aria-hidden="true">{profile.emoji}</span>
        <span class="grid min-w-0">
          <span class="truncate text-2xs font-medium text-foreground/65">{profile.name}</span>
          {#if running}
            <span class={cn("font-mono text-lg leading-tight tabular-nums", INK[profile.color])}>{format_clock(clock.now - running.start)}</span>
          {:else}
            <span class="font-mono text-lg leading-tight tabular-nums">{today} <span class="text-2xs text-foreground/65">today</span></span>
          {/if}
        </span>
      </button>
      <IconButton {label} variant={running ? "primary" : "secondary"} disabled={!file.ready} onclick={toggle}>
        {#if running}<Stop weight="fill" />{:else}<Play weight="fill" />{/if}
      </IconButton>
    </div>
  {:else}
    <div class="@container flex h-full flex-col justify-between gap-2 p-3">
      <button type="button" class="grid min-w-0 gap-1 text-left" onclick={open} title="Open Throne Log">
        <span class="flex min-w-0 items-center gap-2">
          <span class={cn("grid size-7 shrink-0 place-items-center rounded-full text-sm", TINT[profile.color])} aria-hidden="true">{profile.emoji}</span>
          <span class="truncate text-2xs font-medium text-foreground/65">{profile.name}</span>
        </span>
        {#if running}
          <span class={cn("font-mono text-[clamp(1.5rem,16cqi,3rem)] leading-tight font-medium tabular-nums", INK[profile.color])}>{format_clock(clock.now - running.start)}</span>
          <span class="truncate font-mono text-2xs text-foreground/65 tabular-nums">since {clock_time(running.start)}</span>
        {:else}
          <span class="font-mono text-[clamp(1.5rem,16cqi,3rem)] leading-tight font-medium tabular-nums">{today}</span>
          <span class="truncate text-2xs text-foreground/65">{today === 1 ? "visit" : "visits"} today</span>
        {/if}
      </button>
      <Button variant={running ? "primary" : "secondary"} size="sm" class="w-full" disabled={!file.ready} onclick={toggle}>
        {#if running}<Stop weight="fill" />{:else}<Play weight="fill" />{/if}{label}
      </Button>
    </div>
  {/if}
{:else if file.ready}
  <div class="grid h-full content-center justify-items-start gap-2 p-3">
    <p class="text-ui text-foreground/65">{wanted ? "This profile is gone." : "No profiles yet."}</p>
    <Button size="sm" onclick={open}>Open Throne Log</Button>
  </div>
{/if}
