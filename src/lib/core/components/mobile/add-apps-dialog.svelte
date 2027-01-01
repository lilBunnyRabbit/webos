<script lang="ts">
  import kernel, { search_apps, type AppId, type AppsService, type DialogProps } from "$lib/core/api";
  import { MagnifyingGlass as MagnifyingGlassIcon } from "phosphor-svelte";
  import { SvelteSet } from "svelte/reactivity";
  import ShortcutIcon from "../files/shortcut-icon.svelte";
  import { Button, Checkbox, Input } from "../ui";

  /** `pinned`: the apps with a shortcut on home already, marked and not offered again. */
  let { pinned, resolve }: DialogProps<AppId[]> & { pinned: ReadonlySet<AppId> } = $props();

  const apps = $derived(kernel.service<AppsService>("apps"));
  let query = $state("");
  const shown = $derived(search_apps(apps.listings({ installed: true }), query));
  const picked = new SvelteSet<AppId>();
</script>

<!-- svelte-ignore a11y_autofocus -- the sheet takes the focus a modal gives its first field, which would raise the phone's keyboard over the list. -->
<div
  class="flex h-[min(44rem,calc(100dvh-4rem-env(safe-area-inset-top)))] w-[min(28rem,calc(100vw-1rem))] flex-col rounded-2xl bg-background-lighter pt-6 shadow-popover outline-none"
  tabindex="-1"
  autofocus
>
  <div class="flex flex-col gap-3 px-4 pb-3">
    <h2 class="text-base font-semibold">Add apps</h2>
    <Input bind:value={query} size="lg" class="[&_input]:h-11" type="search" placeholder="Search apps" aria-label="Search apps" enterkeyhint="search">
      {#snippet leading()}<MagnifyingGlassIcon weight="bold" />{/snippet}
    </Input>
  </div>

  <ul class="min-h-0 flex-1 overflow-y-auto overscroll-contain border-y border-foreground/8 px-2 py-1">
    {#each shown as app (app.id)}
      {@const on_home = pinned.has(app.id)}
      <li>
        <label class={["flex min-h-14 items-center gap-3 rounded-xl px-2 py-1.5", on_home ? "text-foreground/65" : "cursor-pointer active:bg-foreground/8"]}>
          <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-background-light shadow-raised ring-1 ring-foreground/10">
            <ShortcutIcon app_id={app.id} badge={false} class="size-5.5" />
          </span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="truncate text-base">{app.name}</span>
            {#if on_home}<span class="text-xs">On home screen</span>{/if}
          </span>
          <Checkbox
            class="mr-1 size-5.5"
            disabled={on_home}
            checked={on_home || picked.has(app.id)}
            onchange={() => picked.delete(app.id) || picked.add(app.id)}
          />
        </label>
      </li>
    {:else}
      <li class="px-2 py-4 text-sm text-foreground/65">No installed app matches</li>
    {/each}
  </ul>

  <div class="flex items-center gap-2 p-3">
    <p class="flex-1 px-1 text-sm text-foreground/65" role="status">{picked.size > 0 ? `${picked.size} selected` : ""}</p>
    <Button size="lg" class="h-11" variant="quiet" onclick={() => resolve(null)}>Cancel</Button>
    <Button size="lg" class="h-11 px-6" variant="primary" onclick={() => resolve([...picked])}>Done</Button>
  </div>
</div>
