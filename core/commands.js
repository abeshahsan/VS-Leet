import * as vscode from "vscode";
import { openProblemFromExtension } from "./webview-manager.js";
import { getUsername, refreshSidebar, signIn, signInWithCookie, signOut } from "./auth-context.js";
import { leetcodeOutputChannel } from "../output-logger.js";
import { chooseSolutionDirectory } from "./utils/directory-manager.js";
import { refreshOpenProblem } from "./editor-actions.js";
import { clearStorage } from "./utils/storage-manager.js";
import { forgetProblemDetails } from "./services/problem-service.js";

export function registerCommands(context, provider) {
	context.subscriptions.push(
		vscode.commands.registerCommand("vs-leet.openProblem", async (slug) => {
			if (slug) await openProblemFromExtension(context, slug);
		}),
		vscode.commands.registerCommand("vs-leet.checkConnection", () => refreshSidebar(context, provider)), // the "You are offline" row
		vscode.commands.registerCommand("vs-leet.refresh", async () => {
			vscode.window.showInformationMessage("Refreshing problems...");
			forgetProblemDetails(); // problems opened again are fetched fresh too
			provider.refreshList();
		}),
		vscode.commands.registerCommand("vs-leet.clearFilter", () => {
			provider.clearFilters();
			vscode.window.showInformationMessage("Filters cleared");
		}),
		vscode.commands.registerCommand("vs-leet.search", async () => {
			const term = await vscode.window.showInputBox({
				prompt: "Search problems by ID, title, or slug",
				placeHolder: "e.g. 1. Two Sum",
				value: provider._searchTerm || "",
			});
			if (term !== undefined) provider.setSearch(term.trim() || null);
		}),
		vscode.commands.registerCommand("vs-leet.addDifficulty", (level) => provider.addDifficulty(level)),
		vscode.commands.registerCommand("vs-leet.addTag", async () => pickTags(provider)),
		// The ✕ on an active filter row; VS Code passes the row itself.
		vscode.commands.registerCommand("vs-leet.clearSearch", () => provider.setSearch(null)),
		vscode.commands.registerCommand("vs-leet.clearDifficulty", (item) => provider.removeDifficulty(item?.filterValue)),
		vscode.commands.registerCommand("vs-leet.clearTag", (item) => provider.removeTagFilter(item?.filterValue)),

	);

	// Auth
	context.subscriptions.push(
		vscode.commands.registerCommand("vs-leet.signIn", async () => {
			try {
				await signIn(context, provider);
			} catch (e) {
				vscode.window.showErrorMessage(`Login failed: ${e.message}`);
			}
		}),
		vscode.commands.registerCommand("vs-leet.signInWithCookie", async () => {
			try {
				await signInWithCookie(context, provider);
			} catch (e) {
				vscode.window.showErrorMessage(`Login failed: ${e.message}`);
			}
		}),
		vscode.commands.registerCommand("vs-leet.signOut", async () => {
			await signOut(context, provider);
		}),
		vscode.commands.registerCommand("vs-leet.openProfile", async () => {
			const username = getUsername();
			if (!username) {
				vscode.window.showWarningMessage("Couldn't find your LeetCode username. Try signing in again.");
				return;
			}
			await vscode.env.openExternal(vscode.Uri.parse(`https://leetcode.com/u/${encodeURIComponent(username)}/`));
		}),
		vscode.commands.registerCommand("vs-leet.refreshStatus", async () => {
			leetcodeOutputChannel.appendLine("Refreshing authentication status...");
			await refreshSidebar(context, provider);
		})
	);

	// Settings
	context.subscriptions.push(
		vscode.commands.registerCommand("vs-leet.openSettings", () => {
			vscode.commands.executeCommand("workbench.action.openSettings", `@ext:${context.extension.id}`);
		}),
		vscode.commands.registerCommand("vs-leet.changeSolutionDirectory", async () => {
			const newPath = await chooseSolutionDirectory(context);
			if (newPath) {
				provider.update();
				refreshOpenProblem(context);
			}
		}),
		vscode.commands.registerCommand("vs-leet.clearStorage", async () => {
			const choice = await vscode.window.showWarningMessage(
				"This will clear all VS-Leet data including login, preferences, and directory settings. Continue?",
				{ modal: true },
				"Clear All"
			);
			if (choice === "Clear All") {
				await clearStorage(context);
				vscode.window.showInformationMessage("VS-Leet storage cleared. Please reload the window.");
			}
		})
	);
}

async function pickTags(provider) {
	if (provider._loading) {
		vscode.window.showInformationMessage("Problems are still loading. Pick tags once the list is in.");
		return;
	}
	const counts = new Map();
	provider._problems.forEach((p) => p.tags?.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
	if (!counts.size) {
		vscode.window.showWarningMessage("No tags to pick: the problem list hasn't loaded.");
		return;
	}

	// VS Code's own multi-select: checkboxes, OK to apply, Esc to leave the filters as they were.
	const items = [...counts.keys()].sort().map((tag) => ({
		label: tag,
		description: `${counts.get(tag)}`,
		picked: provider._tagFilters.includes(tag),
	}));
	const picked = await vscode.window.showQuickPick(items, {
		canPickMany: true,
		title: "Filter by Tags",
		placeHolder: "Problems must have every tag you pick",
	});
	if (picked) provider.setTagFilters(picked.map((i) => i.label));
}
