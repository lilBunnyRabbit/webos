<script lang="ts">
  import { Input } from "$lib/core/components/ui";
  import { cn } from "$lib/core/utils";
  import { Check } from "phosphor-svelte";
  import { ChartColor } from "../chart/type";
  import { COLOR_NAMES, SWATCH } from "./colors";

  interface Props {
    emoji: string;
    color: ChartColor;
    /** The emojis to pick from; any other can be typed. */
    emojis: string[];
    /** Used when the typed emoji is cleared. */
    fallback: string;
  }

  let { emoji = $bindable(), color = $bindable(), emojis, fallback }: Props = $props();

  const overline = "mb-3 text-2xs font-medium tracking-wide text-foreground/65 uppercase";
</script>

<fieldset>
  <legend class={overline}>Emoji</legend>
  <div class="flex flex-wrap gap-1">
    {#each emojis as option (option)}
      <button
        type="button"
        class="grid size-10 place-items-center rounded-md text-xl hover:bg-foreground/8 focus-visible:outline-2 focus-visible:outline-cottontail aria-pressed:bg-primary/15 aria-pressed:ring-1 aria-pressed:ring-primary/50 pointer-coarse:size-11"
        aria-pressed={emoji === option}
        aria-label={option}
        onclick={() => (emoji = option)}
      >
        {option}
      </button>
    {/each}
    <Input
      value={emojis.includes(emoji) ? "" : emoji}
      oninput={(event) => (emoji = event.currentTarget.value.trim() || fallback)}
      aria-label="Any emoji"
      placeholder="Other"
      maxlength={8}
      class="w-20 self-center text-center"
    />
  </div>
</fieldset>

<fieldset>
  <legend class={overline}>Colour</legend>
  <div class="flex flex-wrap gap-2">
    {#each Object.values(ChartColor) as option (option)}
      <button
        type="button"
        class={cn(
          "grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-background hover:opacity-85 focus-visible:outline-2 focus-visible:outline-cottontail pointer-coarse:size-10",
          SWATCH[option],
          color === option && "ring-2 ring-foreground"
        )}
        aria-label={COLOR_NAMES[option]}
        title={COLOR_NAMES[option]}
        aria-pressed={color === option}
        onclick={() => (color = option)}
      >
        {#if color === option}<Check weight="bold" class="size-4 text-background" />{/if}
      </button>
    {/each}
  </div>
</fieldset>
