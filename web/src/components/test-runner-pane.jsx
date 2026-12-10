import { useEffect, useMemo, useRef, useState } from "react";
import { parseMetaData, parseExampleTestcases } from "../utils/ui.js";
import FunctionSignature from "./parts/FunctionSignature.jsx";
import TestCaseEditor from "./parts/TestCaseEditor.jsx";
import RemoteResults from "./parts/RemoteResults.jsx";
import Icon from "./parts/Icon.jsx";

export default function TestRunnerPane({ problem, onSubmit, isSubmitting = false }) {
	const metaData = useMemo(() => parseMetaData(problem), [problem]);
	const paramCount = metaData.params.length;

	const examples = useMemo(
		() => parseExampleTestcases(problem?.exampleTestcases, paramCount),
		[problem?.exampleTestcases, paramCount]
	);

	const [testcases, setTestcases] = useState([]);
	const [remoteRunning, setRemoteRunning] = useState(false);
	const [remoteResults, setRemoteResults] = useState(null);

	useEffect(() => {
		setTestcases(examples.length > 0 ? examples : [new Array(Math.max(1, paramCount)).fill("")]);
		setRemoteResults(null);
	}, [examples, paramCount, problem?.questionId]);

	function addTestcase() {
		setTestcases((prev) => [...prev, new Array(Math.max(1, paramCount)).fill("")]);
	}

	function removeTestcase(idx) {
		setTestcases((prev) => prev.filter((_, i) => i !== idx));
	}

	function updateTestcaseParam(caseIdx, paramIdx, value) {
		setTestcases((prev) =>
			prev.map((testCase, i) =>
				i === caseIdx ? testCase.map((param, j) => (j === paramIdx ? value : param)) : testCase
			)
		);
	}

	async function runRemote() {
		if (testcases.length === 0) return;
		const formattedInput = testcases.map((testCase) => testCase.join("\n")).join("\n");
		const selected = window.__SELECTED_LANG__ || problem?.defaultLanguage || "cpp";
		setRemoteRunning(true);
		setRemoteResults(null);
		window.vscode.postMessage({
			command: "run-remote",
			id: problem?.questionId,
			slug: problem?.titleSlug,
			langSlug: selected,
			input: formattedInput,
			params: metaData.params.map((p) => p.name),
		});
	}

	// Run from the editor's title bar (see problem-pane); the ref keeps the latest test cases.
	const runRef = useRef(null);
	runRef.current = () => {
		if (!remoteRunning) runRemote();
	};

	useEffect(() => {
		function handler(e) {
			const msg = e.detail || e.data;
			if (!msg || !msg.command) return;
			switch (msg.command) {
				case "runResponse":
					setRemoteResults({ type: "response", data: msg.data });
					setRemoteRunning(false);
					break;
				case "trigger-run":
					runRef.current();
					break;
				case "runError":
					setRemoteResults({ type: "error", error: msg.error });
					setRemoteRunning(false);
					break;
				default:
					break;
			}
		}
		window.addEventListener("vscode-message", handler);
		return () => window.removeEventListener("vscode-message", handler);
	}, []);

	return (
		<>
			<div className='h-full flex flex-col'>
				<div className='px-4 pt-4 pb-3'>
					<div className='flex items-center justify-between gap-3 mb-3'>
						<h3 className='text-base font-semibold'>Test Cases</h3>
						<div className='flex gap-2'>
							<button
								onClick={runRemote}
								disabled={!problem || testcases.length === 0 || remoteRunning}
								className='btn-secondary px-3 py-1 text-sm rounded flex items-center gap-1.5'
							>
								{remoteRunning ? (
									<>
										<span className='animate-spin h-3 w-3 border-2 border-current border-t-transparent rounded-full' aria-hidden='true'></span>
										Running…
									</>
								) : (
									<>
										<Icon name='play' size={12} />
										Run Code
									</>
								)}
							</button>
							<button
								onClick={onSubmit}
								disabled={!problem || isSubmitting}
								className='btn px-3 py-1 text-sm rounded flex items-center gap-1.5'
							>
								{isSubmitting ? (
									<>
										<span className='animate-spin h-3 w-3 border-2 border-current border-t-transparent rounded-full' aria-hidden='true'></span>
										Submitting…
									</>
								) : (
									<>
										<Icon name='upload' size={14} />
										Submit
									</>
								)}
							</button>
						</div>
					</div>
					<FunctionSignature metaData={metaData} />
				</div>

				<div className='flex-1 overflow-auto px-4 pb-4'>
					<TestCaseEditor
						testcases={testcases}
						examples={examples}
						metaData={metaData}
						onAdd={addTestcase}
						onRemove={removeTestcase}
						onUpdate={updateTestcaseParam}
					/>
				</div>

				{remoteResults && (
					<div className='border-t border-vs-border'>
						<div className='p-4'>
							<h3 className='text-base font-semibold mb-3'>Results</h3>
							<RemoteResults
								remoteResults={remoteResults}
								testcases={testcases}
								metaData={metaData}
							/>
						</div>
					</div>
				)}
			</div>
		</>
	);
}
