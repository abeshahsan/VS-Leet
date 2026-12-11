// Run / Submit results in the solution file, in a fixed place: an inline panel under line 1
// (VS Code's comment panel, read-only). It shows what the problem page shows, in Markdown.
// A success is two short lines; a failure adds the failed case or the error.
import * as vscode from "vscode";

let controller;
let thread;

export function registerResultPanel(context) {
	controller = vscode.comments.createCommentController("vs-leet.results", "VS-Leet");
	context.subscriptions.push(controller);
}

// --- Markdown pieces (theme colours through --vscode-* variables; VS Code allows these in spans)
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const tint = (cssVar, text, strong = false) =>
	`<span style="color:var(--vscode-${cssVar});">${strong ? `<strong>${esc(text)}</strong>` : esc(text)}</span>`;
const passed = (text) => tint("charts-green", `✓ ${text}`, true);
const failed = (text) => tint("errorForeground", `× ${text}`, true);
const muted = (text) => tint("descriptionForeground", text);
const code = (text) => {
	const s = String(text ?? "").replace(/\n+$/, "");
	const fence = s.includes("```") ? "~~~~" : "```";
	return `${fence}text\n${s}\n${fence}`;
};
const join = (...parts) => parts.filter(Boolean).join("\n\n");
// One labelled value per row: a small label over its code box. failedLabel colours the label red.
// A short one-line value sits on the label's row; longer ones get their own box under it.
const field = (label, value, failedLabel = false) => {
	const lab = failedLabel ? tint("errorForeground", label) : muted(label);
	const v = String(value ?? "").replace(/\n+$/, "");
	if (v.includes("\n") || v.length > 80) return join(lab, code(v));
	const tick = v.includes("`") ? "``" : "`";
	return `${lab}&nbsp;&nbsp;&nbsp;${v ? `${tick} ${v} ${tick}` : muted("(empty)")}`;
};
// A faded line between sections. Markdown's own rule (---) is drawn bright and can't be styled,
// so this is a row of thin line characters in the theme's border colour.
const divider = `<span style="color:var(--vscode-widget-border);">${"─".repeat(64)}</span>`;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function namedLines(values, params) {
	return values.map((v, i) => `${params?.[i] || `param${i + 1}`} = ${v}`).join("\n");
}

function errorBody(title, details) {
	return join(failed(title), code(details || "No details given."));
}

// --- Run (the test cases from the page)
export function runBody(data, input, params) {
	if (!data || data.error) return errorBody("Could not run the code", data?.error);
	if (data.compile_error || data.full_compile_error || data.status_msg === "Compile Error")
		return errorBody("Compile Error", data.full_compile_error || data.compile_error);
	if (data.runtime_error || data.full_runtime_error || data.status_msg === "Runtime Error")
		return errorBody("Runtime Error", data.full_runtime_error || data.runtime_error);
	if (data.run_success === false) return errorBody(data.status_msg || "The run failed", data.error_message);
	if (!data.code_answer || !data.expected_code_answer || !data.compare_result)
		return join(tint("editorWarning-foreground", "Unexpected response", true), code(JSON.stringify(data, null, 2)));

	const outputs = data.code_answer.slice(0, -1);
	const expected = data.expected_code_answer;
	const total = data.total_testcases || outputs.length;
	const correct = data.total_correct || 0;
	const stats = muted(
		[data.status_runtime && `Runtime ${data.status_runtime}`, data.status_memory && `Memory ${data.status_memory}`, data.pretty_lang]
			.filter(Boolean)
			.join(" · ")
	);
	if (correct === total) return join(passed(`All ${plural(total, "test")} passed`), stats);

	const lines = String(input ?? "").split("\n");
	const n = Math.max(1, params?.length || 1);
	const cases = outputs.map((out, i) => ({ i, out, ok: data.compare_result[i] === "1" }));
	const failedCases = cases.filter((c) => !c.ok).map((c) =>
		join(
			divider,
			`**Case ${c.i + 1}** ${tint("errorForeground", "× failed")}`,
			field("Input", namedLines(lines.slice(c.i * n, c.i * n + n), params)),
			field("Expected", expected[c.i]),
			field("Output", c.out, true),
			data.std_output_list?.[c.i] && field("Standard output", data.std_output_list[c.i])
		)
	);
	const okCases = cases.filter((c) => c.ok).map((c) => `Case ${c.i + 1}`);
	const okLine = okCases.length
		? muted(`${okCases.length === 1 ? okCases[0] : `${okCases.slice(0, -1).join(", ")} and ${okCases.at(-1)}`} passed.`)
		: null;
	// The passed cases go up top: the panel has a height limit, so anything after the failed cases can end up hidden.
	return join(failed(`${total - correct} of ${total} tests failed`), stats, okLine, ...failedCases);
}

