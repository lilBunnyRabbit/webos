<script lang="ts">
  import type { SVGAttributes } from "svelte/elements";

  let { weight: _weight, ...rest }: SVGAttributes<SVGSVGElement> & { weight?: string } = $props();
</script>

<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" {...rest}>
  <g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="11" cy="6.5" r="3.25" />
    <circle cx="16" cy="11.5" r="3.25" />
    <circle cx="11" cy="16.5" r="3.25" />
    <circle cx="6" cy="11.5" r="3.25" />
    <path d="M14.5 15q2 2.75 5.5 5" />
  </g>
</svg>
