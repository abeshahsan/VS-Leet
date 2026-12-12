// Run / Submit buttons in the solution file's title bar (and their shortcuts).
// The buttons only ask the problem page to run or submit, the same as clicking there:
// the page holds the test cases and the chosen language.
import path from "path";
import * as vscode from "vscode";
import { getPanel } from "./webview-manager.js";
import { getActiveSolutionDirectory } from "./utils/directory-manager.js";
import { slugToExtMap } from "./services/leetcode-runner.js";

let solutionPaths = [];
let openSlug = null;

// After the solutions folder changes: the buttons follow the open problem's files to the new folder.
export function refreshOpenProblem(context) {
	if (openSlug) setOpenProblem(context, openSlug);
}

// Shows the buttons on the open problem's solution files (any language), via the
// `vsLeet.solutionPaths` context key used in package.json. Call with null when the page closes.
export function setOpenProblem(context, slug) {
	openSlug = slug;
	const dir = slug ? getActiveSolutionDirectory(context) : null;
	const exts = [...new Set(Object.values(slugToExtMap))];
	// Uri.file(...).fsPath gives the same spelling as the editor's `resourcePath` (drive letter case).
	const paths = dir ? exts.map((ext) => vscode.Uri.file(path.join(dir, `${slug}.${ext}`)).fsPath) : [];
	solutionPaths = paths;
	vscode.commands.executeCommand("setContext", "vsLeet.solutionPaths", paths);
	vscode.commands.executeCommand("setContext", "vsLeet.hasProblem", paths.length > 0);
}

async function askPage(command) {
	const panel = getPanel();
	if (!panel) {
		vscode.window.showWarningMessage("Open the problem in VS-Leet first.");
		return;
	}
	// The runner reads the file from disk, so save unsaved edits to the solution first.
	for (const doc of vscode.workspace.textDocuments) {
		if (doc.isDirty && solutionPaths.includes(doc.uri.fsPath)) await doc.save();
	}
	panel.webview.postMessage({ command });
}

export function registerEditorActions(context) {
	context.subscriptions.push(
		vscode.commands.registerCommand("vs-leet.runSolution", () => askPage("trigger-run")),
		vscode.commands.registerCommand("vs-leet.submitSolution", () => askPage("trigger-submit"))
	);
}
