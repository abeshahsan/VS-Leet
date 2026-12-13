import path from "path";
import * as fs from "fs";
import logger from "../logger.js";
import { readJsonOrText } from "../utils/http.js";
import { stripEditorSupport } from "../utils/editor-support.js";
import { leetcodeOutputChannel } from "../../output-logger.js";
import { getActiveSolutionDirectory } from "../utils/directory-manager.js";
import { getCookies, getCsrfToken } from "../utils/storage-manager.js";
import { showResult, runBody, submitBody } from "./result-panel.js";
import { sessionSignal, CANCELLED_MESSAGE } from "../utils/session.js";

// The solution file a run or submit reads, for the result panel.
function solutionPath(context, slug, langSlug) {
	const dir = getActiveSolutionDirectory(context);
	return dir && slug ? path.join(dir, `${slug}.${slugToExtMap[langSlug]}`) : null;
}

function getCookieContext(context) {
	const cookieStr = getCookies(context) || "";
	const csrftoken = getCsrfToken(context) || "";
	return { cookieStr, csrftoken };
}

function mapLang(langSlug) {
	const m = {
		javascript: "javascript",
		typescript: "typescript",
		python: "python",
		python3: "python3",
		java: "java",
		cpp: "cpp",
		c: "c",
		csharp: "csharp",
		go: "golang",
	};
	return m[langSlug] || langSlug || "javascript";
}

async function loadTypedCode(context, filename) {
	return new Promise((resolve, reject) => {
		const solutionsDir = getActiveSolutionDirectory(context);

		if (!fs.existsSync(solutionsDir)) {
			logger.error(`Solutions directory does not exist: ${solutionsDir}`);
			return reject(new Error("Solutions directory does not exist"));
		}

		const filepath = path.join(solutionsDir, filename);
		logger.debug(`[run-remote] Loading solution file: ${filename}`);
		logger.debug(`[run-remote] Loading solution file: ${filepath}`);

		if (!fs.existsSync(filepath)) return reject(new Error("Solution file does not exist"));

		try {
			const raw = fs.readFileSync(filepath, "utf8");
			if (!raw) return reject(new Error("Solution file is empty"));
			return resolve(stripEditorSupport(raw));
		} catch (err) {
			logger.error(`Failed to read solution file: ${err.message}`);
			return reject(err);
		}
	});
}

export async function runRemote(panel, context, { slug, id, langSlug, input, params }) {
	if (!slug || !langSlug) {
		throw new Error("Missing required parameters: slug and langSlug");
	}
	const filePath = solutionPath(context, slug, langSlug);
	const signal = sessionSignal(); // aborted on sign-out
	showResult(filePath, "Run", null);

	try {
		logger.debug(`[run-remote] Starting with slug=${slug}, lang=${langSlug}`);
		const { cookieStr, csrftoken } = getCookieContext(context);

		if (!cookieStr) {
			throw new Error("Not logged in. Please sign in first.");
		}

		const questionId = id;
		const filename = path.join(`${slug}.${slugToExtMap[langSlug]}`);

		const typed_code = await loadTypedCode(context, filename).catch((error) => {
			throw new Error(`${error.message}`);
		});

		const payload = {
			lang: mapLang(langSlug),
			question_id: questionId || "",
			typed_code,
			data_input: input,
		};

		const url = `https://leetcode.com/problems/${slug}/interpret_solution/`;
		logger.debug(`[run-remote] POST ${url}`);

		let interpretId;

		try {
			const {
				obj: postObj,
				text: postText,
				status: postStatus,
			} = await _postJson(url, payload, cookieStr, csrftoken, `https://leetcode.com/problems/${slug}/`, signal);
			interpretId = postObj?.interpret_id || postObj?.interpretation_id;
			logger.debug(`[run-remote] POST status: ${postStatus}`);
			if (!interpretId) logger.debug(`[run-remote] POST response: ${postText.slice(0, 500)}`);
			if (postStatus === 429) throw new Error(TOO_MANY);
		} catch (postErr) {
			if (postErr.message === TOO_MANY) throw postErr;
			logger.debug(`[run-remote] POST error: ${postErr.message}`);
			throw new Error(`Failed to submit code for remote run: ${postErr.message}`);
		}

		if (!interpretId) {
			showResult(filePath, "Run", runBody({ error: "No interpret_id returned" }));
			panel?.webview.postMessage({ command: "runError", error: "No interpret_id returned" });
			return;
		}

		const checkUrl = `https://leetcode.com/submissions/detail/${interpretId}/check/`;
		logger.debug(`[run-remote] Polling check URL: ${checkUrl}`);

		const final = await _pollCheck(
			checkUrl,
			cookieStr,
			csrftoken,
			`run-remote`,
			`https://leetcode.com/problems/${slug}/submissions/`,
			(checkObj) => {
				const state = checkObj?.state || checkObj?.status_msg || "";
				return /SUCCESS|FINISHED|Accepted|AC/i.test(state);
			},
			signal
		);

		if (!final) logger.debug(`[run-remote] No final response - timeout occurred`);

		showResult(filePath, "Run", runBody(final || { error: "Timeout" }, input, params));
		panel?.webview.postMessage({ command: "runResponse", data: final || { error: "Timeout" } });
	} catch (err) {
		logger.debug(`[run-remote] Error: ${err.message}`);
		const error = signal.aborted ? CANCELLED_MESSAGE : String(err);
		showResult(filePath, "Run", runBody({ error }));
		panel?.webview.postMessage({ command: "runError", error });
	}
}

