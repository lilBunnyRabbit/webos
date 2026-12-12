<script lang="ts">
  import type { DrawPreset, DrawResult } from "$kit/utils/draws";
  import { cn } from "$lib/core/utils";
  import { format_range } from "./seed";

  let { set, result, size = "md" }: { set: DrawPreset; result: DrawResult; size?: "sm" | "md" | "lg" } = $props();
</script>

<div class={cn("flex flex-col", size === "sm" ? "gap-1.5" : "gap-3")}>
  {#each set.lists as list, index (list.id)}
    {@const values = result[index] ?? []}
    <div class={cn("flex", size === "sm" ? "flex-wrap items-center gap-x-2 gap-y-1" : "flex-col gap-1")}>
      <p class={cn("font-mono text-2xs text-foreground/65 tabular-nums", size === "sm" && "min-w-20")}>{format_range(list)}</p>
      <output class={cn("flex flex-wrap", size === "lg" ? "gap-2" : "gap-1.5")}>
        {#each values as value (value)}
          <span
            class={cn(
              "grid place-items-center rounded-full bg-primary/12 font-mono font-semibold text-primary tabular-nums",
              size === "lg" && "h-12 min-w-12 px-2 text-lg @md:h-14 @md:min-w-14 @md:text-xl",
              size === "md" && "h-10 min-w-10 px-2 text-base",
              size === "sm" && "h-7 min-w-7 px-1.5 text-2xs",
              index > 0 && "bg-foreground/8 text-foreground"
            )}>{value}</span
          >
        {/each}
      </output>
    </div>
  {/each}
</div>
