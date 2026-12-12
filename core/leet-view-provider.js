import * as vscode from "vscode";
import { ProblemListQuery } from "./services/leetcode-queries.js";
import logger from "./logger.js";
import { getCookies } from "./utils/storage-manager.js";
import { readProblemCache, writeProblemCache } from "./utils/problem-cache.js";
import { getUsername } from "./auth-context.js";
import { getSolutionDirectory, getDefaultDirectory } from "./utils/directory-manager.js";

const PAGE_SIZE = 100; // LeetCode's cap per request
const PARALLEL_PAGES = 8;

// VS-Leet's own colours (package.json "colors"), so themes and users can override them.
function difficultyColor(difficulty) {
	return new vscode.ThemeColor(`vsleet.difficulty${difficulty}`);
}

export class LeetViewProvider {
	constructor(context) {
		this.context = context;
		this._onDidChangeTreeData = new vscode.EventEmitter();
		this.onDidChangeTreeData = this._onDidChangeTreeData.event;

		this._problems = [];
		this._loading = false;
		this._loadFailed = false;
		this._updating = false; // showing the saved list while a fresh one loads
		this._loadRun = 0;
		this._loaded = 0;
		this._total = 0;
		this._filters = [];
		this._searchTerm = null;
		this._tagFilters = [];
	}

	update() {
		this._onDidChangeTreeData.fire();
	}

	refresh() {
		this.update();
	}

	cleanup() {
		this._problems = [];
		this._loading = false;
		this._updating = false;
		this._loadFailed = false;
		this._loadRun++; // drop any load still running
		this.update();
		logger.debug("Forcing problem list refresh...");
	}

	// Clicking a difficulty row turns it on; clicking it again or its ✕ (inline action) turns it off.
	addDifficulty(level) {
		if (!this._filters.includes(level)) this._filters.push(level);
		this.update();
	}

	removeDifficulty(level) {
		this._filters = this._filters.filter((f) => f !== level);
		this.update();
	}

	clearFilters() {
		this._filters = [];
		this._searchTerm = null;
		this._tagFilters = [];
		this.update();
	}

	setSearch(term) {
		this._searchTerm = term;
		this.update();
	}

	setTagFilters(tags) {
		this._tagFilters = [...tags];
		this.update();
	}

	removeTagFilter(tag) {
		this._tagFilters = this._tagFilters.filter((t) => t !== tag);
		this.update();
	}

	getTreeItem(element) {
		return element;
	}

	async getChildren(element) {
		const cookies = getCookies(this.context);
		const loggedIn = !!cookies;

		logger.debug(`Getting children for element: ${JSON.stringify(element)}`);

		if (!element) return this._getRootItems(loggedIn);
		if (element.label === "Filters") return this._getFilterItems();
		if (element.label && element.label.startsWith("Problems")) return this._getProblemItems(cookies);

		return [];
	}

	_getRootItems(loggedIn) {
		const folder = getSolutionDirectory(this.context);
		if (loggedIn && folder) return [this._createFiltersRoot(), this._createProblemsRoot()];
		return this._createSetupItems(loggedIn, folder);
	}

	_createFiltersRoot() {
		const filtersRoot = new vscode.TreeItem("Filters", vscode.TreeItemCollapsibleState.Collapsed);
		filtersRoot.iconPath = new vscode.ThemeIcon("filter");
		filtersRoot.contextValue = "filtersRoot";
		return filtersRoot;
	}

	_createProblemsRoot() {
		const problemsLabel = this._buildProblemsLabel();
		const problemsRoot = new vscode.TreeItem(problemsLabel, vscode.TreeItemCollapsibleState.Expanded);
		problemsRoot.iconPath = new vscode.ThemeIcon("list-tree");
		problemsRoot.contextValue = "problemsRoot";
		if (this._updating) problemsRoot.description = "Updating…";
		return problemsRoot;
	}

	// "Getting ready": one row per step, ticked when done. The list shows once both are done.
	_createSetupItems(loggedIn, folder) {
		const header = new vscode.TreeItem("Getting ready", vscode.TreeItemCollapsibleState.None);
		header.description = `${Number(loggedIn) + Number(!!folder)} of 2 done`;
		header.tooltip = "Two steps before the problem list";
		header.iconPath = new vscode.ThemeIcon("rocket");

		const signIn = this._createStepItem(
			"Sign in to LeetCode",
			loggedIn,
			loggedIn ? `Signed in${getUsername() ? ` as ${getUsername()}` : ""}` : "Click to sign in",
			{ command: "vs-leet.signIn", title: "Sign In" }
		);
		const chooseFolder = this._createStepItem(
			"Choose a solutions folder",
			!!folder,
			folder || `Default: ${getDefaultDirectory()}`,
			{ command: "vs-leet.changeSolutionDirectory", title: "Choose Solutions Folder" }
		);
		chooseFolder.tooltip = folder
			? `Solutions are saved in ${folder}. Click to change.`
			: "Each problem you open gets a solution file in this folder. Click to choose.";
		return [header, signIn, chooseFolder];
	}

