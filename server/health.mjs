/** Health check for Docker. With HTTPS it expects the certificate the server was given. */
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";

const cert = process.env.TLS_CERT_FILE;
(cert ? https : http)
  .get(
    {
      host: "127.0.0.1",
      port: process.env.PORT ?? 3000,
      path: "/api/health",
      timeout: 4000,
      ...(cert && {
        ca: readFileSync(cert),
        // The file often holds no root, only the certificate and its chain.
        allowPartialTrustChain: true,
        // It is issued for the public name, never for 127.0.0.1.
        checkServerIdentity: () => undefined,
      }),
    },
    (res) => process.exit(res.statusCode === 200 ? 0 : 1),
  )
  .on("timeout", () => process.exit(1))
  // An expired certificate needs replacing. Restarting would not help.
  .on("error", (/** @type {NodeJS.ErrnoException} */ error) =>
    process.exit(error.code === "CERT_HAS_EXPIRED" ? 0 : 1),
  );
