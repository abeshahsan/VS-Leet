// The same channel as core/logger.js: older code writes to it with appendLine (logged as Info).
// Not shown on start: errors already come as popups, and the channel stays under Output.
export { logChannel as leetcodeOutputChannel } from "./core/logger.js";
