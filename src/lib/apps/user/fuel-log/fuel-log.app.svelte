<script lang="ts">
  import kernel, { type DialogsService } from "$lib/core/api";
  import { Button, EmptyState, IconButton, Select, Spinner, StatusBar, Toolbar } from "$lib/core/components/ui";
  import { app_data_path, get_app_context } from "$lib/core/contexts/app";
  import { Ticker } from "$lib/core/utils/ticker.svelte";
  import { Car as CarIcon, CurrencyCircleDollar, DotsThree, PencilSimple, Plus, Trash, Warning } from "phosphor-svelte";
  import { z } from "zod";
  import { currency_codes, currency_name } from "$lib/apps/user/iou/ledger";
  import CarView from "./car-view.svelte";
  import FillForm from "./fill-form.svelte";
  import {
    add_car,
    add_fill,
    car_name_taken,
    draft_of,
    EMPTY_FILE,
    fills_of,
    FuelFileSchema,
    LOG_FILE,
    new_draft,
    remove_car,
    remove_fill,
    rename_car,
    set_currency,
    set_start,
    stations_of,
    update_fill,
    type Car,
    type Fill,
    type FillDraft,
    type FillValues,
  } from "./log";

  type Editing = { kind: "fill"; id: string | null; car: string; draft: FillDraft } | { kind: "currency" };

  const { window: win, storage, app_id } = get_app_context();
  const dialogs = $derived(kernel.service<DialogsService>("dialogs"));

  const file = storage.file(LOG_FILE, EMPTY_FILE, FuelFileSchema);
  const selected_id = storage.window<string | null>("car", null, z.string().nullable());

  let editing = $state<Editing | null>(null);

  const cars = $derived(file.value.cars);
  const selected = $derived(cars.find((car) => car.id === selected_id.value) ?? cars[0] ?? null);
  const fills = $derived(selected ? fills_of(file.value, selected.id) : []);
  const stations = $derived(stations_of(file.value.fills));
  const currencies = $derived(currency_codes([file.value.currency]).map((code) => ({ value: code, label: `${code} · ${currency_name(code)}` })));

  const clock = new Ticker(() => win.is_visible, 60_000);

  function ask_name(title: string, initial = "", except?: string) {
    return win.prompt(title, {
      initial,
      placeholder: "Like Golf or the van",
      confirm_label: except ? "Rename" : "Add",
      validate: (value) => (car_name_taken(file.value, value, except) ? "Another car has that name" : null),
    });
  }

  async function new_car() {
    const name = await ask_name("New car");
    if (!name?.trim()) return;
    const id = crypto.randomUUID();
    file.value = add_car(file.value, name, id);
    selected_id.value = id;
    editing = null;
  }

  async function rename(car: Car) {
    const name = await ask_name("Rename car", car.name, car.id);
    if (name) file.value = rename_car(file.value, car.id, name);
  }

  async function delete_car(car: Car) {
    const count = fills_of(file.value, car.id).length;
    const ok = await win.confirm(`Delete “${car.name}”?`, {
      detail: count ? `The car and its ${count} ${count === 1 ? "fill are" : "fills are"} deleted.` : "The car is deleted.",
      confirm_label: "Delete",
      danger: true,
    });
    if (!ok) return;
    file.value = remove_car(file.value, car.id);
    if (selected_id.value === car.id) selected_id.value = null;
    editing = null;
  }

  function add(car: Car) {
    editing = { kind: "fill", id: null, car: car.id, draft: new_draft(fills_of(file.value, car.id), Date.now(), car.start ?? null) };
  }

  function edit_fill(car: Car, fill: Fill) {
    const earliest = fills_of(file.value, car.id)[0]?.id === fill.id;
    editing = { kind: "fill", id: fill.id, car: car.id, draft: draft_of(fill, file.value.currency, earliest ? (car.start ?? null) : null) };
  }

  function save(edit: Extract<Editing, { kind: "fill" }>, values: FillValues, start: number | null | undefined): string | null {
    if (!file.value.cars.some((car) => car.id === edit.car)) return "This car was deleted in another window, so the fill can't be saved.";
    if (edit.id && !file.value.fills.some((fill) => fill.id === edit.id)) return "This fill was deleted in another window, so the change can't be saved.";
    const next = edit.id ? update_fill(file.value, edit.id, values) : add_fill(file.value, edit.car, values, crypto.randomUUID());
    file.value = start === undefined ? next : set_start(next, edit.car, start);
    editing = null;
    return null;
  }

  async function delete_fill(id: string) {
    const ok = await win.confirm("Delete this fill?", { detail: "The litres per 100 km around it are worked out again.", confirm_label: "Delete", danger: true });
    if (!ok) return;
    file.value = remove_fill(file.value, id);
    editing = null;
  }

  function anchor_of(event: MouseEvent) {
    if (event.clientX || event.clientY) return { x: event.clientX, y: event.clientY };
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: rect.left, y: rect.bottom };
  }

  async function car_menu(car: Car, anchor: { x: number; y: number }) {
    const choice = await dialogs.menu(
      [
        { id: "rename", label: "Rename car", icon: PencilSimple },
        { id: "new", label: "New car", icon: Plus },
        { id: "currency", label: `Currency: ${file.value.currency}`, icon: CurrencyCircleDollar },
        { separator: true },
        { id: "delete", label: "Delete car", icon: Trash, danger: true },
      ],
      { anchor }
    );
    if (choice === "rename") await rename(car);
    else if (choice === "new") await new_car();
    else if (choice === "currency") editing = { kind: "currency" };
    else if (choice === "delete") await delete_car(car);
  }

  $effect(() =>
    win.on_back(() => {
      if (!editing) return false;
      editing = null;
      return true;
    })
  );

  $effect(() => win.set_title(selected?.name ?? null));
