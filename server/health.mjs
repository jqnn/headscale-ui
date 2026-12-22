/** Health check for Docker. With HTTPS the name on the certificate does not matter. */
import http from "node:http";
import https from "node:https";

const secure = !!process.env.TLS_CERT_FILE;
(secure ? https : http)
  .get(
    {
      host: "127.0.0.1",
      port: process.env.PORT ?? 3000,
      path: "/api/health",
      rejectUnauthorized: false,
      timeout: 4000,
    },
    (res) => process.exit(res.statusCode === 200 ? 0 : 1),
  )
  .on("timeout", () => process.exit(1))
  .on("error", () => process.exit(1));