export async function submitSolution(panel, context, { slug, id, langSlug, params }) {
	const filePath = solutionPath(context, slug, langSlug);
	const signal = sessionSignal(); // aborted on sign-out
	showResult(filePath, "Submit", null);
	try {
		logger.debug(`[submit-code] Starting with slug=${slug}, lang=${langSlug}`);
		const { cookieStr, csrftoken } = getCookieContext(context);

		const questionId = id;
		if (!questionId) throw new Error("Could not get question ID");

		logger.debug(`[submit-code] Question ID: ${questionId}`);

		const filename = `${slug}.${slugToExtMap[langSlug]}`;

		const typed_code = await loadTypedCode(context, filename);

		const langToUse = langSlug === "cpp" ? "cpp" : langSlug === "javascript" ? "javascript" : langSlug;
		const payload = { lang: langToUse, question_id: questionId, typed_code };

		const url = `https://leetcode.com/problems/${slug}/submit/`;
		logger.debug(`[submit-code] POST ${url}`);

		const {
			obj: postObj,
			text: postText,
			status: postStatus,
		} = await _postJson(url, payload, cookieStr, csrftoken, `https://leetcode.com/problems/${slug}/`, signal);
		logger.debug(`[submit-code] POST status: ${postStatus}`);
		if (postStatus === 429) throw new Error(TOO_MANY);

		const submissionId = postObj?.submission_id;
		if (!submissionId) {
			logger.debug(`[submit-code] No submission_id returned: ${postText.slice(0, 500)}`);
			showResult(filePath, "Submit", submitBody({ error: "No submission_id returned" }));
			panel?.webview.postMessage({ command: "submitError", error: "No submission_id returned" });
			return;
		}

		logger.debug(`[submit-code] Submission ID: ${submissionId}`);
		const checkUrl = `https://leetcode.com/submissions/detail/${submissionId}/check/`;
		logger.debug(`[submit-code] Polling check URL: ${checkUrl}`);

		const final = await _pollCheck(
			checkUrl,
			cookieStr,
			csrftoken,
			`submit-code`,
			`https://leetcode.com/problems/${slug}/`,
			(checkObj) => {
				return checkObj?.state === "SUCCESS" || checkObj?.state === "FAILURE" || checkObj?.state === "ERROR";
			},
			signal
		);

		if (!final) logger.debug(`[submit-code] No final result - timeout occurred`);
		showResult(filePath, "Submit", submitBody(final || { error: "Timeout" }, params));
		panel?.webview.postMessage({ command: "submitResponse", data: final || { error: "Timeout" } });
		return final;
	} catch (err) {
		logger.debug(`[submit-code] Error: ${err.message}`);
		const error = signal.aborted ? CANCELLED_MESSAGE : String(err);
		showResult(filePath, "Submit", submitBody({ error }));
		panel?.webview.postMessage({ command: "submitError", error });
	}
}

async function _postJson(url, payload, cookieStr, csrftoken, referer, signal) {
	const res = await fetch(url, {
		method: "POST",
		signal,
		headers: {
			"Content-Type": "application/json",
			Origin: "https://leetcode.com",
			Referer: referer,
			Cookie: cookieStr,
			"x-csrftoken": csrftoken,
		},
		body: JSON.stringify(payload),
	});

	const { obj, text } = await readJsonOrText(res);
	return { obj, text, status: res.status };
}

// LeetCode has a result ready ~2.7–2.9 s after the code is sent (measured 2026-12-13, Two Sum,
// C++), so the first check waits 2.5 s and the next ones 0.5 s. A 429 (too many requests)
// waits 2 s and goes on. Gives up after 60 s, as before.
const FIRST_CHECK_MS = 2500;
const CHECK_EVERY_MS = 500;
const WAIT_AFTER_429_MS = 2000;
const CHECK_LIMIT_MS = 60000;

async function _pollCheck(checkUrl, cookieStr, csrftoken, prefix, referer, isFinal, signal) {
	const start = Date.now();
	let wait = FIRST_CHECK_MS;
	for (let attempt = 1; Date.now() - start < CHECK_LIMIT_MS; attempt++) {
		await new Promise((r) => setTimeout(r, wait));
		wait = CHECK_EVERY_MS;
		if (signal?.aborted) throw new Error(CANCELLED_MESSAGE);
		const checkRes = await fetch(checkUrl, {
			method: "GET",
			signal,
			headers: {
				"Content-Type": "application/json",
				Origin: "https://leetcode.com",
				Referer: referer,
				Cookie: cookieStr,
				"x-csrftoken": csrftoken,
			},
		});

		const { obj: checkObj } = await readJsonOrText(checkRes);
		logger.debug(`[${prefix}] Check ${attempt} at ${Date.now() - start} ms: ${checkRes.status} ${checkObj?.state || ""}`);
		if (checkRes.status === 429) {
			wait = WAIT_AFTER_429_MS;
			continue;
		}

		if (isFinal(checkObj)) {
			return checkObj;
		}
	}
	return null;
}

// A Run or Submit LeetCode refused because the last one was too recent (HTTP 429).
const TOO_MANY = "LeetCode asks you to wait a moment before the next Run or Submit. Try again in a few seconds.";

export const slugToExtMap = {
	cpp: "cpp",
	java: "java",
	python: "py",
	python3: "py",
	javascript: "js",
	typescript: "ts",
	c: "c",
	csharp: "cs",
	golang: "go",
};
