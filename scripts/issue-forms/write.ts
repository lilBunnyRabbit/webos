import { writeFileSync } from "node:fs";
import path from "node:path";
import { createServer } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { APP_FORMS, app_names, app_options, read_form, with_options } from "./forms";

const root = path.resolve(import.meta.dirname, "../..");
const server = await createServer({
  root,
  configFile: false,
  plugins: [svelte()],
  resolve: { alias: { $lib: path.join(root, "src/lib"), $kit: path.join(root, "src/lib/kit") } },
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const options = app_options(await app_names(root, (id) => server.ssrLoadModule(id)));
  for (const form of APP_FORMS) writeFileSync(path.join(root, form), with_options(read_form(root, form), options));
  console.log(`issue-forms: ${options.length - 1} apps in ${APP_FORMS.join(", ")}`);
} finally {
  await server.close();
}
