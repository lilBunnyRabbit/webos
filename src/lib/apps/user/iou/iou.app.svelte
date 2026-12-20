<script lang="ts">
  import kernel, { NotificationType, Platform, type DesktopItem, type DesktopService, type DialogsService, type NotificationsService } from "$lib/core/api";
  import { Button, EmptyState, IconButton, Select, Spinner, StatusBar, Toolbar } from "$lib/core/components/ui";
  import { app_data_path, get_app_context } from "$lib/core/contexts/app";
  import { cn, format_date } from "$lib/core/utils";
  import { day_key } from "$lib/core/utils/date";
  import { long_press } from "$lib/core/utils/long-press";
  import { ArrowDownLeft, ArrowLeft, ArrowUpRight, HandHeart, Handshake, PencilSimple, Plus, Sticker, Trash, UsersThree, Warning } from "phosphor-svelte";
  import { untrack } from "svelte";
  import { z } from "zod";
  import EntryForm, { type EntryDraft, type EntryValues } from "./entry-form.svelte";
  import LetOffForm from "./let-off-form.svelte";
  import {
    Direction,
    EMPTY_FILE,
    LEDGER_FILE,
    LedgerFileSchema,
    Standing,
    add_entry,
    add_person,
    amount_text,
    balances_of,
    currency_codes,
    currency_name,
    entries_of,
    format_money,
    from_minor,
    is_loan,
    ledger_rows,
    let_off,
    let_off_minor,
    let_off_room,
    let_off_totals,
    let_offs_of,
    name_taken,
    remove_entry,
    remove_person,
    rename_person,
    set_currency,
    settle_up,
    signed_minor,
    standing_of,
    summarize,
    totals_of,
    update_entry,
    type Balance,
    type Entry,
    type LoanDirection,
    type LedgerFile,
    type Person,
  } from "./ledger";

  const { app_id, window: win, storage } = get_app_context();
  const notifications = $derived(kernel.service<NotificationsService>("notifications"));
  const desktop = $derived(kernel.service<DesktopService>("desktop"));
  const dialogs = $derived(kernel.service<DialogsService>("dialogs"));

  const file = storage.file(LEDGER_FILE, EMPTY_FILE, LedgerFileSchema);
  const selected_id = storage.window<string | null>("person", null, z.string().nullable());

  const summaries = $derived(summarize(file.value));
  const totals = $derived(totals_of(file.value));
  const selected = $derived(file.value.people.find((person) => person.id === selected_id.value) ?? null);
  const selected_entries = $derived(selected ? entries_of(file.value, selected.id) : []);
  const selected_balances = $derived(balances_of(selected_entries, file.value.currency));
  const rows = $derived(ledger_rows(selected_entries));
  const selected_let_offs = $derived(let_off_totals(selected_entries, file.value.currency));

  const codes = $derived(currency_codes([file.value.currency, ...file.value.entries.map((entry) => entry.currency)]));
  const named_currencies = $derived(codes.map((code) => ({ value: code, label: `${code} · ${currency_name(code)}` })));
  const short_currencies = $derived(codes.map((code) => ({ value: code, label: code })));

  const can_pin = kernel.platform !== Platform.MOBILE;
  const widget = $derived(
    desktop.items().find((item): item is Extract<DesktopItem, { kind: "widget" }> => item.kind === "widget" && item.app_id === app_id)
  );

  function change(update: (current: LedgerFile) => LedgerFile) {
    file.value = update(file.value);
  }

  function report(error: unknown, title: string) {
    notifications.notify(app_id, { type: NotificationType.ERROR, title, message: String(error) });
  }

  async function ask_person() {
    const name = await win.prompt("New person", {
      placeholder: "Ana",
      confirm_label: "Add",
      detail: "Someone you lend money to or borrow from.",
      validate: (value) => (name_taken(file.value, value) ? "Someone already has that name" : null),
    });
    if (!name?.trim()) return;
    const id = crypto.randomUUID();
    change((current) => add_person(current, name, id, Date.now()));
    selected_id.value = id;
  }

  async function ask_rename(person: Person) {
    const name = await win.prompt("Rename", {
      initial: person.name,
      confirm_label: "Rename",
      validate: (value) => (name_taken(file.value, value, person.id) ? "Someone already has that name" : null),
    });
    if (name) change((current) => rename_person(current, person.id, name));
  }

  async function remove(person: Person) {
    const count = entries_of(file.value, person.id).length;
    const ok = await win.confirm(`Delete “${person.name}”?`, {
      detail: count ? `Their ${count} ${count === 1 ? "entry is" : "entries are"} deleted too.` : "They have no entries.",
      confirm_label: "Delete",
      danger: true,
    });
    if (!ok) return;
    change((current) => remove_person(current, person.id));
    if (selected_id.value === person.id) selected_id.value = null;
  }

  async function settle(person: Person) {
    const balances = balances_of(entries_of(file.value, person.id), file.value.currency);
    if (!balances.length) return;
    const ok = await win.confirm(`Settle up with “${person.name}”?`, {
      detail: `${describe(person.name, balances)}. ${balances.length === 1 ? "A balancing entry" : "One balancing entry per currency"}, dated today, brings it to zero.`,
      confirm_label: "Settle up",
    });
    if (ok) change((current) => settle_up(current, person.id, day_key(), Date.now(), () => crypto.randomUUID()));
  }

  function describe(name: string, balances: Balance[]): string {
    const list = (items: Balance[]) => items.map((balance) => format_money(balance.minor, balance.currency)).join(" and ");
    const owed = balances.filter((balance) => balance.minor > 0);
    const owing = balances.filter((balance) => balance.minor < 0);
    const parts = [owed.length ? `${name} owes you ${list(owed)}` : "", owing.length ? `you owe ${name} ${list(owing)}` : ""].filter(Boolean);
    const text = parts.join("; ");
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  let add_key = $state(0);
  let editing = $state<string | null>(null);
  let letting_off = $state<string | null>(null);

  function add(person: Person, values: EntryValues) {
    change((current) => add_entry(current, { id: crypto.randomUUID(), person: person.id, created_at: Date.now(), ...values }));
    add_key++;
  }

  function save(entry: Entry, values: EntryValues) {
    change((current) => update_entry(current, { ...entry, ...values }));
    editing = null;
  }

  function add_let_off(loan: Entry, values: { amount: number; note: string }) {
    change((current) => let_off(current, loan.id, values.amount, values.note, day_key(), Date.now(), crypto.randomUUID()));
    letting_off = null;
  }

  function save_let_off(entry: Entry, values: { amount: number; note: string }) {
    change((current) => update_entry(current, { ...entry, ...values }));
    editing = null;
  }

  async function delete_entry(entry: Entry) {
    const let_offs = let_offs_of(file.value.entries, entry.id).length;
    const what = `${verb(entry)} ${money_of(entry)} on ${day_label(entry.date)}.`;
    const ok = await win.confirm(let_offs ? "Delete this entry and its let-offs?" : "Delete this entry?", {
      detail: let_offs ? `${what} ${let_offs === 1 ? "The let-off on it is" : `The ${let_offs} let-offs on it are`} deleted too.` : what,
      confirm_label: "Delete",
      danger: true,
    });
    if (ok) change((current) => remove_entry(current, entry.id));
  }

  function verb(entry: Entry): string {
    if (entry.direction === Direction.GAVE) return "You gave";
    if (entry.direction === Direction.GOT) return "You got";
    return entry.direction === Direction.FORGAVE ? "You let off" : `${selected?.name ?? "They"} let you off`;
  }

  function loan_of(entry: Entry): Entry | undefined {
    return entry.covers === undefined ? undefined : file.value.entries.find((item) => item.id === entry.covers);
  }

  function loan_label(loan: Entry): string {
    return loan.purpose || `${loan.direction === Direction.GAVE ? "lent" : "borrowed"} ${money_of(loan)} on ${day_label(loan.date)}`;
  }

  function money_of(entry: Entry): string {
    return format_money(signed_minor(entry), entry.currency);
  }

  function draft_of(entry: Entry & { direction: LoanDirection }): EntryDraft {
    return { direction: entry.direction, amount: amount_text(entry.amount, entry.currency), currency: entry.currency, date: entry.date, purpose: entry.purpose, note: entry.note };
  }

  const add_initial = $derived<EntryDraft>({ direction: Direction.GAVE, amount: "", currency: file.value.currency, date: day_key(), purpose: "", note: "" });

  async function person_menu(person: Person, anchor: { x: number; y: number }) {
    const square = balances_of(entries_of(file.value, person.id), file.value.currency).length === 0;
    const choice = await dialogs.menu(
      [
        { id: "settle", label: "Settle up", icon: Handshake, disabled: square },
        { separator: true },
        { id: "rename", label: "Rename", icon: PencilSimple },
        { separator: true },
        { id: "delete", label: "Delete", icon: Trash, danger: true },
      ],
      { anchor }
    );
    if (choice === "settle") await settle(person);
    else if (choice === "rename") await ask_rename(person);
    else if (choice === "delete") await remove(person);
  }

  async function toggle_widget() {
    try {
      if (widget) await desktop.remove_item(widget.name);
      else await desktop.pin_widget(app_id, { label: "IOU" });
    } catch (error) {
      report(error, "Couldn't change the desktop");
    }
  }

  $effect(() =>
    win.on_back(() => {
      if (!selected) return false;
      selected_id.value = null;
      return true;
    })
  );

  $effect(() => win.set_title(selected?.name ?? null));

  const tone = (minor: number) => (minor > 0 ? "text-primary" : "text-secondary");
  const day_label = (date: string) => format_date(new Date(`${date}T00:00`));
</script>

{#snippet amounts(balances: Balance[], class_name: string)}
  <span class={cn("grid justify-items-end font-mono tabular-nums", class_name)}>
    {#each balances as balance (balance.currency)}
      <span class={tone(balance.minor)}>{format_money(balance.minor, balance.currency)}</span>
    {/each}
  </span>
{/snippet}

{#snippet subtitle(entry: Entry, link: string)}
  <span class="flex min-w-0 flex-wrap gap-x-1 text-2xs text-foreground/55 @md:flex-nowrap">
    <span class="whitespace-nowrap">{day_label(entry.date)}</span>
    {#if link}<span class="min-w-0 break-words @md:truncate">· {link}</span>{/if}
    {#if entry.note}<span class="max-w-full min-w-0 truncate">· {entry.note}</span>{/if}
  </span>
{/snippet}

{#snippet total(label: string, balances: Balance[], class_name: string)}
  <div class="grid min-w-0 content-start gap-0.5">
    <span class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">{label}</span>
    {#if balances.length}
      {#each balances as balance (balance.currency)}
        <span class={cn("truncate font-mono text-lg leading-tight font-medium tabular-nums", class_name)}>{format_money(balance.minor, balance.currency)}</span>
      {/each}
    {:else}
      <span class="font-mono text-lg leading-tight font-medium text-foreground/45 tabular-nums">{format_money(0, file.value.currency)}</span>
    {/if}
  </div>
{/snippet}

<div class="@container grid h-full grid-rows-[auto_1fr_auto]">
  <Toolbar>
    <Select
      value={file.value.currency}
      options={named_currencies}
      size="sm"
      aria-label="Usual currency"
      title="Usual currency: new entries start with it"
      class="w-auto max-w-48 font-mono"
      disabled={!file.ready}
      onchange={(event) => change((current) => set_currency(current, event.currentTarget.value))}
    />
    <span class="flex-1"></span>
    {#if can_pin}
      <IconButton label={widget ? "Remove from desktop" : "Add to desktop"} size="sm" pressed={widget !== undefined} onclick={toggle_widget}><Sticker /></IconButton>
    {/if}
    <Button variant="primary" size="sm" disabled={!file.ready} onclick={ask_person}><Plus weight="bold" />New person</Button>
  </Toolbar>

  <div class="flex min-h-0 flex-col">
    {#if file.error}
      <div class="flex items-center gap-2 border-b border-foreground/8 bg-warning/10 px-3 py-2 text-ui">
        <Warning weight="fill" class="size-4 shrink-0 text-warning" />
        <span class="min-w-0 flex-1">Your ledger file couldn't be read. The next change replaces it.</span>
      </div>
    {/if}

    <div class="min-h-0 flex-1">
      {#if !file.ready}
        <div class="grid h-full place-items-center"><Spinner label="Loading the ledger" /></div>
      {:else if summaries.length === 0}
        <EmptyState icon={UsersThree} title="Nobody here yet" description="Add the people you lend money to or borrow from, then note what you gave and what you got.">
          {#snippet actions()}<Button variant="primary" onclick={ask_person}><Plus weight="bold" />New person</Button>{/snippet}
        </EmptyState>
      {:else}
        <div class="grid h-full @2xl:grid-cols-[20rem_1fr]">
          <aside class={cn("min-h-0 overflow-auto border-foreground/8 @2xl:border-r", selected && "hidden @2xl:block")}>
            <div class="grid gap-3 p-3">
              <div class="grid grid-cols-2 gap-3 rounded-xl bg-background-light p-3 ring-1 ring-foreground/8">
                {@render total("Owed to you", totals.owed_to_you, "text-primary")}
                {@render total("You owe", totals.you_owe, "text-secondary")}
              </div>

              <ul class="grid gap-2">
                {#each summaries as summary, index (summary.person.id)}
                  {#if index === 0 || summaries[index - 1].standing !== summary.standing}
                    <li class="px-1 pt-1 text-2xs font-medium tracking-wide text-foreground/65 uppercase">
                      {summary.standing === Standing.OWES_YOU ? "Owe you" : summary.standing === Standing.YOU_OWE ? "You owe" : "Square"}
                    </li>
                  {/if}
                  <li
                    class={cn(
                      "rounded-xl bg-background-light ring-1 ring-foreground/8 transition-colors hover:ring-foreground/20",
                      summary.person.id === selected_id.value && "bg-primary/10 ring-primary/40 hover:ring-primary/50"
                    )}
                    {@attach long_press({ on_menu: (point) => person_menu(summary.person, point) })}
                  >
                    <button
                      type="button"
                      class="flex w-full min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-cottontail"
                      onclick={() => (selected_id.value = summary.person.id)}
                    >
                      <span class="grid min-w-0 flex-1 gap-0.5">
                        <span class="truncate text-ui font-medium">{summary.person.name}</span>
                        <span class="truncate text-2xs text-foreground/55">
                          {summary.count} {summary.count === 1 ? "entry" : "entries"}{summary.last_date ? ` · ${day_label(summary.last_date)}` : ""}
                        </span>
                      </span>
                      {#if summary.balances.length}
                        {@render amounts(summary.balances, "text-ui font-medium")}
                      {:else}
                        <span class="font-mono text-ui text-foreground/45">0</span>
                      {/if}
                    </button>
                  </li>
                {/each}
              </ul>
            </div>
          </aside>

          <section class={cn("min-h-0 flex-col", selected ? "flex" : "hidden @2xl:flex")}>
            {#if selected}
              {@const person = selected}
              {@const standing = standing_of(selected_balances)}
              <header class="flex items-center gap-1 border-b border-foreground/8 px-2 py-1.5">
                <IconButton label="Back" size="sm" class="@2xl:hidden" onclick={() => (selected_id.value = null)}><ArrowLeft /></IconButton>
                <h2 class="min-w-0 flex-1 truncate px-1 text-sm font-semibold">{person.name}</h2>
                <Button variant="secondary" size="sm" disabled={!selected_balances.length} onclick={() => settle(person)}><Handshake />Settle up</Button>
                <IconButton label="Rename" size="sm" onclick={() => ask_rename(person)}><PencilSimple /></IconButton>
                <IconButton label="Delete person" size="sm" onclick={() => remove(person)}><Trash /></IconButton>
              </header>

              <div class="min-h-0 flex-1 overflow-auto">
                <div class="mx-auto grid max-w-2xl gap-5 p-4 @md:p-6">
                  <div class="grid justify-items-center gap-1 py-1 text-center">
                    <span class="text-ui text-foreground/65">
                      {standing === Standing.OWES_YOU ? `${person.name} owes you` : standing === Standing.YOU_OWE ? `You owe ${person.name}` : "All square"}
                    </span>
                    {#if selected_balances.length}
                      {#each selected_balances as balance (balance.currency)}
                        <span class={cn("font-mono text-3xl leading-tight font-medium tabular-nums @md:text-4xl", tone(balance.minor))}>
                          {format_money(balance.minor, balance.currency)}
                        </span>
                        {#if (balance.minor > 0) !== (standing === Standing.OWES_YOU)}
                          <span class="text-2xs text-foreground/65">{balance.minor > 0 ? `${person.name} owes you this` : `you owe ${person.name} this`}</span>
                        {/if}
                      {/each}
                    {:else}
                      <span class="font-mono text-3xl leading-tight font-medium text-foreground/45 tabular-nums @md:text-4xl">{format_money(0, file.value.currency)}</span>
                    {/if}
                    {#each selected_let_offs.given as balance (balance.currency)}
                      <span class="text-2xs text-foreground/65">You let off <span class="font-mono tabular-nums">{format_money(balance.minor, balance.currency)}</span></span>
                    {/each}
                    {#each selected_let_offs.received as balance (balance.currency)}
                      <span class="text-2xs text-foreground/65">{person.name} let you off <span class="font-mono tabular-nums">{format_money(balance.minor, balance.currency)}</span></span>
                    {/each}
                  </div>

                  <div class="grid gap-2 rounded-xl bg-background-light p-3 ring-1 ring-foreground/8">
                    <p class="text-2xs font-medium tracking-wide text-foreground/65 uppercase">Add an entry</p>
                    {#key `${person.id}:${add_key}:${file.value.currency}`}
                      <EntryForm initial={untrack(() => add_initial)} name={person.name} currencies={short_currencies} submit_label="Add" onsubmit={(values) => add(person, values)} />
                    {/key}
                  </div>

                  {#if rows.length}
                    <ul class="grid gap-1">
                      {#each rows as { entry, after } (entry.id)}
                        {@const loan = is_loan(entry) ? entry : null}
                        {@const covered = loan ? let_off_minor(file.value.entries, loan) : 0}
                        {@const room = loan ? let_off_room(file.value.entries, loan) : 0}
                        {@const covers = loan ? undefined : loan_of(entry)}
                        <li class="rounded-lg">
                          {#if editing === entry.id && loan}
                            <div class="rounded-lg bg-background-light p-3 ring-1 ring-foreground/8">
                              <EntryForm
                                initial={draft_of(loan)}
                                name={person.name}
                                currencies={short_currencies}
                                submit_label="Save"
                                let_offs={let_offs_of(file.value.entries, loan.id).map((item) => item.amount)}
                                onsubmit={(values) => save(loan, values)}
                                oncancel={() => (editing = null)}
                              />
                            </div>
                          {:else if editing === entry.id}
                            <div class="rounded-lg bg-background-light p-3 ring-1 ring-foreground/8">
                              <LetOffForm
                                title={covers ? `Let off on ${loan_label(covers)}` : "Let off"}
                                currency={entry.currency}
                                initial={{ amount: amount_text(entry.amount, entry.currency), note: entry.note }}
                                room_minor={covers ? let_off_room(file.value.entries, covers, entry.id) : Infinity}
                                submit_label="Save"
                                onsubmit={(values) => save_let_off(entry, values)}
                                oncancel={() => (editing = null)}
                              />
                            </div>
                          {:else}
                            <div class={cn("flex min-h-12 items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-foreground/6", !loan && "text-foreground/65")}>
                              <span
                                class={cn(
                                  "grid size-7 shrink-0 place-items-center rounded-full",
                                  entry.direction === Direction.GAVE ? "bg-primary/15 text-primary" : entry.direction === Direction.GOT ? "bg-secondary/15 text-secondary" : "bg-foreground/8 text-foreground/55"
                                )}
                                title={verb(entry)}
                              >
                                {#if entry.direction === Direction.GAVE}<ArrowUpRight class="size-3.5" weight="bold" />{:else if entry.direction === Direction.GOT}<ArrowDownLeft class="size-3.5" weight="bold" />{:else}<HandHeart class="size-3.5" weight="bold" />{/if}
                              </span>
                              <span class="grid min-w-0 flex-1">
                                {#if loan}
                                  <span class={cn("truncate text-ui", !entry.purpose && "text-foreground/45")}>{entry.purpose || verb(entry)}</span>
                                  {@render subtitle(entry, covered ? `${format_money(covered, entry.currency)} let off` : "")}
                                {:else}
                                  <span class="truncate text-ui">{verb(entry)}<span class="hidden @md:inline">{` ${money_of(entry)}`}</span></span>
                                  {@render subtitle(entry, covers ? `on ${loan_label(covers)}` : "")}
                                {/if}
                              </span>
                              <span class="grid shrink-0 justify-items-end">
                                <span class={cn("font-mono text-ui tabular-nums", loan && "font-medium")}>
                                  {signed_minor(entry) > 0 ? "+" : "−"}{money_of(entry)}
                                </span>
                                <span class="font-mono text-2xs text-foreground/55 tabular-nums" title="Balance after this entry">
                                  {after === 0 ? "square" : `${after > 0 ? "owes" : "you owe"} ${format_money(after, entry.currency)}`}
                                </span>
                              </span>
                              <span class="flex shrink-0">
                                {#if room > 0}
                                  <IconButton label="Let off part…" size="sm" onclick={() => ((letting_off = entry.id), (editing = null))}><HandHeart /></IconButton>
                                {:else}
                                  <span class="w-7 pointer-coarse:w-9" aria-hidden="true"></span>
                                {/if}
                                <IconButton label="Edit entry" size="sm" onclick={() => ((editing = entry.id), (letting_off = null))}><PencilSimple /></IconButton>
                                <IconButton label="Delete entry" size="sm" onclick={() => delete_entry(entry)}><Trash /></IconButton>
                              </span>
                            </div>
                            {#if letting_off === entry.id && loan && room > 0}
                              <div class="mt-1 rounded-lg bg-background-light p-3 ring-1 ring-foreground/8">
                                <LetOffForm
                                  title={entry.direction === Direction.GAVE ? `Let ${person.name} off part of ${loan_label(loan)}` : `${person.name} lets you off part of ${loan_label(loan)}`}
                                  currency={entry.currency}
                                  initial={{ amount: amount_text(from_minor(room, entry.currency), entry.currency), note: "" }}
                                  room_minor={room}
                                  submit_label="Let off"
                                  onsubmit={(values) => add_let_off(loan, values)}
                                  oncancel={() => (letting_off = null)}
                                />
                              </div>
                            {/if}
                          {/if}
                        </li>
                      {/each}
                    </ul>
                  {:else}
                    <p class="text-center text-ui text-foreground/65">No entries yet. Add what you gave {person.name} or got from them.</p>
                  {/if}
                </div>
              </div>
            {:else}
              <EmptyState icon={UsersThree} title="Nobody open" description="Pick someone from the list to see their entries." />
            {/if}
          </section>
        </div>
      {/if}
    </div>
  </div>

  <StatusBar>
    <span>{file.value.people.length} {file.value.people.length === 1 ? "person" : "people"}</span>
    <span>{file.value.entries.length} {file.value.entries.length === 1 ? "entry" : "entries"}</span>
    <span class="hidden @md:inline">{app_data_path(app_id, LEDGER_FILE)}</span>
  </StatusBar>
</div>
