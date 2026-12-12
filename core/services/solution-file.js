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
