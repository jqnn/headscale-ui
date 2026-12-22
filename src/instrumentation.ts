export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { isSetUp } = await import("~/server/auth/session");
  const { setupCode } = await import("~/server/secrets");
  if (!(await isSetUp().catch(() => true)))
    console.log(
      `\n  Einrichtungscode für die Headscale-Oberfläche: ${setupCode()}\n`,
    );
}
