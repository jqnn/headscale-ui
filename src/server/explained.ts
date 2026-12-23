import "server-only";

/**
 * An error whose text is meant for the person in front of the screen. Any other
 * unexpected error only goes to the log, and the browser gets its ID.
 */
export class Explained extends Error {}
