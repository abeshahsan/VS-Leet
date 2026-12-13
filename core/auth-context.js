import * as vscode from "vscode";
import { closeWebview } from "./webview-manager.js";
import { runLoginProcess } from "./login-manager.js";
import logger from "./logger.js";
import { getCookies, setCookies, setCsrfToken } from "./utils/storage-manager.js";
import { endSession } from "./utils/session.js";
import { clearProblemCache } from "./utils/problem-cache.js";
import { forgetProblemDetails } from "./services/problem-service.js";

// LeetCode username of the signed-in user, for "Open Profile on LeetCode".
let currentUsername = null;

// While LeetCode can't be reached, the sign-in check runs again every minute.
const OFFLINE_RETRY_MS = 60000;
let offlineTimer = null;

export function getUsername() {
	return currentUsername;
}

// Checks the stored login with LeetCode and sets the sidebar to match.
// `signedInAs`: the username a sign-in has just confirmed, so LeetCode isn't asked again.
export async function refreshSidebar(context, provider, { signedInAs } = {}) {
	const stored_cookies = getCookies(context);
	let loggedIn = false;
	let offline = false;
	currentUsername = null;
	clearTimeout(offlineTimer);
	offlineTimer = null;

	if (stored_cookies) {
		let check = { username: signedInAs };
		if (signedInAs === undefined) {
			check = await validateCookie(stored_cookies);
			logger.info(`Sign-in check: ${check.expired ? "expired" : check.offline ? `LeetCode can't be reached (${check.offline})` : "signed in"}`);
		}
		if (check.expired) {
			// Only when LeetCode itself says the login is no longer valid
			await setCookies(context, null);
			await setCsrfToken(context, null);
		} else {
			// Signed in, or offline: the login is kept, it can't be checked now
			loggedIn = true;
			currentUsername = check.username ?? null;
			offline = !!check.offline;
		}
	}

	provider.setOffline(offline);
	if (offline) offlineTimer = setTimeout(() => refreshSidebar(context, provider), OFFLINE_RETRY_MS);

	// Update context for button visibility
	await vscode.commands.executeCommand("setContext", "vs-leet.loggedIn", loggedIn);

	// The same user's list (shown or loading) stays as it is: no reload, no redraw.
	// At start-up the sidebar has already shown the saved list and started its update.
	// Offline: whatever list is shown stays; reloading would only fail again (with a popup each minute).
	if (offline) return;
	if (loggedIn && provider.keepsListFor(currentUsername)) return;
	provider.cleanup(); // also drops a list load in progress
}

// After a sign-in (null: cancelled or already running), refresh once with the username it confirmed.
export async function signIn(context, provider) {
	const result = await runLoginProcess(undefined, context, provider);
	if (result) await refreshSidebar(context, provider, { signedInAs: result.username });
}

export async function signInWithCookie(context, provider) {
	const result = await runLoginProcess(undefined, context, provider, { pasteOnly: true });
	if (result) await refreshSidebar(context, provider, { signedInAs: result.username });
}

export async function signOut(context, provider) {
	// Stop every LeetCode request still running (problem list, problem download, Run / Submit)
	endSession();

	// Clear all stored data
	await setCookies(context, null);
	await setCsrfToken(context, null);
	clearProblemCache(context); // holds this user's Solved / Attempted marks
	forgetProblemDetails(); // the problems opened this session, with their marks

	// Update context immediately
	await vscode.commands.executeCommand("setContext", "vs-leet.loggedIn", false);

	// Clear problems from sidebar (cleanup also drops a list load in progress)
	provider._filters = [];
	provider._searchTerm = null;
	provider._tagFilters = [];
	provider.cleanup();
	
	vscode.window.showInformationMessage("Logged out successfully.");
	closeWebview();
	await refreshSidebar(context, provider);
}

// { username } ("" if LeetCode omits it) when signed in; { expired: true } only when LeetCode answers
// that the login is not valid; { offline: reason } when there is no answer to go by (no network,
// LeetCode down, an error page), so the login is kept.
export async function validateCookie(cookies) {
	let res;
	try {
		res = await fetch("https://leetcode.com/graphql", {
			method: "POST",
			headers: { "Content-Type": "application/json", Cookie: cookies },
			body: JSON.stringify({ query: `query { userStatus { isSignedIn username } }` }),
			signal: AbortSignal.timeout(15000),
		});
	} catch (e) {
		return { offline: e.cause?.code || e.name || "network error" };
	}
	if (!res.ok) return { offline: `HTTP ${res.status}` };
	let status;
	try {
		status = (await res.json())?.data?.userStatus;
	} catch {
		return { offline: "not a LeetCode answer" };
	}
	if (status?.isSignedIn === true) return { username: status.username || "" };
	if (status?.isSignedIn === false) return { expired: true };
	return { offline: "not a LeetCode answer" };
}
