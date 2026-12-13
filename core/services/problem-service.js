import * as vscode from "vscode";
import ProblemDetails from "../../models/problem-details.js";
import { ProblemDetailsQuery } from "./leetcode-queries.js";
import { getDefaultLanguage, getCookies } from "../utils/storage-manager.js";
import { sessionSignal } from "../utils/session.js";

// What each problem panel shows: { slug, details } once loaded, { slug, loading } while fetching.
// Kept so the problem can be sent again when the page reloads (see sendProblemToPage).
const shown = new WeakMap();

// The tab title before a problem is shown, and while the page shows an error.
const PAGE_TITLE = "VS-Leet";

// Problems opened this session, so opening one again doesn't ask LeetCode (250–450 ms each time).
// The last 30 (each 10–30 kB); text and starter code don't change. A Submit updates the
// Solved mark (markProblemStatus); Refresh and sign-out empty it (forgetProblemDetails).
const DETAILS_KEPT = 30;
const detailsKept = new Map(); // slug → details, oldest first

export function forgetProblemDetails() {
	detailsKept.clear();
}

// A Submit's verdict ("ac" or "notac") on a kept problem; an earlier Solved stays.
export function markProblemStatus(slug, status) {
	const details = detailsKept.get(slug);
	if (!details || details.status === "ac") return;
	details.status = status;
	if (details.question) details.question.status = status;
}

export async function getProblemDetailsJson(context, slug) {
	const kept = detailsKept.get(slug);
	if (kept) {
		detailsKept.delete(slug); // now the newest
		detailsKept.set(slug, kept);
		return kept;
	}
	const cookies = getCookies(context);
	const res = await new ProblemDetailsQuery({ cookies }).run(slug);
	// LeetCode answers a slug it doesn't know with `question: null`, not an error.
	if (!res?.question) throw new Error(`Problem not found (${slug})`);
	const details = ProblemDetails.fromGraphQL(res).toJSON();
	detailsKept.set(slug, details);
	if (detailsKept.size > DETAILS_KEPT) detailsKept.delete(detailsKept.keys().next().value);
	return details;
}

// The problem a panel shows, if it has loaded (e.g. for its starter code).
export function getShownDetails(panel) {
	return shown.get(panel)?.details || null;
}

// `lang`: the language picked on the page for this problem, if any; otherwise the setting's.
function postProblem(context, panel, details, lang) {
	// The tab shows the problem's name, in full (VS Code's own tab setting decides how long tabs get).
	panel.title = details.title || PAGE_TITLE;
	panel.webview.postMessage({ command: "problemDetails", data: details, defaultLanguage: lang || getDefaultLanguage() });
}

// The language picked on the page applies to the problem shown, not to the next one;
// remembered so a reload of the page keeps it.
export function setPageLanguage(panel, langSlug) {
	const state = shown.get(panel);
	if (state?.details) state.lang = langSlug;
}

export async function openProblemFromSlug(context, slug, panel, { reveal = true } = {}) {
	const signal = sessionSignal(); // the query below uses the same one; aborted on sign-out
	if (panel) shown.set(panel, { slug, loading: true });
	try {
		const details = await getProblemDetailsJson(context, slug);
		if (panel) {
			shown.set(panel, { slug, details });
			postProblem(context, panel, details);
			if (reveal) panel.reveal(vscode.ViewColumn.One);
		}
	} catch (err) {
		// The page shows the error for this problem (the one selected in the sidebar), with
		// Try again; remember the slug so Try again or a reload fetches it.
		if (panel) {
			shown.set(panel, { slug });
			panel.title = PAGE_TITLE; // the page shows the error now, not the last problem
		}
		// Signed out while loading: the panel closes with the sign-out, nothing to report.
		if (signal.aborted) throw err;
		vscode.window.showErrorMessage(`Failed to fetch problem: ${err.message || err}`);
		// Tell the page too; otherwise it keeps showing "Loading problem…".
		panel?.webview.postMessage({ command: "problemDetailsError", error: `Failed to fetch problem: ${err.message || err}` });
		throw err;
	}
}

// The page says "ready" each time it loads and starts listening: on first open, after
// "Reload" on its error screen, and after VS Code restores it. A message sent before
// that is lost, so send the problem (again) here.
// Returns the slug of the problem sent, if one was.
export async function sendProblemToPage(context, panel) {
	const state = shown.get(panel);
	if (state?.loading) return undefined; // on its way; the page is listening now
	if (state?.details) {
		postProblem(context, panel, state.details, state.lang);
		return state.slug;
	}
	// The last fetch failed: try again.
	if (!state?.slug) return undefined;
	await openProblemFromSlug(context, state.slug, panel, { reveal: false });
	return state.slug;
}
