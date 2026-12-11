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

	return (
		<div className='h-full flex flex-col bg-vs-bg text-vs-fg'>
			{/* Header */}
			<div className='flex items-center justify-between gap-4 px-4 py-3 bg-vs-header border-b border-vs-border'>
				<div className='flex items-center gap-3 min-w-0'>
					{onBack && (
						<button
							onClick={onBack}
							className='btn-secondary text-sm px-2 py-1 rounded flex items-center gap-1'
						>
							<Icon name='chevron-left' size={14} />
							Back
						</button>
					)}
					<div className='flex items-baseline gap-3 min-w-0'>
						<h2 className='text-lg font-semibold text-vs-fg truncate'>
							{problem?.questionFrontendId ? `${problem.questionFrontendId}. ` : ""}
							{problem?.title || "Problem"}
						</h2>
						{problem?.difficulty && (
							<span className={`text-sm ${getDifficultyStyles(problem.difficulty)}`}>
								{problem.difficulty}
							</span>
						)}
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
									try {
										window.__SELECTED_LANG__ = val;									// Save to VS Code global storage
									window.vscode?.postMessage({
										command: "language-changed",
										langSlug: val,
									});									} catch (e) {
										// Failed to set language preference
									}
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

			{/* Problem pane with integrated tabs */}
			<div className='flex-1 overflow-hidden'>
				<ProblemPane problem={problem} />
			</div>
		</div>
	);
}
