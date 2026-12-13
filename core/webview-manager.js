import * as vscode from "vscode";
import { runLoginProcess } from "./login-manager.js";
import { refreshSidebar } from "./auth-context.js"; // a cycle, but only used inside functions
import { getWebviewHtml, setPanelIcon } from "./services/webview-template.js";
import { openOrCreateSolutionFile, ensureSolutionFile } from "./services/solution-file.js";
import { runRemote, submitSolution } from "./services/leetcode-runner.js";
import { openProblemFromSlug, sendProblemToPage, setPageLanguage, getShownDetails, getProblemDetailsJson, markProblemStatus } from "./services/problem-service.js";
import logger from "./logger.js";
import { pickSolutionDirectory } from "./utils/directory-manager.js";
import { saveWebviewState, getWebviewState } from "./webview-serializer.js";
import { setOpenProblem, refreshOpenProblem } from "./editor-actions.js";

let panel;
let _provider; // Store provider reference for login refresh

export function setProvider(provider) {
	_provider = provider;
}

export function setPanel(panelInstance) {
	panel = panelInstance;
}

export function getPanel() {
	return panel;
}

export function createOrShowWebview(context) {
	const savedState = context.globalState.get("leetcode_state") || {};

	if (_revealExistingPanel()) return panel;

	panel = _createPanel(context, savedState);
	_attachWebviewHandlers(panel, context);
	_attachDisposeHandler(panel);

	return panel;
}

function _revealExistingPanel() {
	if (!panel) return false;
	try {
		panel.reveal(vscode.ViewColumn.One);
		return true;
	} catch (error) {
		// Panel is disposed or cannot be revealed
		panel = null;
		return false;
	}
}

function _createPanel(context, savedState) {
	const newPanel = vscode.window.createWebviewPanel(
		"vs-leet-webview",
		"VS-Leet",
		vscode.ViewColumn.One,
		{
			enableScripts: true,
			retainContextWhenHidden: true,
		}
	);

	setPanelIcon(newPanel, context.extensionPath);
	newPanel.webview.html = getWebviewHtml(newPanel.webview, context.extensionPath, savedState);

	// Override getState for proper serialization
	const originalGetState = newPanel.webview.getState;
	newPanel.webview.getState = () => {
		return getWebviewState(newPanel) || originalGetState?.call(newPanel.webview);
	};
	
	return newPanel;
}

export function _attachWebviewHandlers(panelInstance, context) {
	panelInstance.webview.onDidReceiveMessage(async (message) => {
		try {
			await _handleWebviewMessage(message, panelInstance, context);
		} catch (err) {
			logger.error(`Webview message handling error: ${err.message}`);
			vscode.window.showErrorMessage(`Error: ${err.message}`);
		}
	});
}

function _attachDisposeHandler(panelInstance) {
	panelInstance.onDidDispose(() => {
		panel = undefined;
		setOpenProblem(null, null);
	}, null, []);
}

// Opens (or creates) the solution file. If that fails (e.g. the folder can't be created or
// written), the message offers another folder or a retry.
async function openSolutionFile(context, args) {
	try {
		await openOrCreateSolutionFile(context, args);
	} catch (err) {
		logger.error(`Failed to open solution file: ${err.message}`);
		await offerSolutionFileFix(context, args, err);
	}
}

async function offerSolutionFileFix(context, args, err) {
	const choice = await vscode.window.showErrorMessage(
		`Couldn't open the solution file: ${err.message || err}`,
		"Choose Another Folder",
		"Try Again"
	);
	if (choice === "Choose Another Folder") {
		try {
			if (!(await pickSolutionDirectory(context))) return; // picker cancelled
			refreshOpenProblem(context);
		} catch (pickErr) {
			// The picked folder can't be created either: say so, offer the same choices.
			logger.error(`Failed to use the picked folder: ${pickErr.message}`);
			return offerSolutionFileFix(context, args, pickErr);
		}
		await openSolutionFile(context, args);
	} else if (choice === "Try Again") {
		await openSolutionFile(context, args);
	}
}

// Before Run / Submit: the solution file must be on disk (see ensureSolutionFile). If it is gone,
// the page is told why, and a message offers to create it again or to use another folder.
function solutionFileReady(context, panelInstance, { slug, langSlug }, errorCommand) {
	if (!slug || !langSlug || ensureSolutionFile(context, slug, langSlug)) return true;
	const error = "The solution file is missing: it was deleted, moved or can't be written. Create it again, then run.";
	panelInstance.webview.postMessage({ command: errorCommand, error });
	offerMissingFileFix(context, panelInstance, { slug, langSlug }); // not awaited: waits for a click
	return false;
}

