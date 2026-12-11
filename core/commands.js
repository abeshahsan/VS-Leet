import * as vscode from "vscode";
import { openProblemFromExtension } from "./webview-manager.js";
import { refreshSidebar, signIn, signInWithCookie, signOut } from "./auth-context.js";
import { openSettingsView } from "./settings-view.js";
import { leetcodeOutputChannel } from "../output-logger.js";
import { changeSolutionDirectory } from "./utils/directory-manager.js";
import { clearStorage } from "./utils/storage-manager.js";

export function registerCommands(context, provider) {
	context.subscriptions.push(
		vscode.commands.registerCommand("vs-leet.openProblem", async (slug) => {
			if (slug) await openProblemFromExtension(context, slug);
		}),
		vscode.commands.registerCommand("vs-leet.refresh", async () => {
			vscode.window.showInformationMessage("Refreshing problems...");
			await provider.cleanup();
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
		vscode.commands.registerCommand("vs-leet.toggleEasy", () => provider.toggleFilter("Easy")),
		vscode.commands.registerCommand("vs-leet.toggleMedium", () => provider.toggleFilter("Medium")),
		vscode.commands.registerCommand("vs-leet.toggleHard", () => provider.toggleFilter("Hard")),
		vscode.commands.registerCommand("vs-leet.addTag", async () => addTagLoop(provider)),
		vscode.commands.registerCommand("vs-leet.removeTag", (tag) => provider.toggleTagFilter(tag)),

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
		vscode.commands.registerCommand("vs-leet.refreshStatus", async () => {
			leetcodeOutputChannel.appendLine("Refreshing authentication status...");
			await refreshSidebar(context, provider);
		})
	);

	// Settings
	context.subscriptions.push(
		vscode.commands.registerCommand("vs-leet.openSettings", () => {
			openSettingsView(context);
		}),
		vscode.commands.registerCommand("vs-leet.changeSolutionDirectory", async () => {
			const newPath = await changeSolutionDirectory(context);
			if (newPath) {
				vscode.window.showInformationMessage(`Solutions directory updated to: ${newPath}`);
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

async function addTagLoop(provider) {
	const allTags = new Set();
	provider._problems.forEach((p) => p.topicTags?.forEach((t) => allTags.add(t.name)));
	const allTagsList = Array.from(allTags).sort();
	if (!allTagsList.length) {
		vscode.window.showWarningMessage("No tags available or all problems need to be loaded first.");
		return;
	}

	while (true) {
		const tagItems = [
			{ label: "✅ Done", description: "Finish selecting tags", tag: null },
			...allTagsList.map((tag) => ({
				label: `${provider._tagFilters.includes(tag) ? "☑️" : "☐"} ${tag}`,
				description: provider._tagFilters.includes(tag) ? "Selected" : "",
				tag,
			})),
		];

		const selected = await vscode.window.showQuickPick(tagItems, {
			placeHolder: `Select tags to toggle (${provider._tagFilters.length} selected) | Click "Done" to finish`,
		});

		if (!selected || selected.tag === null) break;
		provider.toggleTagFilter(selected.tag);
		provider.refresh();
	}
}
