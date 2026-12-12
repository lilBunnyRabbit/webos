import { define_app } from "$lib/core/api";
import { AppCategory } from "$lib/core/api/services/apps/type";
import AppIcon from "./icon.svelte";

export default define_app({
  id: "lucky-rabbit",
  name: "Lucky Rabbit",
  icon: AppIcon,
  category: AppCategory.UTILITIES,
  meta: () => import("./meta"),
  guide: () => import("./guide.md?raw"),
  highlights: () => import("./highlights"),
  defaults: { constraints: { width: { min: 320 }, height: { min: 420 } } },
  component: () => import("./lucky-rabbit.app.svelte"),
});
