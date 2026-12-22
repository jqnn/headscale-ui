import { mock } from "bun:test";

// "server-only" verweigert den Import außerhalb von Next.
void mock.module("server-only", () => ({}));
