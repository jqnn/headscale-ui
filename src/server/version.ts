import app from "../../package.json";

/** Version of this interface. Only images from the release workflow set it. */
export const uiVersion = () =>
  process.env.HSUI_VERSION?.replace(/^v/, "") || app.version;
