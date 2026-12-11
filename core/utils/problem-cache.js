import * as fs from "fs";
import * as path from "path";
import logger from "../logger.js";

// The problem list from the last full load, so the sidebar can show it at once on the next start
// and update it in the background. About 2 MB, so a file in the extension's storage folder,
// not globalState. Holds Solved / Attempted marks, so it belongs to one user: deleted on sign-out.
const FILE = "problems.json";
const VERSION = 1;

function cachePath(context) {
	return path.join(context.globalStorageUri.fsPath, FILE);
}

// The saved problems, or null if there are none (or they belong to another user).
// `user` is the signed-in username; null while it isn't known yet (at start-up), then any saved list is used.
export function readProblemCache(context, user) {
	try {
		const data = JSON.parse(fs.readFileSync(cachePath(context), "utf8"));
		if (data?.version !== VERSION || !Array.isArray(data.problems) || !data.problems.length) return null;
		if (user && data.user && data.user !== user) return null;
		return data.problems;
	} catch (e) {
		if (e.code !== "ENOENT") logger.warn(`Couldn't read the saved problem list: ${e.message}`);
		return null;
	}
}

export function writeProblemCache(context, user, problems) {
	try {
		fs.mkdirSync(context.globalStorageUri.fsPath, { recursive: true });
		const data = { version: VERSION, savedAt: new Date().toISOString(), user: user || null, problems };
		fs.writeFileSync(cachePath(context), JSON.stringify(data), "utf8");
	} catch (e) {
		logger.warn(`Couldn't save the problem list: ${e.message}`);
	}
}

export function clearProblemCache(context) {
	try {
		fs.rmSync(cachePath(context), { force: true });
	} catch (e) {
		logger.warn(`Couldn't delete the saved problem list: ${e.message}`);
	}
}
