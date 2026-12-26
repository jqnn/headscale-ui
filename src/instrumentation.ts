export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startBackground } = await import("~/server/background");
  startBackground();
  const { isSetUp } = await import("~/server/auth/session");
  const { log } = await import("~/server/log");
  const { setupCode } = await import("~/server/secrets");
  if (await isSetUp().catch(() => true)) return;
  if (process.env.LOG_FORMAT === "json")
    log.info("setup", "setup code for the first account", {
      code: setupCode(),
    });
  else
    console.log(
      `\n  Setup code for the Headscale UI (Einrichtungscode): ${setupCode()}\n`,
    );
}
