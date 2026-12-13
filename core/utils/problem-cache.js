import * as fs from "fs";
import * as path from "path";
import logger from "../logger.js";

// The problem list from the last full load, so the sidebar can show it at once on the next start
// and update it in the background. About 1 MB, so a file in the extension's storage folder,
// not globalState. Holds Solved / Attempted marks, so it belongs to one user: deleted on sign-out.
const FILE = "problems.json";
const VERSION = 2; // 2: slim problems (see slimProblem); 1 kept LeetCode's answer as it came

function cachePath(context) {
	return path.join(context.globalStorageUri.fsPath, FILE);
}

// One problem as the sidebar keeps it: only what the rows, filters and tag picker use.
// The rate is a whole percent (the tooltip shows no more), so a reload that changes
// nothing visible gives the same list.
export function slimProblem(q) {
	return {
		frontendId: q.frontendId,
		title: q.title,
		titleSlug: q.titleSlug,
		difficulty: q.difficulty,
		acRate: Math.round(q.acRate ?? 0),
		isPaidOnly: !!q.isPaidOnly,
		status: q.status ?? null,
		tags: q.tags ?? (q.topicTags || []).map((t) => t.name),
	};
}

// The saved list, or null if there is none.
// { problems, user, savedAt }: `user` is who it belongs to (null if unknown).
export function readProblemCache(context) {
	try {
		const data = JSON.parse(fs.readFileSync(cachePath(context), "utf8"));
		if (!Array.isArray(data?.problems) || !data.problems.length) return null;
		if (data.version === 1) data.problems = data.problems.map(slimProblem);
		else if (data.version !== VERSION) return null;
		return { problems: data.problems, user: data.user || null, savedAt: data.savedAt || null };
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
