import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import logger from "../logger.js";
import { getSolutionDirectory, setSolutionDirectory } from "./storage-manager.js";

/**
 * Get the current solution directory path from storage (null until one is chosen)
 */
export { getSolutionDirectory } from "./storage-manager.js";

/**
 * The folder solution files go in: the one chosen, or, before one is chosen, the default.
 */
export function getActiveSolutionDirectory(context) {
	return getSolutionDirectory(context) || getDefaultDirectory();
}

/**
 * The default: <workspace>/Solutions, or ~/LeetCode-Solutions with no folder open.
 */
export function getDefaultDirectory() {
	const workspaceFolders = vscode.workspace.workspaceFolders;
	if (workspaceFolders && workspaceFolders.length > 0) {
		return path.join(workspaceFolders[0].uri.fsPath, "Solutions");
	}
	const homeDir = process.env.HOME || process.env.USERPROFILE || process.env.HOMEPATH;
	if (!homeDir) {
		return "LeetCode-Solutions"; // Last resort: relative path
	}
	return path.join(homeDir, "LeetCode-Solutions");
}

// Creates the folder if needed and saves it. Throws if it can't be created.
async function useDirectory(context, directoryPath) {
	fs.mkdirSync(directoryPath, { recursive: true });
	await setSolutionDirectory(context, directoryPath);
	logger.info(`Solution directory saved: ${directoryPath}`);
	return directoryPath;
}

async function showDirectoryPicker() {
	const result = await vscode.window.showOpenDialog({
		canSelectFiles: false,
		canSelectFolders: true,
		canSelectMany: false,
		openLabel: "Use This Folder",
		title: "Choose where to save your solutions",
	});
	return result?.[0]?.fsPath ?? null;
}

/**
 * Folder picker straight away, e.g. when the current folder can't be used.
 * Returns the new folder, or null if cancelled. Throws if the folder can't be created.
 */
export async function pickSolutionDirectory(context) {
	const selectedPath = await showDirectoryPicker();
	if (!selectedPath) return null;
	return useDirectory(context, selectedPath);
}

/**
 * The setup row and "VS-Leet: Change Solutions Folder": the default or a folder of your own.
 * Returns the folder, or null if cancelled. On failure, says why and offers to choose again.
 */
export async function chooseSolutionDirectory(context) {
	const current = getSolutionDirectory(context);
	const defaultPath = getDefaultDirectory();
	const items = [
		{ label: "$(folder) Use the default folder", detail: defaultPath, pick: "default" },
		{ label: "$(folder-opened) Choose Folder…", detail: "Pick any folder on this computer", pick: "browse" },
	];
	const choice = await vscode.window.showQuickPick(items, {
		title: "Where should your solutions be saved?",
		placeHolder: current ? `Now: ${current}` : "Each problem's solution is saved here as a file",
	});
	if (!choice) return null;
	try {
		return choice.pick === "default" ? await useDirectory(context, defaultPath) : await pickSolutionDirectory(context);
	} catch (err) {
		logger.error(`Failed to use the solutions folder: ${err.message}`);
		const again = await vscode.window.showErrorMessage(
			`Couldn't use that folder: ${err.message}. Choose another one.`,
			"Choose Again"
		);
		return again ? chooseSolutionDirectory(context) : null;
	}
}
