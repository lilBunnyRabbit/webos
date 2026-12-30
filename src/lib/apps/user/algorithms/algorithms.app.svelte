<script lang="ts">
  import kernel, { NotificationType, type ClipboardService, type FilesService, type NotificationsService } from "$lib/core/api";
  import { is_system_path, is_temporary_path } from "$lib/core/api/services/files/hierarchy";
  import { base_name, parent_path } from "$lib/core/api/services/files/path";
  import { RouteKind, route_url } from "$lib/core/api/services/router/route";
  import { DownloadButton, OpenButton } from "$lib/core/components/device";
  import { EmptyState, IconButton, SideNav, Spinner, Toolbar } from "$lib/core/components/ui";
  import { get_app_context } from "$lib/core/contexts/app";
  import { cn, error_message } from "$lib/core/utils";
  import {
    Cpu as CpuIcon,
    FileZip as FileZipIcon,
    FloppyDisk as FloppyDiskIcon,
    Graph as GraphIcon,
    LinkSimple as LinkSimpleIcon,
    MagnifyingGlass as MagnifyingGlassIcon,
    MathOperations as MathOperationsIcon,
    Polygon as PolygonIcon,
    PuzzlePiece as PuzzlePieceIcon,
    SortAscending as SortAscendingIcon,
    Stack as StackIcon,
    Table as TableIcon,
    TextAa as TextAaIcon,
    TreeStructure as TreeStructureIcon,
    WarningCircle as WarningCircleIcon,
  } from "phosphor-svelte";
  import { onMount, untrack, type Component } from "svelte";
  import { z } from "zod";
  import { empty_storage, storage_schema } from "./storage";
  import AlgorithmPage from "./algorithm-page.svelte";
  import { CATALOG, entry_for, Group, GROUP_NAMES, in_group } from "./catalog";
  import { clean_params, type Definition, type Params } from "./engine/definition";
  import { ALGO_EXTENSION, parse_algo_file, serialize_algo_file } from "./engine/file";
  import { resolve_input } from "./engine/resolve";
  import type { AlgorithmsProps } from "./props";
  import { definition_for } from "./registry";
  import { report_error } from "$kit/utils/report-error";

  const props: AlgorithmsProps = $props();
  const { app_id, window: win, storage } = get_app_context();
  const files = $derived(kernel.service<FilesService>("files"));
  const notifications = $derived(kernel.service<NotificationsService>("notifications"));
  const clipboard = $derived(kernel.service<ClipboardService>("clipboard"));

  const GROUP_ICONS: Record<Group, Component> = {
    [Group.SORTING]: SortAscendingIcon,
    [Group.TREES]: TreeStructureIcon,
    [Group.GRAPHS]: GraphIcon,
    [Group.STRUCTURES]: StackIcon,
    [Group.COMPRESSION]: FileZipIcon,
    [Group.STRINGS]: TextAaIcon,
    [Group.SEARCHING]: MagnifyingGlassIcon,
    [Group.DP]: TableIcon,
    [Group.BACKTRACKING]: PuzzlePieceIcon,
    [Group.MATH]: MathOperationsIcon,
    [Group.GEOMETRY]: PolygonIcon,
    [Group.OS]: CpuIcon,
  };
  const GROUP_ITEMS = Object.values(Group).map((group) => ({ value: group, label: GROUP_NAMES[group], icon: GROUP_ICONS[group], count: in_group(group).length }));

  const section = storage.window<string>("section", untrack(() => props.section ?? CATALOG[0].id), z.string());
  const inputs = storage.window<Record<string, unknown>>("inputs", {}, z.record(z.string(), z.unknown()));
  const all_params = storage.window<Record<string, Params>>("params", {}, z.record(z.string(), z.record(z.string(), z.union([z.number(), z.string()]))));
  const prefs = storage.file("storage.json", empty_storage(), storage_schema);

  let path = $state<string | null>(untrack(() => props.path ?? null));
  let loaded = $state.raw<{ id: string; definition: Definition } | null>(null);
  let failed = $state<string | null>(null);

  const entry = $derived(entry_for(section.value) ?? CATALOG[0]);
  const group = $derived(entry.group);
  const algorithms = $derived(in_group(group));
  const definition = $derived(loaded?.id === entry.id ? loaded.definition : null);

  $effect(() => {
    const id = entry.id;
    let current = true;
    failed = null;
    definition_for(id)
      .then((found) => {
        if (!current) return;
        if (!found) failed = "This algorithm isn't here.";
        else loaded = { id, definition: found };
      })
      .catch((reason) => {
        if (current) failed = error_message(reason);
      });
    return () => {
      current = false;
    };
  });

  const input = $derived(definition ? resolve_input(definition, inputs.value[entry.id]).value : undefined);
  const params = $derived(definition ? clean_params(definition.params, all_params.value[entry.id]) : {});

  // The props schema takes any id, so the catalog stays out of the boot chunk (ADR-049).
  const unknown_section = untrack(() => props.section !== undefined && !entry_for(props.section));

  untrack(() => {
    if (!unknown_section && props.input !== undefined) inputs.value = { ...inputs.value, [props.section ?? section.value]: props.input };
    if (!unknown_section && props.params) all_params.value = { ...all_params.value, [props.section ?? section.value]: props.params };
    if (props.path) void open_path(props.path);
  });

  onMount(() => {
    if (!unknown_section) return;
    section.value = CATALOG[0].id;
    notifications.notify(app_id, {
      type: NotificationType.WARNING,
      title: "Algorithm not found",
      message: `There's no "${props.section}" here, so ${CATALOG[0].name} opened instead.`,
    });
  });

  function change(next_input: unknown, next_params: Params) {
    inputs.value = { ...inputs.value, [entry.id]: $state.snapshot(next_input) };
    all_params.value = { ...all_params.value, [entry.id]: next_params };
  }

  function pick_group(next: Group) {
    if (next !== group) section.value = in_group(next)[0].id;
  }

  async function open_path(target: string) {
    try {
      const file = await files.get_file(target);
      const parsed = file ? parse_algo_file(await file.text()) : null;
      if (!parsed || !entry_for(parsed.algorithm)) throw new Error("This isn't an algorithm file Algorithms can read.");
      inputs.value = { ...inputs.value, [parsed.algorithm]: parsed.input };
      if (parsed.params) all_params.value = { ...all_params.value, [parsed.algorithm]: parsed.params };
      section.value = parsed.algorithm;
      path = target;
      if (!is_temporary_path(target)) prefs.value.folder = parent_path(target);
    } catch (reason) {
      report_error(app_id, "Couldn't open the file", reason);
    }
  }

  const content = () => serialize_algo_file({ version: 1, algorithm: entry.id, input: $state.snapshot(input), ...(Object.keys(params).length ? { params } : {}) });

  async function save() {
    if (!definition) return;
    let target = path && !is_system_path(path) ? path : null;
    if (!target) {
      const chosen = await win.pick_save({ name: `${entry.id}${ALGO_EXTENSION}`, accept: [ALGO_EXTENSION], start_path: prefs.value.folder, title: "Save the input" });
      if (!chosen) return;
      target = chosen.toLowerCase().endsWith(ALGO_EXTENSION) ? chosen : `${chosen}${ALGO_EXTENSION}`;
    }
    try {
      const directory = await files.get_directory(parent_path(target));
      if (!directory) throw new Error(`Folder not found: ${parent_path(target)}`);
      await files.create_file(directory, base_name(target), { content: content(), overwrite: true });
      path = target;
      prefs.value.folder = parent_path(target);
    } catch (reason) {
      report_error(app_id, "Couldn't save", reason);
    }
  }

  async function share() {
    const link = route_url({
      kind: RouteKind.SOLO,
      id: app_id,
      props: { section: entry.id, input: $state.snapshot(input) as AlgorithmsProps["input"], ...(Object.keys(params).length ? { params } : {}) },
    });
    try {
      await clipboard.copy_text(link);
      notifications.notify(app_id, { type: NotificationType.INFO, title: "Link copied", message: `Opens ${entry.name} on its own, with this input.` });
    } catch (reason) {
      report_error(app_id, "Couldn't copy the link", reason);
    }
  }

  $effect(() => win.set_title(path ? base_name(path) : entry.name));
