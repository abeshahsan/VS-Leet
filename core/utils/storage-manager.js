import * as vscode from "vscode";
import { clearProblemCache } from "./problem-cache.js";
/**
 * Centralized storage manager for VS-Leet extension
 * All global storage is managed through a single JSON structure
 */

const STORAGE_KEY = "vsleet_data";

/**
 * Default storage structure with nested groups
 */
const DEFAULT_STORAGE = {
	// No "auth" here: the login is in SecretStorage (see loadAuth).
	preferences: {
		solutionDirectory: null,
	},
	ui: {
		lastProblemSlug: null,
	},
};

/**
 * Get the entire storage object
 */
function getStorage(context) {
	const stored = context.globalState.get(STORAGE_KEY);
	if (!stored) {
		return JSON.parse(JSON.stringify(DEFAULT_STORAGE)); // Deep clone
	}
	// Merge with defaults to ensure all keys exist
	return mergeWithDefaults(stored, DEFAULT_STORAGE);
}

/**
 * Save the entire storage object
 */
async function saveStorage(context, data) {
	await context.globalState.update(STORAGE_KEY, data);
}

/**
 * Merge stored data with defaults (handles nested objects)
 */
function mergeWithDefaults(stored, defaults) {
	const result = { ...defaults };
	for (const key in stored) {
		if (typeof stored[key] === "object" && stored[key] !== null && !Array.isArray(stored[key])) {
			result[key] = { ...defaults[key], ...stored[key] };
		} else {
			result[key] = stored[key];
		}
	}
	return result;
}

/**
 * Get a nested value from storage
 * @param {string} path - Dot notation path (e.g., "preferences.solutionDirectory")
 */
export function getStorageValue(context, path) {
	const storage = getStorage(context);
	const keys = path.split(".");
	let value = storage;
	for (const key of keys) {
		value = value?.[key];
		if (value === undefined) break;
	}
	return value;
}

/**
 * Set a nested value in storage
 * @param {string} path - Dot notation path (e.g., "preferences.solutionDirectory")
 */
export async function setStorageValue(context, path, value) {
	const storage = getStorage(context);
	const keys = path.split(".");
	const lastKey = keys.pop();
	let target = storage;

	// Navigate to the parent object
	for (const key of keys) {
		if (!target[key] || typeof target[key] !== "object") {
			target[key] = {};
		}
		target = target[key];
	}

	target[lastKey] = value;
	await saveStorage(context, storage);
}

/**
 * Clear all storage
 */
export async function clearStorage(context) {
	await saveStorage(context, JSON.parse(JSON.stringify(DEFAULT_STORAGE)));
	await setCookies(context, null);
	await setCsrfToken(context, null);
	clearProblemCache(context);
	try {
		const { default: logger } = await import("../logger.js");
		logger.info("Storage cleared");
	} catch (e) {
		// Logger not available
	}
}

/**
 * check if storage key exists
 */
export function hasStorageKey(context) {
	const storage = getStorage(context);
	return !!storage;
}

// ===== Convenience methods for common operations =====

// Auth
// The LeetCode session cookie and csrf token are kept in VS Code's SecretStorage (encrypted with the
// system keychain: Windows Credential Manager, macOS Keychain, Linux Secret Service), never in
// globalState, which is a plain database file other programs and extensions can read.
// Read once at start (loadAuth) into memory, so getCookies / getCsrfToken stay synchronous.
const SECRET_COOKIES = "vs-leet.cookies";
const SECRET_CSRF = "vs-leet.csrfToken";
const auth = { cookies: null, csrfToken: null };

