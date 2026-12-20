import { z } from "zod";
import { define_app } from "$lib/core/api";
import { AppCategory } from "$lib/core/api/services/apps/type";
import AppIcon from "./icon.svelte";

export const THRONE_LOG_PROPS = z.object({ profile: z.string().optional(), finish: z.boolean().optional() });

export default define_app({
  id: "throne-log",
  name: "Throne Log",
  icon: AppIcon,
  category: AppCategory.PRODUCTIVITY,
  meta: () => import("./meta"),
  guide: () => import("./guide.md?raw"),
  highlights: () => import("./highlights"),
  props: THRONE_LOG_PROPS,
  defaults: {
    constraints: {
      width: { min: 320 },
      height: { min: 420 },
    },
  },
  widget: () => import("./widget.svelte"),
  widget_size: { min: { w: 2, h: 1 }, max: { w: 4, h: 3 }, default: { w: 2, h: 2 } },
  component: () => import("./throne-log.app.svelte"),
});