	_createStepItem(label, done, description, command) {
		const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);
		item.iconPath = done
			? new vscode.ThemeIcon("pass-filled", new vscode.ThemeColor("charts.green"))
			: new vscode.ThemeIcon("circle-large-outline");
		item.description = description;
		item.tooltip = description;
		// A done sign-in step has nothing to do on click; the folder step can always be changed.
		if (!done || command.command !== "vs-leet.signIn") item.command = command;
		return item;
	}

	_getFilterItems() {
		const items = [];
		items.push(this._buildSearchItem());
		items.push(...this._buildDifficultyItems());

		if (this._tagFilters.length > 0) items.push(...this._buildTagFilterItems());
		items.push(this._buildAddTagItem());

		return items;
	}

	_buildSearchItem() {
		const searchItem = new vscode.TreeItem(
			this._searchTerm ? `Search: "${this._searchTerm}"` : "Search Problems",
			vscode.TreeItemCollapsibleState.None
		);
		searchItem.command = { command: "vs-leet.search", title: "Search" };
		searchItem.iconPath = new vscode.ThemeIcon("search");
		if (this._searchTerm) {
			searchItem.contextValue = "activeSearch";
			searchItem.tooltip = "Click to change the search";
		}
		return searchItem;
	}

	_buildDifficultyItems() {
		const items = [];
		const levels = ["Easy", "Medium", "Hard"];
		for (const level of levels) {
			const active = this._filters.includes(level);
			const item = new vscode.TreeItem(level, vscode.TreeItemCollapsibleState.None);
			// Outline circle in the difficulty colour when off, filled with a tick when on.
			item.iconPath = new vscode.ThemeIcon(active ? "pass-filled" : "circle-large-outline", difficultyColor(level));
			if (active) {
				// Click the row or its ✕ to turn it off
				item.contextValue = "activeDifficulty";
				item.filterValue = level;
				item.command = { command: "vs-leet.clearDifficulty", title: `Remove ${level}`, arguments: [{ filterValue: level }] };
			} else {
				item.command = { command: "vs-leet.addDifficulty", title: `Show ${level}`, arguments: [level] };
			}
			items.push(item);
		}
		return items;
	}

	_buildTagFilterItems() {
		const items = [];
		for (const tag of this._tagFilters) {
			const tagItem = new vscode.TreeItem(`#${tag}`, vscode.TreeItemCollapsibleState.None);
			tagItem.iconPath = new vscode.ThemeIcon("tag", new vscode.ThemeColor("charts.blue"));
			tagItem.contextValue = "activeTag";
			tagItem.filterValue = tag;
			tagItem.command = { command: "vs-leet.clearTag", title: `Remove ${tag}`, arguments: [{ filterValue: tag }] };
			items.push(tagItem);
		}
		return items;
	}

	_buildAddTagItem() {
		// The picker adds and removes tags, so not "Add Tag Filter"
		const addTagItem = new vscode.TreeItem("Filter by Tags", vscode.TreeItemCollapsibleState.None);
		addTagItem.iconPath = new vscode.ThemeIcon("tag");
		addTagItem.command = { command: "vs-leet.addTag", title: "Filter by Tags" };
		return addTagItem;
	}

	// LeetCode returns at most 100 problems per request: read `total` from the first page,
	// then fetch the rest a few pages at a time, updating the loading row as pages arrive.
	// In the background (a saved list is shown), the saved list stays until the new one is complete.
	async _loadProblems(cookies, { background = false } = {}) {
		const run = ++this._loadRun;
		const stale = () => run !== this._loadRun;
		this._loading = !background;
		this._updating = background;
		this._loaded = 0;
		this._total = 0;
		this.update();

		const client = new ProblemListQuery({ cookies });
		const fetchPage = async (skip) => {
			const data = await client.run({ limit: PAGE_SIZE, skip });
			return data?.problemsetQuestionList;
		};

		const pages = [];
		try {
			const first = await fetchPage(0);
			if (stale()) return;
			pages.push(first?.questions || []);
			this._total = first?.total || 0;
			this._loaded = pages[0].length;
			this.update();

			const skips = [];
			for (let skip = PAGE_SIZE; skip < this._total; skip += PAGE_SIZE) skips.push(skip);
			for (let i = 0; i < skips.length; i += PARALLEL_PAGES) {
				const batch = await Promise.all(skips.slice(i, i + PARALLEL_PAGES).map(fetchPage));
				if (stale()) return;
				for (const page of batch) {
					pages.push(page?.questions || []);
					this._loaded += page?.questions?.length || 0;
				}
				this.update();
			}
		} catch (e) {
			// Stale: Refresh or sign-out started over (sign-out also aborts the requests).
			if (stale() || client.signal.aborted) return;
			if (background) {
				vscode.window.showErrorMessage(`Couldn't update the problem list, showing the saved one: ${e.message || e}`);
				this._updating = false;
				this.update();
				return;
			}
			const got = pages.flat().length;
			const part = got ? ` (loaded ${got} of ${this._total})` : "";
			vscode.window.showErrorMessage(`Failed to load problems${part}: ${e.message || e}`);
		}

		if (stale()) return;
		const problems = pages.flat();
		if (problems.length && problems.length >= this._total) writeProblemCache(this.context, getUsername(), problems);
		this._problems = problems;
		// Don't retry on every redraw after a failure; Refresh (cleanup) clears this.
		this._loadFailed = !this._problems.length;
		this._loading = false;
		this._updating = false;
		this.update();
	}

	async _getProblemItems(cookies) {
		if (!this._problems.length && !this._loading && !this._loadFailed) {
			// Show the list saved last time at once, and fetch the current one behind it.
			const saved = readProblemCache(this.context, getUsername());
			if (saved) {
				this._problems = saved;
				this._loadProblems(cookies, { background: true });
			} else {
				this._loadProblems(cookies);
			}
		}

		if (this._loading) {
			const progress = this._total ? ` ${this._loaded} / ${this._total}` : "";
			const loading = new vscode.TreeItem(`Loading problems...${progress}`, vscode.TreeItemCollapsibleState.None);
			loading.iconPath = new vscode.ThemeIcon("sync~spin");
			return [loading];
		}

		if (this._loadFailed) {
			const failed = new vscode.TreeItem("Couldn't load problems", vscode.TreeItemCollapsibleState.None);
			failed.iconPath = new vscode.ThemeIcon("warning");
			failed.description = "Click to retry";
			failed.command = { command: "vs-leet.refresh", title: "Retry" };
			return [failed];
		}

		if (!this._problems.length) {
			const empty = new vscode.TreeItem("No problems found.", vscode.TreeItemCollapsibleState.None);
			empty.iconPath = new vscode.ThemeIcon("warning");
			return [empty];
		}

		const filtered = this._applyFilters(this._problems);
		return filtered.map((q) => this._createProblemItem(q));
	}

	_createProblemItem(q) {
		const label = `${q.frontendId}. ${q.title}`;
		const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);

		const tags = q.topicTags
			?.slice(0, 3)
			.map((t) => t.name)
			.join(", ");
		const tagText = tags ? ` • ${tags}` : "";

		const premium = q.isPaidOnly ? " • Premium" : "";
		item.tooltip = `${q.difficulty}${premium} • ${Math.round(q.acRate)}%${tagText}`;

		item.iconPath = new vscode.ThemeIcon("circle-filled", difficultyColor(q.difficulty));

		// Only set when there is something to say: even blank text takes width and makes long titles end in "…".
		const status = q?.status === "ac" ? "✅ Solved" : q?.status === "notac" ? "⚠️ Attempted" : undefined;
		const description = [q.isPaidOnly && "Premium", status].filter(Boolean).join(" · ");
		if (description) item.description = description;
		item.command = { command: "vs-leet.openProblem", title: "Open Problem", arguments: [q.titleSlug] };
		return item;
	}

	_applyFilters(problems) {
		let result = [...problems];

		// Difficulty
		if (this._filters.length > 0) {
			result = result.filter((q) => this._filters.includes(q.difficulty));
		}

		// Search
		if (this._searchTerm) {
			const s = this._searchTerm.toLowerCase();
			result = result.filter((q) => {
				const id = q.frontendId?.toString() ?? "";
				const title = q.title?.toLowerCase() ?? "";
				const slug = q.titleSlug?.toLowerCase() ?? "";
				const concat = `${id} ${title} ${slug}`;
				// leetcodeOutputChannel.appendLine(`[LeetViewProvider] Searching for "${s}" in "${concat}"`);
				return concat.includes(s);
			});
		}

		// Tags (AND)
		if (this._tagFilters.length > 0) {
			result = result.filter((q) => {
				if (!q.topicTags) return false;
				const problemTags = q.topicTags.map((t) => t.name.toLowerCase());
				return this._tagFilters.every((tag) => problemTags.includes(tag.toLowerCase()));
			});
		}

		return result;
	}

	_buildProblemsLabel() {
		let problemsFiltered = false;
		if (this._filters.length > 0 || this._searchTerm || this._tagFilters.length > 0) {
			problemsFiltered = true;
		}
		
		return problemsFiltered ? `Problems (filtered)` : "Problems";
	}
}
