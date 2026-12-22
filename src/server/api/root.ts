import { authRouter } from "~/server/api/routers/auth";
import { configRouter } from "~/server/api/routers/config";
import {
  keysRouter,
  nodesRouter,
  usersRouter,
} from "~/server/api/routers/network";
import { policyRouter } from "~/server/api/routers/policy";
import { setupRouter } from "~/server/api/routers/setup";
import { statusRouter } from "~/server/api/routers/status";
import { createCallerFactory, createTRPCRouter } from "~/server/api/trpc";

export const appRouter = createTRPCRouter({
  setup: setupRouter,
  auth: authRouter,
  status: statusRouter,
  nodes: nodesRouter,
  users: usersRouter,
  keys: keysRouter,
  policy: policyRouter,
  config: configRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
