<script lang="ts">
  import type { SVGAttributes } from "svelte/elements";

  let { weight: _weight, ...rest }: SVGAttributes<SVGSVGElement> & { weight?: string } = $props();
</script>

<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" {...rest}>
  <g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="6" cy="6.5" r="2.75"/>
    <circle cx="18" cy="17.5" r="2.75"/>
    <path d="M10.5 6.5h6.75M15 4.25l2.25 2.25L15 8.75"/>
    <path d="M13.5 17.5H6.75M9 15.25 6.75 17.5 9 19.75"/>
  </g>
</svg>
