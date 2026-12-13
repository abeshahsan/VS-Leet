// Opens the user's installed Edge, Chrome or Brave for sign-in and reads its cookies.
// Replaces Playwright, which did the same with ~7 MB of code and ~30 MB held after a sign-in.
//
// Security:
// - The browser is controlled over a private pipe (--remote-debugging-pipe, as Playwright does),
//   never a debugging port: no other program and no web page can connect to it.
// - Chromium's sandbox stays on (no --no-sandbox).
// - A throwaway profile: the user's own browser data is never read or touched, and nothing is synced into it.
// - The browser is started only from the fixed install folders, with an argument list (no shell, no PATH lookup).
// - Nothing is sent to the page; only cookies are read. Cookies are never logged.

import { spawn, spawnSync } from "child_process";
import fs from "fs";
import path from "path";

const BROWSERS = [
	{
		name: "Microsoft Edge",
		win32: "Microsoft\\Edge\\Application\\msedge.exe",
		darwin: "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
		linux: "/opt/microsoft/msedge/msedge",
	},
	{
		name: "Google Chrome",
		win32: "Google\\Chrome\\Application\\chrome.exe",
		darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
		linux: "/opt/google/chrome/chrome",
	},
	{
		name: "Brave",
		win32: "BraveSoftware\\Brave-Browser\\Application\\brave.exe",
		darwin: "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
		linux: "/opt/brave.com/brave/brave",
	},
];

const START_TIMEOUT_MS = 30_000; // from start until the window is open
const COMMAND_TIMEOUT_MS = 10_000;
const CLOSE_TIMEOUT_MS = 5_000; // a polite close, then the process is killed

/** The installed browsers, in the order to try them. Same places Playwright looks. */
export function findBrowsers(platform = process.platform, env = process.env, exists = fileExists) {
	const roots =
		platform === "win32"
			? [
					env.LOCALAPPDATA,
					env.PROGRAMFILES,
					env["PROGRAMFILES(X86)"],
					env.HOMEDRIVE && `${env.HOMEDRIVE}\\Program Files`,
					env.HOMEDRIVE && `${env.HOMEDRIVE}\\Program Files (x86)`,
				].filter(Boolean)
			: [""];
	const found = [];
	for (const browser of BROWSERS) {
		const suffix = browser[platform];
		if (!suffix) continue;
		const file = roots.map((root) => (root ? path.win32.join(root, suffix) : suffix)).find(exists);
		if (file) found.push({ name: browser.name, file });
	}
	return found;
}

function fileExists(file) {
	try {
		return fs.statSync(file).isFile();
	} catch {
		return false;
	}
}

/**
 * Starts the browser on `url` with the given throwaway profile and waits until its window is open.
 * @returns {Promise<SignInBrowser>} rejects if the browser can't be started.
 */
export async function openBrowser(file, profile, url) {
	const args = [
		`--user-data-dir=${profile}`,
		"--remote-debugging-pipe",
		"--no-first-run",
		"--no-default-browser-check",
		"--disable-search-engine-choice-screen",
		"--no-service-autorun",
		// Keeps Edge from staying alive in the background after its window closes.
		"--disable-component-extensions-with-background-pages",
		// Edge can restart itself on Windows and lose the pipe.
		"--edge-skip-compat-layer-relaunch",
		// Without these, Edge signs the throwaway profile in to the Windows user's Microsoft account
		// and downloads their synced passwords, history and favorites into it.
		"--disable-features=msForceBrowserSignIn,msImplicitSignin",
		"--disable-sync",
		"--start-maximized",
		// The control pipe makes the browser tell pages it is automated (navigator.webdriver), and LeetCode's
		// Cloudflare check then fails. This turns that signal off.
		"--disable-blink-features=AutomationControlled",
		// Hides the browser's "unsupported command-line flag" bar, shown for the line above. That bar is generic;
		// the flag only changes what pages are told, not the sandbox or any other protection.
		"--test-type",
	];
	// No keychain prompts on Mac and Linux; the profile is deleted after sign-in.
	if (process.platform !== "win32") args.push("--password-store=basic", "--use-mock-keychain");
	args.push(url);

	const child = spawn(file, args, {
		stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
		detached: process.platform !== "win32", // its own process group, so the whole tree can be killed
		windowsHide: false,
	});
	const browser = new SignInBrowser(child);
	try {
		await browser._started();
		return browser;
	} catch (e) {
		await browser.close();
		throw e;
	}
}

