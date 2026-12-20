<script lang="ts">
  import type { SVGAttributes } from "svelte/elements";

  let { weight: _weight, ...rest }: SVGAttributes<SVGSVGElement> & { weight?: string } = $props();
</script>

<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" {...rest}>
  <g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M7 6.5 8.5 3l2 2.5L12 3l1.5 2.5 2-2.5L17 6.5Z" />
    <path d="M5.5 10.5h13" />
    <path d="M6.5 10.5q0 4.5 5.5 4.5t5.5-4.5" />
    <path d="M9.5 14.75 8.5 21h7l-1-6.25" />
  </g>
</svg>