// --- Submit (all of LeetCode's test cases)
// display_runtime is a bare number ("1"); status_runtime carries the unit ("1 ms").
const runtime = (d) => d.status_runtime || (d.display_runtime != null ? `${d.display_runtime} ms` : "");

export function submitBody(data, params) {
	if (!data || data.error) return errorBody("Submission failed", data?.error);
	const status = data.status_msg || "Submission failed";
	if (status === "Accepted") {
		const beats = (v) => (v != null ? `, beats ${Math.round(v * 100) / 100}%` : "");
		const stats = [
			runtime(data) && `Runtime ${runtime(data)}${beats(data.runtime_percentile)}`,
			data.status_memory && `Memory ${data.status_memory}${beats(data.memory_percentile)}`,
			data.pretty_lang,
		].filter(Boolean);
		return join(
			`${passed("Accepted")}&nbsp;&nbsp;${data.total_testcases != null ? muted(`All ${data.total_testcases} test cases passed`) : ""}`,
			stats.length && muted(stats.join(" · "))
		);
	}
	if (data.compile_error || data.full_compile_error || status === "Compile Error")
		return errorBody("Compile Error", data.full_compile_error || data.compile_error);
	if (data.runtime_error || data.full_runtime_error || status === "Runtime Error")
		return join(
			errorBody("Runtime Error", data.full_runtime_error || data.runtime_error),
			data.last_testcase && divider,
			data.last_testcase && field("Last test case", namedLines(String(data.last_testcase).split("\n"), params))
		);

	const counts = data.total_testcases != null ? muted(`${data.total_correct || 0} of ${data.total_testcases} test cases passed`) : null;
	const stdout = data.std_output || (Array.isArray(data.std_output_list) ? data.std_output_list.join("") : "");
	return join(
		failed(status),
		counts,
		data.last_testcase && divider,
		data.last_testcase && "**Failed test case**",
		data.last_testcase && field("Input", namedLines(String(data.last_testcase).split("\n"), params)),
		data.last_testcase && field("Expected", data.expected_output),
		data.last_testcase && field("Your output", data.code_output, true),
		stdout && field("Standard output", stdout)
	);
}

// --- The panel
// kind: "Run" or "Submit". body: Markdown, or null for the "Running…" state.
export function showResult(filePath, kind, body) {
	if (!controller || !filePath) return;
	const uri = vscode.Uri.file(filePath);
	const md = new vscode.MarkdownString(
		body ?? `$(loading~spin) ${kind === "Submit" ? "Submitting…" : "Running…"}`,
		true
	);
	md.supportHtml = true;

	thread?.dispose();
	thread = controller.createCommentThread(uri, new vscode.Range(0, 0, 0, 0), [
		{ body: md, mode: vscode.CommentMode.Preview, author: { name: kind === "Submit" ? "Submit" : "Run" } },
	]);
	thread.label = "VS-Leet";
	thread.canReply = false;
	thread.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;

	// The panel sits under line 1; bring it into view if the editor is scrolled away from it.
	if (body) {
		const editor = vscode.window.visibleTextEditors.find((e) => e.document.uri.fsPath === uri.fsPath);
		if (editor && !editor.visibleRanges.some((r) => r.start.line === 0)) {
			editor.revealRange(new vscode.Range(0, 0, 0, 0), vscode.TextEditorRevealType.AtTop);
		}
	}
}