class SignInBrowser {
	constructor(child) {
		this._child = child;
		this._nextId = 1;
		this._pending = new Map();
		this._pages = new Set();
		this._exited = false;
		this._closedHandlers = [];
		this._buffer = [];

		this._exit = new Promise((resolve) => {
			child.once("exit", () => {
				this._exited = true;
				resolve();
			});
			child.once("error", (e) => {
				this._error = e;
				this._exited = true;
				resolve();
			});
		});
		this._exit.then(() => this._onGone());

		const [, , , toBrowser, fromBrowser] = child.stdio;
		this._out = toBrowser;
		toBrowser?.on("error", () => {}); // EPIPE once the browser has gone; handled by "exit"
		fromBrowser?.on("error", () => {});
		fromBrowser?.on("data", (chunk) => this._read(chunk));
		fromBrowser?.on("close", () => this._onGone());
	}

	/** True once the window was closed (or the browser exited). */
	get closed() {
		return this._gone === true;
	}

	/** Calls `handler` once, when the user closes the window or the browser exits. */
	onClosed(handler) {
		if (this._gone) handler();
		else this._closedHandlers.push(handler);
	}

	/** LeetCode's cookies: the ones the browser would send to https://leetcode.com/. */
	async leetcodeCookies() {
		const { cookies } = await this._send("Storage.getCookies");
		return cookies.filter((c) => (c.domain === "leetcode.com" || c.domain === ".leetcode.com") && c.path === "/");
	}

	bringToFront() {
		const [targetId] = this._pages;
		if (targetId) this._send("Target.activateTarget", { targetId }).catch(() => {});
	}

	/** Closes the browser and waits until its process has exited. Safe to call more than once. */
	async close() {
		this._closing = true;
		if (this._exited) return;
		this._send("Browser.close").catch(() => {});
		const timer = new Promise((resolve) => setTimeout(resolve, CLOSE_TIMEOUT_MS));
		await Promise.race([this._exit, timer]);
		if (!this._exited) {
			this._kill();
			await Promise.race([this._exit, new Promise((resolve) => setTimeout(resolve, CLOSE_TIMEOUT_MS))]);
		}
	}

	async _started() {
		const timeout = setTimeout(() => this._startFailed?.(new Error("the window didn't open in time")), START_TIMEOUT_MS);
		try {
			await new Promise((resolve, reject) => {
				this._startOk = resolve;
				this._startFailed = reject;
				this._exit.then(() => reject(this._error ?? new Error("the browser exited during start-up")));
				// Tell us about every tab and window, including the ones open already.
				this._send("Target.setDiscoverTargets", { discover: true }).catch(reject);
			});
		} finally {
			clearTimeout(timeout);
			this._startOk = this._startFailed = null;
		}
	}

	_send(method, params = {}) {
		if (this._gone || !this._out?.writable) return Promise.reject(new Error("The browser has closed"));
		const id = this._nextId++;
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this._pending.delete(id);
				reject(new Error(`${method} timed out`));
			}, COMMAND_TIMEOUT_MS);
			this._pending.set(id, { resolve, reject, timer });
			this._out.write(`${JSON.stringify({ id, method, params })}\0`);
		});
	}

	// Messages from the browser are JSON, each ended by a NUL byte; a chunk can hold several or part of one.
	_read(chunk) {
		let start = 0;
		let end;
		while ((end = chunk.indexOf(0, start)) !== -1) {
			this._buffer.push(chunk.subarray(start, end));
			const text = Buffer.concat(this._buffer).toString("utf8");
			this._buffer = [];
			start = end + 1;
			try {
				this._dispatch(JSON.parse(text));
			} catch {
				// Not ours to fix; a broken message is skipped.
			}
		}
		if (start < chunk.length) this._buffer.push(chunk.subarray(start));
	}

	_dispatch(message) {
		if (message.id) {
			const call = this._pending.get(message.id);
			if (!call) return;
			this._pending.delete(message.id);
			clearTimeout(call.timer);
			if (message.error) call.reject(new Error(message.error.message));
			else call.resolve(message.result ?? {});
			return;
		}
		const { method, params } = message;
		if (method === "Target.targetCreated" && params?.targetInfo?.type === "page") {
			this._pages.add(params.targetInfo.targetId);
			this._startOk?.();
		} else if (method === "Target.targetDestroyed" && this._pages.delete(params?.targetId)) {
			// The last tab is gone: the user closed the window. The browser may stay running in the
			// background (Edge can), so close it rather than wait for it to exit.
			if (this._pages.size === 0 && !this._closing) {
				this._onGone();
				this.close();
			}
		}
	}

	_onGone() {
		if (this._gone) return;
		this._gone = true;
		for (const { reject, timer } of this._pending.values()) {
			clearTimeout(timer);
			reject(new Error("The browser has closed"));
		}
		this._pending.clear();
		for (const handler of this._closedHandlers.splice(0)) handler();
	}

	_kill() {
		const pid = this._child.pid;
		if (!pid || this._exited) return;
		try {
			if (process.platform === "win32") {
				spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true });
			} else {
				process.kill(-pid, "SIGKILL");
			}
		} catch {
			try {
				this._child.kill("SIGKILL");
			} catch {
				// Already gone.
			}
		}
	}
}
