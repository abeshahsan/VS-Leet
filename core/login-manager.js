import fs from "fs";
import os from "os";
import path from "path";
import * as vscode from "vscode";
import { leetcodeOutputChannel } from "../output-logger.js";
import logger from "./logger.js";
import { setCookies, setCsrfToken } from "./utils/storage-manager.js";
import { parseCookieInput } from "./utils/cookie-input.js";

const LOGIN_URL = "https://leetcode.com/accounts/login/";
const GRAPHQL_URL = "https://leetcode.com/graphql";
const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;
const POLL_MS = 500;

// Browsers already on the user's machine, tried in order. Nothing is downloaded.
const BROWSERS = [
	{ channel: "msedge", name: "Microsoft Edge" },
	{ channel: "chrome", name: "Google Chrome" },
];

// Only one sign-in at a time; a second click brings the open window to the front.
let loginInProgress = false;
let loginPage = null;

/**
 * @param {{ pasteOnly?: boolean }} [options] pasteOnly: skip the browser and ask for a cookie straight away.
 */
export async function runLoginProcess(panel, context, provider, { pasteOnly = false } = {}) {
	if (loginInProgress) {
		loginPage?.bringToFront().catch(() => {});
		vscode.window.showInformationMessage("Sign-in is already in progress.");
		return;
	}
	loginInProgress = true;

	try {
		removeOldProfiles(context);

		const result = pasteOnly ? await pasteCookieLogin() : await login();
		if (!result) return; // cancelled by the user

		// Persist cookie header string and csrf token separately
		await setCookies(context, result.cookie);
		await setCsrfToken(context, result.csrftoken || "");

		const username = result.user?.username;
		logger.info(`Signed in${username ? ` as ${username}` : ""} (${result.method})`);
		vscode.window.showInformationMessage(username ? `✅ Logged in as ${username}` : `✅ Logged in`);

		// Refresh UI after successful login
		if (provider) {
			try {
				await vscode.commands.executeCommand("vs-leet.refreshStatus");
			} catch (e) {
				leetcodeOutputChannel.appendLine(`Error refreshing auth UI: ${e.message}`);
			}
		}
	} catch (err) {
		panel?.webview.postMessage({
			command: "loginResult",
			success: false,
			error: String(err),
		});
		throw err;
	} finally {
		loginInProgress = false;
		loginPage = null;
	}
}

async function login() {
	const browser = await launchInstalledBrowser();
	if (browser?.cancelled) {
		vscode.window.showInformationMessage("Sign-in cancelled.");
		return null;
	}
	if (browser) return browserLogin(browser);

	const choice = await vscode.window.showWarningMessage(
		"VS-Leet signs in through Microsoft Edge or Google Chrome, and neither could be opened. " +
			"You can sign in with the LeetCode cookie from your own browser instead.",
		"Paste Cookie",
	);
	return choice === "Paste Cookie" ? pasteCookieLogin() : null;
}

// ===== Sign-in through the user's installed browser =====

async function launchInstalledBrowser() {
	// Loaded here, not at start-up: it takes ~200 ms and ~30 MB, and only sign-in needs it.
	const { chromium } = await import("playwright-core");
	for (const { channel, name } of BROWSERS) {
		// Throwaway profile: the user's own browser data is never touched.
		const profile = fs.mkdtempSync(path.join(os.tmpdir(), `vs-leet-${channel}-`));
		try {
			const browserContext = await chromium.launchPersistentContext(profile, {
				channel,
				headless: false,
				viewport: null,
				args: ["--start-maximized", "--disable-blink-features=AutomationControlled"],
			});
			logger.info(`Opened ${name} for sign-in`);
			return { browserContext, profile };
		} catch (e) {
			await removeDir(profile);
			// The window was closed while the browser was starting: the user cancelled, don't try the next one.
			if (/has been closed/i.test(e.message)) {
				logger.info(`${name} was closed during start-up`);
				return { cancelled: true };
			}
			logger.info(`${name} not available: ${e.message.split("\n")[0]}`);
		}
	}
	return null;
}

