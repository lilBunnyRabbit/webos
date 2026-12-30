<script lang="ts">
  import { DownloadButton } from "$lib/core/components/device";
  import type { DownloadFile } from "$lib/core/utils/download";
  import { format_time } from "$kit/games";
  import { Outcome, type WordResult } from "./game";
  import SketchPad from "./sketch-pad.svelte";

  interface Props {
    results: readonly WordResult[];
    picture: (result: WordResult) => Promise<DownloadFile | null>;
    onsave: (result: WordResult) => Promise<void>;
  }

  let { results, picture, onsave }: Props = $props();

  function verdict(result: WordResult): string {
    if (result.outcome === Outcome.RECOGNISED) return `Recognised in ${format_time(result.ms ?? 0, { tenths: true })}`;
    const said = result.guesses.length ? `AI said ${result.guesses[0]}` : "No guess";
    return `${result.outcome === Outcome.SKIPPED ? "Skipped" : "Missed"} · ${said}`;
  }
</script>

<ul class="mx-auto grid max-w-4xl grid-cols-2 gap-3 @xl:grid-cols-3" aria-label="Your drawings">
  {#each results as result, i (i)}
    <li class="flex min-w-0 flex-col gap-2 rounded-lg bg-background-light p-2 ring-1 ring-foreground/8">
      <div class="overflow-hidden rounded-md bg-background-darker">
        <SketchPad strokes={result.strokes} />
      </div>
      <div class="flex min-w-0 items-center gap-2 px-1">
        <div class="min-w-0 flex-1">
          <p class="truncate text-ui font-medium">{result.word}</p>
          <p class={["font-mono text-2xs tabular-nums", result.outcome === Outcome.RECOGNISED ? "text-success" : "text-foreground/65"]}>
            {verdict(result)}
          </p>
        </div>
        <DownloadButton
          icon_only
          size="sm"
          label="Download {result.word}"
          disabled={result.strokes.length === 0}
          results={() => picture(result)}
          onsave_as={() => onsave(result)}
        />
      </div>
    </li>
  {/each}
</ul>
