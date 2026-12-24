import { join } from "node:path";

/**
 * The SQLite file from DATABASE_URL. Relative paths start in this folder: Prisma
 * itself no longer resolves them the same way in its command line tool and in
 * the application.
 * @param {string} [url] only missing during the build, which opens no database
 */
export const databasePath = (url = "") => {
  const path = url.replace(/^file:(\/\/)?/, "").replace(/\?.*$/, "");
  return path.startsWith("/") ? path : join(process.cwd(), "prisma", path);
};