</script>

<div class="flex h-full flex-col @2xl:flex-row">
  <SideNav label="Groups" items={GROUP_ITEMS} bind:value={() => group, pick_group} />
  <div class="flex min-h-0 min-w-0 flex-1 flex-col">
    <Toolbar class="flex-nowrap">
      <nav class="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="{GROUP_NAMES[group]} algorithms">
        {#each algorithms as item (item.id)}
          <button
            type="button"
            aria-current={item.id === entry.id ? "page" : undefined}
            class={cn(
              "h-7 shrink-0 rounded-md px-2.5 text-ui font-medium whitespace-nowrap transition-colors duration-150 pointer-coarse:h-9",
              item.id === entry.id ? "bg-primary/15 text-primary" : "text-foreground/80 hover:bg-foreground/6 hover:text-foreground"
            )}
            onclick={() => (section.value = item.id)}
          >
            {item.name}
          </button>
        {/each}
      </nav>
      <div class="flex shrink-0 items-center gap-0.5 border-l border-foreground/8 pl-1.5">
        <OpenButton
          icon_only
          size="sm"
          variant="quiet"
          label="Open an input"
          accept={[ALGO_EXTENSION]}
          start_path={path ? parent_path(path) : prefs.value.folder}
          onopen={([target]) => void open_path(target)}
        />
        <IconButton label="Save" size="sm" disabled={!definition} onclick={save}><FloppyDiskIcon weight="bold" /></IconButton>
        <DownloadButton icon_only size="sm" variant="quiet" disabled={!definition} results={() => ({ name: `${entry.id}${ALGO_EXTENSION}`, blob: new Blob([content()]) })} />
        <IconButton label="Copy a link to this input" size="sm" disabled={!definition} onclick={share}><LinkSimpleIcon weight="bold" /></IconButton>
      </div>
    </Toolbar>
    <div class="min-h-0 flex-1 overflow-y-auto @4xl:overflow-hidden">
      {#if failed}
        <EmptyState icon={WarningCircleIcon} tone="error" title="Couldn't load this algorithm" description={failed} />
      {:else if definition && input !== undefined}
        {#key entry.id}
          <AlgorithmPage {entry} {definition} {input} {params} onchange={change} />
        {/key}
      {:else}
        <div class="grid h-full place-items-center"><Spinner label="Loading" /></div>
      {/if}
    </div>
  </div>
</div>
