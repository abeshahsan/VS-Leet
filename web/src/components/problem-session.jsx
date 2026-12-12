import { useEffect, useMemo, useState } from "react";
import { getDifficultyStyles } from "../utils/ui.js";
import ProblemPane from "./problem-pane";
import Icon from "./parts/Icon";

export default function ProblemSession({ data, onBack }) {
	const problem = data?.question;
	const defaultLanguage = data?.defaultLanguage; // From VS Code settings
	const codeSnippets = useMemo(() => problem?.codeSnippets || [], [problem?.codeSnippets]);
	
	const defaultLang = useMemo(() => {
		// Use VS Code settings default language if available
		if (defaultLanguage) {
			const found = codeSnippets.find((c) => c.langSlug === defaultLanguage);
			if (found) {
				return defaultLanguage;
			}
		}
		// Fallback: just use first available
		return codeSnippets[0]?.langSlug;
	}, [codeSnippets, defaultLanguage]);
	
	const [langSlug, setLangSlug] = useState(defaultLang);
	
	// Update langSlug when defaultLang changes
	useEffect(() => {
		if (defaultLang) {
			setLangSlug(defaultLang);
		}
	}, [defaultLang]);

	// Open or create the solution file in VS Code (column two) for the current language
	function openSolutionFile(currentLang) {
		const slug = problem?.titleSlug;
		const snippet = codeSnippets.find((c) => c.langSlug === currentLang);
		if (!slug || !snippet) return;
		try {
			window.vscode?.postMessage({
				command: "open-solution-file",
				slug,
				langSlug: currentLang,
				code: snippet.code,
			});
		} catch (e) {
			// ignore
			// Failed to post message
		}
	}

	// Initialize selection and open the file when problem changes
	useEffect(() => {
		setLangSlug(defaultLang);
		if (defaultLang) openSolutionFile(defaultLang);
		// expose selected language to other components in the webview
		try {
			window.__SELECTED_LANG__ = defaultLang;
		} catch (e) {
			console.warn("Could not set __SELECTED_LANG__", e);
		}
		// Only when the problem or default language changes; openSolutionFile is left out on purpose.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [problem?.titleSlug, defaultLang]);

	// A Premium problem without access (not subscribed, or signed out): LeetCode sends only
	// its title and difficulty; no description, test cases or starter code.
	const locked = !!problem?.isPaidOnly && !problem?.content;

	return (
		<div className='h-full flex flex-col bg-vs-bg text-vs-fg'>
			{/* Header. When the column is too narrow for the title and the language controls side
			    by side, the controls move to a second row and the title wraps; it is never cut. */}
			<div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 bg-vs-header border-b border-vs-border'>
				<div className='flex items-center gap-3 min-w-0 flex-1 basis-64'>
					{onBack && (
						<button
							onClick={onBack}
							className='btn-secondary text-sm px-2 py-1 rounded flex items-center gap-1'
						>
							<Icon name='chevron-left' size={14} />
							Back
						</button>
					)}
					<div className='flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0'>
						<h2 className='text-lg font-semibold text-vs-fg break-words min-w-0'>
							{problem?.questionFrontendId ? `${problem.questionFrontendId}. ` : ""}
							{problem?.title || "Problem"}
						</h2>
						{problem?.difficulty && (
							<span className={`text-sm ${getDifficultyStyles(problem.difficulty)}`}>
								{problem.difficulty}
							</span>
						)}
						{problem?.isPaidOnly && <span className='text-sm text-vs-muted'>Premium</span>}
					</div>
				</div>

				{/* Language selector */}
				<div className='flex items-center gap-2 shrink-0'>
					{codeSnippets.length > 0 && (
						<>
							<label htmlFor='vsleet-language' className='text-sm text-vs-muted'>Language</label>
							<select
								id='vsleet-language'
								className='select text-sm rounded px-2 py-1 min-w-[120px] cursor-pointer'
								value={langSlug || ""}
								onChange={(e) => {
									const val = e.target.value;
									setLangSlug(val);
									openSolutionFile(val);
									window.__SELECTED_LANG__ = val;
									// For this problem only (kept if the page reloads); the next problem
									// opens in the language set in VS-Leet's settings.
									window.vscode?.postMessage({ command: "language-changed", langSlug: val });
								}}
							>
								{codeSnippets.map((c) => (
									<option key={c.langSlug} value={c.langSlug}>
										{c.lang}
									</option>
								))}
							</select>
							{/* Brings the solution editor back after it was closed; an existing file is opened, not overwritten */}
							<button
								type='button'
								onClick={() => openSolutionFile(langSlug)}
								className='btn-secondary text-sm px-2 py-1 rounded'
								title='Open the solution file for this language in the editor'
							>
								Open Solution
							</button>
						</>
					)}
				</div>
			</div>

			{locked ? (
				<div className='px-4 py-6 max-w-xl'>
					<h3 className='font-semibold text-vs-fg'>This is a Premium problem</h3>
					<p className='mt-2 text-sm text-vs-muted'>
						LeetCode shares it only with Premium subscribers, so its description, test cases and
						starter code can't be shown here. If you have Premium, sign in to VS-Leet with that
						account.
					</p>
					{problem?.titleSlug && (
						// Opened by the extension (as Open Profile on LeetCode is), in your browser.
						<button
							type='button'
							onClick={() => window.vscode?.postMessage({ command: "open-on-leetcode", slug: problem.titleSlug })}
							className='btn-secondary mt-4 text-sm px-3 py-1 rounded'
						>
							Open on LeetCode
						</button>
					)}
				</div>
			) : (
				/* Problem pane with integrated tabs */
				<div className='flex-1 overflow-hidden'>
					<ProblemPane problem={problem} />
				</div>
			)}
		</div>
	);
}