async function offerMissingFileFix(context, panelInstance, { slug, langSlug }) {
	const choice = await vscode.window.showErrorMessage(
		`The solution file for "${slug}" is missing. It was deleted or moved, or its folder can't be used.`,
		"Create It Again",
		"Choose Another Folder"
	);
	if (!choice) return;
	if (choice === "Choose Another Folder") {
		try {
			if (!(await pickSolutionDirectory(context))) return; // picker cancelled
			refreshOpenProblem(context);
		} catch (err) {
			logger.error(`Failed to use the picked folder: ${err.message}`);
			return offerSolutionFileFix(context, { slug, langSlug }, err);
		}
	}
	// The starter code for the language, from the problem on the page (or LeetCode).
	let code;
	try {
		const details = getShownDetails(panelInstance) || (await getProblemDetailsJson(context, slug));
		code = details?.codeSnippets?.find((c) => c.langSlug === langSlug)?.code;
	} catch (err) {
		logger.error(`Failed to get the starter code: ${err.message}`);
	}
	await openSolutionFile(context, { slug, langSlug, code });
}

async function _handleWebviewMessage(message, panelInstance, context) {
	switch (message.command) {
		case "ready":
		case "retry":
			// The page loaded (first open, its Reload button, or a restore), or its Try again
			// button was clicked after a failed download: send the problem, fetching it if needed.
			try {
				const slug = await sendProblemToPage(context, panelInstance);
				// Same as after an open: remember it, and show Run / Submit on its solution files.
				if (slug) await saveWebviewState(panelInstance, slug, context);
			} catch (err) {
				logger.error(`Failed to send problem to page: ${err.message}`); // already shown to the user
			}
			break;

		case "login": {
			const result = await runLoginProcess(panelInstance, context, _provider);
			if (result && _provider) await refreshSidebar(context, _provider, { signedInAs: result.username });
			break;
		}

		case "open-solution-file": {
			const { slug, langSlug, code } = message;
			// Not awaited: on failure its message waits for a click.
			openSolutionFile(context, { slug, langSlug, code });
			break;
		}

		case "run-remote": {
			logger.info(`Run: ${message.slug} (${message.langSlug})`);
			if (!solutionFileReady(context, panelInstance, message, "runError")) break;
			runRemote(panelInstance, context, message);
			break;
		}

		case "submit-code": {
			logger.info(`Submit: ${message.slug} (${message.langSlug})`);
			if (!solutionFileReady(context, panelInstance, message, "submitError")) break;
			const final = await submitSolution(panelInstance, context, message);
			// The verdict on the sidebar row and the kept problem at once, without reloading the list
			if (final?.state === "SUCCESS" && final.status_msg) {
				const status = final.status_msg === "Accepted" ? "ac" : "notac";
				_provider?.markStatus(message.slug, status);
				markProblemStatus(message.slug, status);
			}
			break;
		}

		case "open-on-leetcode": {
			// The Premium notice's button. Only LeetCode's own problem page, with the slug escaped.
			const { slug } = message;
			if (typeof slug === "string" && slug) {
				await vscode.env.openExternal(vscode.Uri.parse(`https://leetcode.com/problems/${encodeURIComponent(slug)}/`));
			}
			break;
		}

		case "language-changed": {
			// For this problem only; the next one opens in the vs-leet.defaultLanguage setting.
			const { langSlug } = message;
			if (langSlug) setPageLanguage(panelInstance, langSlug);
			break;
		}
	}
}
export function closeWebview() {
	if (panel) {
		try {
			panel.dispose();
			panel = undefined;
		} catch (error) {
			// Panel might already be disposed
		}
	}
}

export async function openProblemFromExtension(context, titleSlug) {
	try {
		createOrShowWebview(context);
	} catch (err) {
		logger.error(`Failed to open problem: ${err.message}`);
		vscode.window.showErrorMessage(`Failed to open problem: ${err.message}`);
		return;
	}
	try {
		await openProblemFromSlug(context, titleSlug, panel);
		// Save problem slug for serialization
		await saveWebviewState(panel, titleSlug, context);
	} catch (err) {
		// openProblemFromSlug has already told the user (popup and page); only log it.
		logger.error(`Failed to open problem: ${err.message}`);
	}
}
