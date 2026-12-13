import * as vscode from "vscode";

// VS-Leet's one log: Output > VS-Leet. VS Code sets its level ("Developer: Set Log Level…",
// Info by default, so debug lines cost only the call). Replaces winston, which was 55% of the bundle.
export const logChannel = vscode.window.createOutputChannel("VS-Leet", { log: true });

const logger = {
	debug: (message) => logChannel.debug(message),
	info: (message) => logChannel.info(message),
	warn: (message) => logChannel.warn(message),
	error: (message) => logChannel.error(message),
};

export default logger;
