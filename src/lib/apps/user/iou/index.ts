import { define_app } from "$lib/core/api";
import { AppCategory } from "$lib/core/api/services/apps/type";
import AppIcon from "./icon.svelte";

export default define_app({
  id: "iou",
  name: "IOU",
  icon: AppIcon,
  category: AppCategory.PRODUCTIVITY,
  meta: () => import("./meta"),
  guide: () => import("./guide.md?raw"),
  defaults: {
    constraints: {
      width: { min: 320 },
      height: { min: 380 },
    },
  },
  widget: () => import("./widget.svelte"),
  widget_size: { min: { w: 2, h: 1 }, max: { w: 4, h: 3 }, default: { w: 2, h: 2 } },
  component: () => import("./iou.app.svelte"),
});
