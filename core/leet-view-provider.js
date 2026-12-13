import * as vscode from "vscode";
import { ProblemListQuery } from "./services/leetcode-queries.js";
import logger from "./logger.js";
import { getCookies } from "./utils/storage-manager.js";
import { readProblemCache, writeProblemCache, slimProblem } from "./utils/problem-cache.js";
import { getUsername } from "./auth-context.js";
import { sessionSignal } from "./utils/session.js";
import { getSolutionDirectory, getDefaultDirectory } from "./utils/directory-manager.js";

export const VIEW_ID = "vs-leet.problemsView";
const PAGE_SIZE = 100; // LeetCode's cap per request
// List pages on their way at once: the setting, 24 if unset. LeetCode answers 429 more often the higher it is.
const parallelPages = () => {
	const n = Math.floor(vscode.workspace.getConfiguration("vs-leet").get("listParallelRequests", 24));
	return n >= 1 ? Math.min(n, 50) : 24;
};
// The offline row: its text colour comes from a file decoration on this made-up address.
const OFFLINE_URI = vscode.Uri.parse("vs-leet-status:/offline");
const WARNING_COLOR = new vscode.ThemeColor("list.warningForeground");
const RETRIES_429 = 3; // a page LeetCode refuses with 429 (too many requests) is tried again after a pause
const STATUS_EVERY_MS = 250; // "Loading 41%" on the Problems row changes at most this often

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The list as text, without the rates: to tell whether a reload changed any row.
const rowsText = (problems) => JSON.stringify(problems, (key, value) => (key === "acRate" ? undefined : value));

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
		this._listUser = null; // who the list shown belongs to (null: not known, e.g. loaded before the sign-in check)
		this._loading = false; // nothing to show yet: the "Loading problems…" row
		this._loadFailed = false;
		this._updating = false; // showing a list while the full, current one loads
		this._loadRun = 0;
		this._loaded = 0;
		this._total = 0;
		this._filters = [];
		this._searchTerm = null;
		this._tagFilters = [];
		this._treeView = null;
		this._rows = new Map(); // slug → the row last built for it, to update one row alone
		this._abortLoad = null; // cancels the list load running now
		this._status = undefined; // on the Problems row while you watch a load: "Loading 41%", "Updating…"
		this._partial = false; // the rows shown are only the first page of a first load
		this._updateTimer = null; // the next background update while VS Code stays open
		this._updateDue = false; // its time came while the sidebar was hidden
		this._lastLoadAt = 0; // when the last load ended (complete, or a failed update)
	}

	// The view: to know whether the sidebar is visible for the background update.
	// Also listens for the update interval setting.
	setTreeView(treeView) {
		this._treeView = treeView;
		this.context.subscriptions.push(
			vscode.window.registerFileDecorationProvider({
				provideFileDecoration: (uri) => (uri.toString() === OFFLINE_URI.toString() ? { color: WARNING_COLOR } : undefined),
			}),
			treeView.onDidChangeVisibility((e) => {
				if (e.visible && this._updateDue) this._updateInBackground();
			}),
			vscode.workspace.onDidChangeConfiguration((e) => {
				if (e.affectsConfiguration("vs-leet.listUpdateHours")) this._scheduleUpdate();
			}),
			{ dispose: () => clearTimeout(this._updateTimer) }
		);
	}

	update() {
		this._onDidChangeTreeData.fire();
	}

	refresh() {
		this.update();
	}

	cleanup() {
		this._problems = [];
		this._listUser = null;
		this._loading = false;
		this._updating = false;
		this._loadFailed = false;
		this._partial = false;
		this._status = undefined;
		this._loadRun++; // drop any load still running
		this._abortLoad?.abort(); // and cancel its requests
		clearTimeout(this._updateTimer);
		this._updateTimer = null;
		this._updateDue = false;
		this.update();
		logger.debug("Forcing problem list refresh...");
	}

	// The Refresh button. With a whole list shown, it stays while the current one loads, with
	// "Updating…" on the Problems row; any load still running is cancelled. Otherwise start over.
	refreshList() {
		const cookies = getCookies(this.context);
		if (!cookies || !this._problems.length || this._partial || this._loadFailed) return this.cleanup();
		this._status = "Updating…";
		this._loadProblems(cookies, { shown: true });
		this.update();
	}

	// The next background update, `vs-leet.listUpdateHours` after the last complete load.
	_scheduleUpdate() {
		clearTimeout(this._updateTimer);
		this._updateTimer = null;
		const hours = vscode.workspace.getConfiguration("vs-leet").get("listUpdateHours", 1);
		if (!(hours > 0) || !this._lastLoadAt) return;
		const wait = Math.max(0, this._lastLoadAt + hours * 3600000 - Date.now());
		this._updateTimer = setTimeout(() => this._updateInBackground(), wait);
	}

	// Unseen, like the update at start-up. Waits for the sidebar if it is hidden.
	_updateInBackground() {
		this._updateDue = false;
		const cookies = getCookies(this.context);
		if (!cookies || !this._problems.length || this._partial || this._loading || this._updating) return;
		if (this._treeView && !this._treeView.visible) {
			this._updateDue = true;
			return;
		}
		this._loadProblems(cookies);
	}

	// LeetCode can't be reached (no network, or LeetCode down): a yellow "You are offline" row at the top.
	// Back online: the line goes and the list is updated (it couldn't be while offline); a list cut
	// short or failed is loaded again with "Updating…".
	setOffline(offline) {
		if (!this._treeView || !!this._offline === offline) return;
		this._offline = offline;
		this._onDidChangeTreeData.fire(); // adds or removes the offline row
		if (offline || !this._problems.length) return; // no list: the sign-in check reloads it
		if (this._partial || this._loadFailed) this.refreshList();
		else this._updateInBackground();
	}

	// After the sign-in check: true when the list shown (or loading) can stay, i.e. it is
	// this user's. Then nothing is reloaded or redrawn.
	keepsListFor(user) {
		if (!this._problems.length && !this._loading) return false;
		return !this._listUser || !user || this._listUser === user;
	}

	// A Submit's verdict, shown on the problem's row at once ("ac" or "notac"); an earlier
	// Solved stays. Only that row is redrawn, and the saved list keeps the mark.
	markStatus(slug, status) {
		const q = this._problems.find((p) => p.titleSlug === slug);
		if (!q || q.status === status || q.status === "ac") return;
		q.status = status;
		if (!this._updating) writeProblemCache(this.context, this._listUser || getUsername(), this._problems);
		const row = this._rows.get(slug);
		if (row) {
			Object.assign(row, this._createProblemItem(q));
			this._onDidChangeTreeData.fire(row);
		}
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

		if (!element) return this._getRootItems(loggedIn);
		if (element.label === "Filters") return this._getFilterItems();
		if (element.label && element.label.startsWith("Problems")) return this._getProblemItems(cookies);

		return [];
	}

	_getRootItems(loggedIn) {
		const folder = getSolutionDirectory(this.context);
		const offline = this._offline ? this._createOfflineRows() : [];
		if (loggedIn && folder) return [...offline, this._createFiltersRoot(), this._createProblemsRoot()];
		return [...offline, ...this._createSetupItems(loggedIn, folder)];
	}

	// "You are offline" in the theme's warning colour (the colour comes from a file decoration,
	// the way Git colours changed files), then an empty row as a gap. Click: check again now.
	_createOfflineRows() {
		const row = new vscode.TreeItem("You are offline", vscode.TreeItemCollapsibleState.None);
		row.id = "vs-leet-offline";
		row.resourceUri = OFFLINE_URI;
		row.iconPath = new vscode.ThemeIcon("warning", WARNING_COLOR);
		row.tooltip = "LeetCode can't be reached. Your sign-in is kept and the saved list stays; VS-Leet checks again every minute. Click to check now.";
		row.command = { command: "vs-leet.checkConnection", title: "Check Again" };
		const gap = new vscode.TreeItem("", vscode.TreeItemCollapsibleState.None);
		gap.id = "vs-leet-offline-gap";
		return [row, gap];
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
		// Changing this row's text rebuilds all its rows, so it changes only when that is cheap
		// (100 rows on a first load) or once you asked for it (Refresh); see _loadProblems.
		if (this._status) problemsRoot.description = this._status;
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
	// then fetch the rest, several at once (setting `vs-leet.listParallelRequests`). When a list is shown
	// already, its count is known, so all pages are asked for at once. The rows are rebuilt only when what you see changes:
	// - nothing shown yet (first start, after a sign-in): "Loading problems…", then the first 100
	//   rows with "Loading 41%" on the Problems row (rebuilding 100 rows is cheap), then the whole list;
	// - a list shown (the saved one at start, or the hourly update): unseen; at the end the rows are
	//   rebuilt once, and only if the list changed;
	// - Refresh (`shown`): the list stays, "Updating…" on the Problems row, one rebuild at the end.
	// A progress bar runs on the view only while you watch a load (the first two cases).
	async _loadProblems(cookies, { shown = false } = {}) {
		const run = ++this._loadRun;
		const stale = () => run !== this._loadRun;
		const hadList = this._problems.length > 0;
		shown = shown || !hadList;
		this._loading = !hadList;
		this._updating = hadList;
		this._loaded = 0;
		this._total = 0;

		let endProgress = () => {};
		if (shown) {
			const progressDone = new Promise((resolve) => (endProgress = resolve));
			vscode.window.withProgress({ location: { viewId: VIEW_ID } }, () => progressDone);
		}

		// Its own abort, so a Refresh cancels this load's requests; sign-out cancels them too.
		this._abortLoad?.abort();
		const abort = (this._abortLoad = new AbortController());
		const client = new ProblemListQuery({ cookies, signal: AbortSignal.any([sessionSignal(), abort.signal]) });
		const fetchPage = async (skip) => {
			for (let attempt = 0; ; attempt++) {
				try {
					const data = await client.run({ limit: PAGE_SIZE, skip });
					return data?.problemsetQuestionList;
				} catch (e) {
					if (e.status !== 429 || attempt >= RETRIES_429 || stale() || client.signal.aborted) throw e;
					logger.warn(`LeetCode refused list page ${skip / PAGE_SIZE + 1} (429); trying again`);
					await sleep(1000 * 2 ** attempt);
				}
			}
		};
		const percent = () => `Loading ${Math.floor((100 * this._loaded) / this._total)}%`;

		try {
			const got = new Map(); // skip → that page's problems
			try {
				// On a first load the percentage on the Problems row follows each page that comes in,
				// at most every 250 ms (each change rebuilds the 100 rows shown); the whole list replaces it.
				let shownAt = Date.now();
				const pageIn = (skip, page) => {
					if (skip === 0) this._total = page?.total || 0;
					got.set(skip, page?.questions || []);
					this._loaded += page?.questions?.length || 0;
					if (this._partial && this._loaded < this._total && Date.now() - shownAt >= STATUS_EVERY_MS) {
						shownAt = Date.now();
						this._status = percent();
						this.update();
					}
				};
				// `limit` pages on their way at a time (the setting); each next one starts as soon as one
				// comes back. After a failed page no new one starts; the ones on their way are let finish.
				const limit = parallelPages();
				let failed = false;
				const fetchAll = async (skips) => {
					let next = 0;
					const worker = async () => {
						while (next < skips.length && !failed && !stale()) {
							const skip = skips[next++];
							try {
								const page = await fetchPage(skip);
								if (!stale()) pageIn(skip, page);
							} catch (e) {
								failed = true;
								throw e;
							}
						}
					};
					await Promise.all(Array.from({ length: Math.min(limit, skips.length) }, worker));
				};
				const skipsFrom = (from, to) => {
					const skips = [];
					for (let skip = from; skip < to; skip += PAGE_SIZE) skips.push(skip);
					return skips;
				};

				if (hadList) {
					// The count is known from the list shown (every start, Refresh, the hourly update): ask
					// for all its pages at once, then for any page more if LeetCode has more problems now.
					const known = this._problems.length;
					this._total = known;
					await fetchAll(skipsFrom(0, known));
					if (stale()) return;
					await fetchAll(skipsFrom(Math.ceil(known / PAGE_SIZE) * PAGE_SIZE, this._total));
				} else {
					// Nothing shown yet: the first page alone (it tells the count), shown at once, then the rest.
					const first = await fetchPage(0);
					if (stale()) return;
					pageIn(0, first);
					if (this._loaded && this._loaded < this._total) {
						this._problems = got.get(0).map(slimProblem);
						this._listUser = getUsername() || null;
						this._loading = false;
						this._updating = true;
						this._partial = true;
						this._status = percent();
						this.update();
					}
					await fetchAll(skipsFrom(PAGE_SIZE, this._total));
				}
				if (stale()) return;
			} catch (e) {
				// Stale: Refresh or sign-out started over (sign-out also aborts the requests).
				if (stale() || client.signal.aborted) return;
				if (hadList) {
					this._updating = false;
					this._lastLoadAt = Date.now(); // try again at the next interval
					this._scheduleUpdate();
					if (!shown) {
						// Unseen update: the list shown stays; nothing to tell.
						logger.warn(`Couldn't update the problem list: ${e.message || e}`);
						return;
					}
					vscode.window.showErrorMessage(`Couldn't update the problem list, showing the one you had: ${e.message || e}`);
					this._status = undefined;
					this.update();
					return;
				}
				const part = this._loaded ? ` (loaded ${this._loaded} of ${this._total})` : "";
				vscode.window.showErrorMessage(`Failed to load problems${part}: ${e.message || e}`);
			}

			if (stale()) return;
			const problems = [...got.keys()].sort((a, b) => a - b).flatMap((skip) => got.get(skip)).map(slimProblem);
			const complete = problems.length > 0 && problems.length >= this._total;
			if (complete) writeProblemCache(this.context, getUsername(), problems);
			// Rebuild the rows only if something on them changed. A rate (shown only in the tooltip)
			// changes on almost every load; the new rates are kept and show with the next rebuild.
			const changed = !hadList || this._partial || !!this._status || rowsText(problems) !== rowsText(this._problems);
			this._problems = problems;
			this._listUser = getUsername() || null;
			// Don't retry on every redraw after a failure; Refresh (cleanup) clears this.
			this._loadFailed = !problems.length;
			this._loading = false;
			this._updating = false;
			this._partial = false;
			this._status = undefined;
			if (complete) {
				this._lastLoadAt = Date.now();
				this._scheduleUpdate();
			}
			if (changed) this.update();
		} finally {
			endProgress();
		}
	}

	async _getProblemItems(cookies) {
		if (!this._problems.length && !this._loading && !this._loadFailed) {
			// Show the list saved last time at once (if it is this user's), and fetch the current one behind it.
			const saved = readProblemCache(this.context);
			const user = getUsername();
			if (saved && !(user && saved.user && saved.user !== user)) {
				this._problems = saved.problems;
				this._listUser = saved.user;
			}
			this._loadProblems(cookies);
		}

		if (this._loading) {
			const loading = new vscode.TreeItem("Loading problems…", vscode.TreeItemCollapsibleState.None);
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
		this._rows = new Map();
		return filtered.map((q) => {
			const item = this._createProblemItem(q);
			this._rows.set(q.titleSlug, item);
			return item;
		});
	}

	_createProblemItem(q) {
		const label = `${q.frontendId}. ${q.title}`;
		const item = new vscode.TreeItem(label, vscode.TreeItemCollapsibleState.None);

		const tags = q.tags?.slice(0, 3).join(", ");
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
				if (!q.tags) return false;
				const problemTags = q.tags.map((t) => t.toLowerCase());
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
