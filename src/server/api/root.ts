import { authRouter } from "~/server/api/routers/auth";
import { backupRouter } from "~/server/api/routers/backup";
import { configRouter } from "~/server/api/routers/config";
import { invitesRouter, joinRouter } from "~/server/api/routers/invites";
import {
  keysRouter,
  nodesRouter,
  sshRouter,
  usersRouter,
} from "~/server/api/routers/network";
import { notificationsRouter } from "~/server/api/routers/notifications";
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
  ssh: sshRouter,
  config: configRouter,
  backup: backupRouter,
  notifications: notificationsRouter,
  invites: invitesRouter,
  join: joinRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