/** Reads the login from SecretStorage; moves one an earlier version left in globalState. Call before anything reads it. */
export async function loadAuth(context) {
	try {
		const [cookies, csrfToken] = await Promise.all([context.secrets.get(SECRET_COOKIES), context.secrets.get(SECRET_CSRF)]);
		auth.cookies = cookies || null;
		auth.csrfToken = csrfToken || null;
	} catch (e) {
		reportSecretError("read", e);
	}

	// Earlier versions kept the login in globalState: move it, then delete it there. If the keychain
	// can't take it, it stays where it was (still signed in after a restart) and is moved next time.
	const old = context.globalState.get(STORAGE_KEY)?.auth;
	// A different login already in the keychain is newer: the old one is only dropped.
	if (old) {
		let moved = true;
		if (!auth.cookies || auth.cookies === old.cookies) {
			for (const [key, field] of [[SECRET_COOKIES, "cookies"], [SECRET_CSRF, "csrfToken"]]) {
				if (!auth[field] && old[field]) moved = (await storeSecret(context, key, field, old[field], false)) && moved;
			}
		}
		if (moved) await dropOldAuth(context);
	}

	// A sign-in or sign-out in another VS Code window
	context.subscriptions.push(
		context.secrets.onDidChange(async ({ key }) => {
			if (key !== SECRET_COOKIES && key !== SECRET_CSRF) return;
			try {
				auth[key === SECRET_COOKIES ? "cookies" : "csrfToken"] = (await context.secrets.get(key)) || null;
			} catch (e) {
				reportSecretError("read", e);
			}
		}),
	);
}

export function getCookies() {
	return auth.cookies;
}

/** @returns {Promise<boolean>} false if the keychain couldn't be used (the value is then kept in memory only). */
export async function setCookies(context, cookies) {
	return storeSecret(context, SECRET_COOKIES, "cookies", cookies);
}

export function getCsrfToken() {
	return auth.csrfToken;
}

export async function setCsrfToken(context, token) {
	return storeSecret(context, SECRET_CSRF, "csrfToken", token);
}

// If the keychain can't be used, the login still works until VS Code closes; it is never written anywhere else.
// A new sign-in or a sign-out replaces any login an earlier version left in globalState, so that one
// can't come back at the next start.
async function storeSecret(context, key, field, value, replacesOld = true) {
	auth[field] = value || null;
	if (replacesOld) await dropOldAuth(context);
	try {
		if (value) await context.secrets.store(key, value);
		else await context.secrets.delete(key);
		return true;
	} catch (e) {
		reportSecretError(value ? "save" : "delete", e);
		return false;
	}
}

async function dropOldAuth(context) {
	const stored = context.globalState.get(STORAGE_KEY);
	if (!stored?.auth) return;
	const { auth: _removed, ...rest } = stored;
	await context.globalState.update(STORAGE_KEY, rest);
}

async function reportSecretError(action, e) {
	try {
		const { default: logger } = await import("../logger.js");
		logger.warn(`Couldn't ${action} the login in the system keychain: ${e.message}`);
	} catch {
		// Logger not available
	}
}

// Preferences

// The language every problem opens in: the vs-leet.defaultLanguage setting. Picking another
// language on a problem page changes that problem only.
export function getDefaultLanguage() {
	return vscode.workspace.getConfiguration("vs-leet").get("defaultLanguage") || "cpp";
}

// Up to 1.0.x the language last picked on a problem page was saved here instead. Move it to
// the setting once (unless the setting is already set, or it isn't a language the setting
// offers, e.g. "mysql"), then forget it.
export async function moveDefaultLanguageToSetting(context) {
	const saved = getStorageValue(context, "preferences.defaultLanguage");
	if (saved === undefined) return;
	const config = vscode.workspace.getConfiguration("vs-leet");
	const offered = context.extension.packageJSON.contributes.configuration.properties["vs-leet.defaultLanguage"].enum;
	if (saved && saved !== "cpp" && offered.includes(saved) && config.inspect("defaultLanguage")?.globalValue === undefined) {
		await config.update("defaultLanguage", saved, vscode.ConfigurationTarget.Global);
	}
	await setStorageValue(context, "preferences.defaultLanguage", undefined);
}

export function getSolutionDirectory(context) {
	return getStorageValue(context, "preferences.solutionDirectory");
}

export async function setSolutionDirectory(context, path) {
	await setStorageValue(context, "preferences.solutionDirectory", path);
}

// UI State
export function getLastProblemSlug(context) {
	return getStorageValue(context, "ui.lastProblemSlug");
}

export async function setLastProblemSlug(context, slug) {
	await setStorageValue(context, "ui.lastProblemSlug", slug);
}
