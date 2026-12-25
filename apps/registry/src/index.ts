/**
 * Worker entry point for the public brand registry. Routes live in app.ts.
 *
 * Only the default export may live here: the Workers runtime treats every named
 * export of the entry module as an entrypoint, so constants or helpers exported from
 * this file stop the Worker from starting.
 *
 * The plain `{ fetch }` object also suits service bindings: other Workers in the same
 * account call `env.REGISTRY.fetch('https://registry/api/registry/v1/brands.json')`.
 */
import { createRegistryApp, type RegistryEnv } from "./app.ts";
import { runCleanup, summarise } from "./ugc/cleanup.ts";

const app = createRegistryApp();

export default {
  fetch: (request: Request, env: RegistryEnv, ctx: ExecutionContext) => app.fetch(request, env, ctx),
  // Daily clean-up (see wrangler.toml [triggers]); also available as "Run clean-up now" in /admin.
  async scheduled(_event: ScheduledController, env: RegistryEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      runCleanup(env).then(
        (r) => console.log("cleanup", summarise(r)),
        (e) => console.error("cleanup failed", e instanceof Error ? e.message : "error"),
      ),
    );
  },
} satisfies ExportedHandler<RegistryEnv>;
