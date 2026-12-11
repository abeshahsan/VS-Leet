// Shared UI and parsing helpers for webview React components

// Safely parse LeetCode metaData JSON, returning params and function name
export function parseMetaData(problem) {
	try {
		const metaStr = problem?.question?.metaData || problem?.metaData;
		if (!metaStr) return { params: [], functionName: "solution" };
		const meta = typeof metaStr === "string" ? JSON.parse(metaStr) : metaStr;
		return {
			params: Array.isArray(meta?.params) ? meta.params : [],
			functionName: meta?.name || "solution",
		};
	} catch {
		return { params: [], functionName: "solution" };
	}
}

// Group example testcases based on parameter count
export function parseExampleTestcases(exampleStr, paramCount) {
	if (!exampleStr || paramCount <= 0) return [];
	const lines = exampleStr
		.split(/\r?\n/)
		.map((s) => s.trim())
		.filter((s) => s.length > 0);
	const testCases = [];
	for (let i = 0; i < lines.length; i += paramCount) {
		const params = lines.slice(i, i + paramCount);
		if (params.length === paramCount) testCases.push(params);
	}
	return testCases;
}

// Parse a failed test input string into individual parameters
export function parseFailedTestInput(inputStr, paramCount) {
	if (!inputStr || paramCount <= 0) return [];
	const lines = inputStr
		.split(/\r?\n/)
		.map((s) => s.trim())
		.filter((s) => s.length > 0);
	return lines.slice(0, paramCount);
}

// Difficulty text colour: LeetCode's green / yellow / red, from VS-Leet's own theme colours (see index.css)
export function getDifficultyStyles(difficulty) {
	switch ((difficulty || "").toLowerCase()) {
		case "easy":
			return "text-vs-easy";
		case "medium":
			return "text-vs-medium";
		case "hard":
			return "text-vs-hard";
		default:
			return "text-vs-muted";
	}
}

// Problem status text colour
export function getStatusClass(status) {
	switch (status) {
		case "Solved":
			return "text-vs-passed";
		case "Attempted":
			return "text-vs-warning";
		default:
			return "text-vs-muted";
	}
}

// Compute like percentage
export function getLikePercentage(likes = 0, dislikes = 0) {
	const total = (likes || 0) + (dislikes || 0);
	return total > 0 ? Math.round(((likes || 0) / total) * 100) : 0;
}
