<script lang="ts">
  import { Textarea } from "$lib/core/components/ui";
  import { now, record } from "../seed";

  let { charge = $bindable(0) }: { charge?: number } = $props();

  const FULL_AT = 6;
  const samples: number[] = [];
  let text = $state("");
  let field = $state<HTMLTextAreaElement | null>(null);

  $effect(() => {
    field?.focus();
  });

  export function collect(): number[] {
    return [...samples, ...code_points(text)];
  }

  function code_points(value: string): number[] {
    return Array.from(value, (char) => char.codePointAt(0) ?? 0);
  }

  function oninput(event: Event) {
    const data = (event as InputEvent).data ?? "";
    record(samples, now(), text.length, ...code_points(data));
    charge = Math.min(1, Array.from(text.trim()).length / FULL_AT);
  }
</script>

<div class="flex h-full w-full p-3">
  <Textarea
    class="h-full w-full resize-none text-base"
    aria-label="Your words"
    placeholder="Type anything"
    autocomplete="off"
    spellcheck="false"
    maxlength={2000}
    bind:element={field}
    bind:value={text}
    {oninput}
  />
</div>