</script>

<div class="@container grid h-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto]">
  <Toolbar class="flex-nowrap">
    <div class="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto p-1 [scrollbar-width:none]" role="group" aria-label="Cars">
      {#each cars as car (car.id)}
        <Button
          variant="quiet"
          size="sm"
          pressed={selected?.id === car.id}
          class="max-w-40"
          onclick={() => ((selected_id.value = car.id), (editing = null))}
          oncontextmenu={(event) => {
            event.preventDefault();
            car_menu(car, anchor_of(event));
          }}
        >
          <span class="truncate">{car.name}</span>
        </Button>
      {/each}
    </div>
    {#if selected}
      <IconButton label="New car" size="sm" onclick={new_car}><Plus /></IconButton>
      <IconButton label="Car options" size="sm" onclick={(event) => car_menu(selected, anchor_of(event))}><DotsThree weight="bold" /></IconButton>
      <Button variant="primary" size="sm" disabled={editing !== null} onclick={() => add(selected)}><Plus weight="bold" />Add fill</Button>
    {/if}
  </Toolbar>

  <div class="flex min-h-0 flex-col">
    {#if file.error}
      <div class="flex items-center gap-2 border-b border-foreground/8 bg-warning/10 px-3 py-2 text-ui">
        <Warning weight="fill" class="size-4 shrink-0 text-warning" />
        <span class="min-w-0 flex-1">Your fuel log couldn't be read. The next change replaces it.</span>
      </div>
    {/if}

    <div class="min-h-0 flex-1 overflow-auto">
      {#if !file.ready}
        <div class="grid h-full place-items-center"><Spinner label="Loading the log" /></div>
      {:else if editing?.kind === "fill"}
        {@const edit = editing}
        <FillForm
          initial={edit.draft}
          fills={fills_of(file.value, edit.car)}
          start={cars.find((car) => car.id === edit.car)?.start ?? null}
          editing={edit.id}
          car_name={cars.find((car) => car.id === edit.car)?.name ?? ""}
          currency={file.value.currency}
          {stations}
          onsave={(values, start) => save(edit, values, start)}
          ondelete={() => edit.id && delete_fill(edit.id)}
          oncancel={() => (editing = null)}
        />
      {:else if editing?.kind === "currency"}
        <div class="mx-auto grid max-w-lg gap-5 p-4 @md:p-6">
          <div class="grid gap-0.5">
            <h2 class="text-lg font-semibold">Currency</h2>
            <p class="text-ui text-foreground/65">Prices and totals for every car are shown in it. Changing it converts nothing.</p>
          </div>
          <Select
            value={file.value.currency}
            options={currencies}
            aria-label="Currency"
            class="font-mono"
            onchange={(event) => (file.value = set_currency(file.value, event.currentTarget.value))}
          />
          <div class="flex justify-end"><Button variant="primary" onclick={() => (editing = null)}>Done</Button></div>
        </div>
      {:else if cars.length === 0}
        <EmptyState icon={CarIcon} title="Which car do you fill up?" description="Add a car, then log each fill with the odometer reading and the litres. Fuel Log works out the litres per 100 km.">
          {#snippet actions()}<Button variant="primary" onclick={new_car}><Plus weight="bold" />Add car</Button>{/snippet}
        </EmptyState>
      {:else if selected}
        {@const car = selected}
        <CarView {fills} start={car.start ?? null} currency={file.value.currency} now={clock.now} onadd={() => add(car)} onedit={(fill) => edit_fill(car, fill)} />
      {/if}
    </div>
  </div>

  <StatusBar>
    <span>{cars.length} {cars.length === 1 ? "car" : "cars"}</span>
    <span>{file.value.fills.length} {file.value.fills.length === 1 ? "fill" : "fills"}</span>
    <span class="font-mono">{file.value.currency}</span>
    <span class="hidden @md:inline">{app_data_path(app_id, LOG_FILE)}</span>
  </StatusBar>
</div>
