import * as vscode from "vscode";
import { closeWebview } from "./webview-manager.js";
import { runLoginProcess } from "./login-manager.js";
import logger from "./logger.js";
import { getCookies, setCookies, setCsrfToken } from "./utils/storage-manager.js";
import { endSession } from "./utils/session.js";
import { clearProblemCache } from "./utils/problem-cache.js";

// LeetCode username of the signed-in user, for "Open Profile on LeetCode".
let currentUsername = null;

export function getUsername() {
	return currentUsername;
}

export async function refreshSidebar(context, provider) {
	const stored_cookies = getCookies(context);
	let loggedIn = false;
	currentUsername = null;

	if (stored_cookies) {
		logger.info("Stored cookies found. Validating...");
		const username = await validateCookie(stored_cookies);
		logger.info(`Stored Cookie validation result: ${username !== null}`);
		if (username === null) {
			await setCookies(context, null);
			await setCsrfToken(context, null);
		} else {
			loggedIn = true;
			currentUsername = username;
		}
	}

	// Update context for button visibility
	await vscode.commands.executeCommand("setContext", "vs-leet.loggedIn", loggedIn);

	if (loggedIn) {
		logger.info("User is logged in. Refreshing sidebar...");
		await provider.cleanup();
	} else {
		provider.cleanup(); // also drops a list load in progress
	}
}

export async function signIn(context, provider) {
	await runLoginProcess(undefined, context, provider);
	await refreshSidebar(context, provider);
}

export async function signInWithCookie(context, provider) {
	await runLoginProcess(undefined, context, provider, { pasteOnly: true });
	await refreshSidebar(context, provider);
}

export async function signOut(context, provider) {
	// Stop every LeetCode request still running (problem list, problem download, Run / Submit)
	endSession();

	// Clear all stored data
	await setCookies(context, null);
	await setCsrfToken(context, null);
	clearProblemCache(context); // holds this user's Solved / Attempted marks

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

// Returns the username ("" if LeetCode omits it) when signed in, otherwise null.
export async function validateCookie(cookies) {
	try {
		const res = await fetch("https://leetcode.com/graphql", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Cookie: cookies,
			},
			body: JSON.stringify({
				query: `query { userStatus { isSignedIn username } }`,
			}),
		});

		if (!res.ok) return null;

		const data = await res.json();
		const status = data?.data?.userStatus;
		return status?.isSignedIn === true ? status.username || "" : null;
	} catch (e) {
		return null;
	}
}