async function browserLogin({ browserContext, profile }) {
	let closed = false;
	browserContext.on("close", () => (closed = true));

	try {
		const page = browserContext.pages()[0] ?? (await browserContext.newPage());
		loginPage = page;
		await page.goto(LOGIN_URL, { waitUntil: "domcontentloaded" }).catch((e) => {
			if (!closed) throw e;
		});

		const deadline = Date.now() + LOGIN_TIMEOUT_MS;
		let lastChecked;

		while (!closed && Date.now() < deadline) {
			const cookies = await browserContext.cookies("https://leetcode.com").catch(() => []);
			const session = cookies.find((c) => c.name === "LEETCODE_SESSION" && c.value);

			// A session cookie alone doesn't prove sign-in; ask LeetCode, once per new value.
			if (session && session.value !== lastChecked) {
				lastChecked = session.value;
				const cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
				const { user } = await checkSession(cookie);
				if (user?.isSignedIn) {
					const csrftoken = cookies.find((c) => c.name === "csrftoken")?.value || "";
					return { cookie, csrftoken, user, method: "browser" };
				}
			}
			await sleep(POLL_MS);
		}

		if (closed) {
			vscode.window.showInformationMessage("Sign-in cancelled.");
			return null;
		}
		throw new Error("Sign-in timed out. Please try again and finish signing in within 5 minutes.");
	} finally {
		await browserContext.close().catch(() => {});
		await removeDir(profile);
	}
}

// ===== Fallback: cookie pasted from the user's browser =====

async function pasteCookieLogin() {
	const input = await vscode.window.showInputBox({
		title: "Sign in to LeetCode with a cookie",
		prompt:
			"In your browser, sign in to leetcode.com and press F12. Open Network, reload the page, " +
			"right-click any leetcode.com request (one should be at the top), choose Copy > Copy as cURL, and paste it here. " +
			"The LEETCODE_SESSION value on its own also works.",
		placeHolder: "Paste here",
		password: true,
		ignoreFocusOut: true,
		validateInput: (text) =>
			text.trim() && !parseCookieInput(text) ? "No LEETCODE_SESSION found in this text." : null,
	});
	const parsed = parseCookieInput(input);
	if (!parsed) return null; // cancelled, or nothing but spaces

	const { session, csrftoken } = parsed;
	const sessionCookie = `LEETCODE_SESSION=${session}`;
	const check = await checkSession(csrftoken ? `${sessionCookie}; csrftoken=${csrftoken}` : sessionCookie);

	if (!check.user?.isSignedIn) {
		throw new Error("LeetCode didn't accept this cookie. It may have expired; copy a fresh one and try again.");
	}

	// LeetCode hands out a csrftoken with any GraphQL response, so a bare session is enough.
	const token = csrftoken || check.csrftoken;
	if (!token) {
		throw new Error("Couldn't get a csrftoken from LeetCode. Please paste the full 'Copy as cURL' text instead.");
	}

	return { cookie: `${sessionCookie}; csrftoken=${token}`, csrftoken: token, user: check.user, method: "pasted cookie" };
}

// ===== Helpers =====

/** Asks LeetCode who this cookie belongs to. Also returns any csrftoken LeetCode sets. */
async function checkSession(cookie) {
	try {
		const res = await fetch(GRAPHQL_URL, {
			method: "POST",
			headers: { "Content-Type": "application/json", Cookie: cookie, Referer: "https://leetcode.com" },
			body: JSON.stringify({ query: "query { userStatus { isSignedIn username } }" }),
		});
		const csrftoken = res.headers
			.getSetCookie()
			.map((c) => c.match(/^csrftoken=([^;]+)/)?.[1])
			.find(Boolean);
		const data = await res.json();
		return { user: data?.data?.userStatus, csrftoken };
	} catch (e) {
		logger.error(`Session check failed: ${e.message}`);
		return {};
	}
}

/**
 * Removes profiles nobody uses any more:
 * - the Chromium profile earlier versions kept in global storage;
 * - throwaway profiles left in the temp folder when VS Code closed during a sign-in.
 *   Only ones older than 10 minutes, so a sign-in running in another VS Code window is left alone.
 */
function removeOldProfiles(context) {
	const oldProfile = context?.globalStorageUri?.fsPath && path.join(context.globalStorageUri.fsPath, "chrome-profile");
	if (oldProfile && fs.existsSync(oldProfile)) removeDir(oldProfile);

	const cutoff = Date.now() - 2 * LOGIN_TIMEOUT_MS;
	try {
		for (const name of fs.readdirSync(os.tmpdir())) {
			if (!/^vs-leet-(msedge|chrome)-/.test(name)) continue;
			const dir = path.join(os.tmpdir(), name);
			if (fs.statSync(dir).mtimeMs < cutoff) removeDir(dir);
		}
	} catch (e) {
		logger.debug(`Couldn't clean old sign-in profiles: ${e.message}`);
	}
}

async function removeDir(dir) {
	try {
		await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
	} catch (e) {
		logger.debug(`Couldn't remove ${dir}: ${e.message}`);
	}
}

function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}
