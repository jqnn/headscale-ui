import { roleCan, type Role } from "~/lib/roles";

/** Where an account lands after signing in. */
export const homeOf = (role: Role) =>
  roleCan(role, "read") ? "/devices" : "/start";
