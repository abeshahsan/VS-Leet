import path from "path";
import * as vscode from "vscode";
import * as fs from "fs";
import { langToExtentionMap } from "./leetcode-queries.js";
import { injectEditorSupport } from "../utils/editor-support.js";
import { getActiveSolutionDirectory } from "../utils/directory-manager.js";

export async function openOrCreateSolutionFile(context, { slug, langSlug, code }) {
	if (!slug || !langSlug) {
		throw new Error("Invalid parameters: slug and langSlug are required");
	}
	
	const ext = langToExtentionMap[langSlug] || "txt";
	
	// The picked folder, or the default until one is picked
	const solutionsDir = getActiveSolutionDirectory(context);

	try {
		fs.mkdirSync(solutionsDir, { recursive: true });
	} catch (err) {
		throw new Error(`Failed to create Solutions directory: ${err.message}`);
	}
	
	const filePath = path.join(solutionsDir, `${slug}.${ext}`);

	if (!fs.existsSync(filePath)) {
		const header = `// ${slug} (${langSlug})\n`;
		const base = code ? `${code}\n` : header;
		const withSupport = injectEditorSupport(base, langSlug);
		fs.writeFileSync(filePath, withSupport, "utf8");
	}

	const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
	// As a preview tab (italic title, like a single click in the Explorer): the next solution
	// opened replaces it, unless you have typed in it or double-clicked its tab, which keeps it.
	// So browsing problems doesn't pile up tabs, and no other editor is ever closed.
	// (With VS Code's workbench.editor.enablePreview off, it opens as a normal tab.)
	await vscode.window.showTextDocument(doc, {
		viewColumn: vscode.ViewColumn.Two,
		preview: true,
	});
}

// Before Run / Submit: makes sure the solution file is on disk. Returns its path, or null if it
// is gone. A file deleted on disk but still open in the editor is written back from the editor,
// without asking, so no work is lost.
export function ensureSolutionFile(context, slug, langSlug) {
	const ext = langToExtentionMap[langSlug] || "txt";
	const filePath = path.join(getActiveSolutionDirectory(context), `${slug}.${ext}`);
	if (fs.existsSync(filePath)) return filePath;

	const same = (a, b) => (process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);
	// Only a file open in a tab counts: VS Code keeps closed files in memory for a while too.
	const inTab = vscode.window.tabGroups.all.some((g) =>
		g.tabs.some((t) => t.input instanceof vscode.TabInputText && same(t.input.uri.fsPath, filePath))
	);
	const open = inTab && vscode.workspace.textDocuments.find((d) => d.uri.scheme === "file" && same(d.uri.fsPath, filePath));
	if (!open) return null;
	try {
		fs.mkdirSync(path.dirname(filePath), { recursive: true });
		fs.writeFileSync(filePath, open.getText(), "utf8");
		return filePath;
	} catch {
		return null; // can't write there: the caller offers another folder
	}
}

