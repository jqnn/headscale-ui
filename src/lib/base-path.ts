/**
 * Path under which the interface runs, e.g. "/admin", otherwise "". Only needed
 * where Next does not add it itself: for fetch, plain links and cookies.
 */
export const basePath = process.env.__NEXT_ROUTER_BASEPATH ?? "";
