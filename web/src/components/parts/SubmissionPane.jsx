import Icon from "./Icon";
import { CodeBox, Label, RawResponse } from "./result-parts";

function parseFailedTestInput(input, expectedCount) {
	if (input == null) return [];

	try {
		const parsed = JSON.parse(input);
		if (Array.isArray(parsed)) {
			return parsed.map((p) => {
				if (p === null || p === undefined) return String(p);
				if (typeof p === "object") return JSON.stringify(p);
				return String(p);
			});
		}
		if (typeof parsed === "string" || typeof parsed === "number" || typeof parsed === "boolean") {
			return [String(parsed)];
		}
	} catch (e) {
		// ignore
	}

	const byNewline = String(input)
		.split(/\r?\n/)
		.map((s) => s.trim())
		.filter((s) => s.length > 0);
	if (byNewline.length >= Math.max(1, expectedCount)) {
		return byNewline;
	}

	const byComma = String(input)
		.split(",")
		.map((s) => s.trim())
		.filter((s) => s.length > 0);
	if (byComma.length >= Math.max(1, expectedCount)) {
		return byComma;
	}

	return [String(input)];
}

// One number with its label above and "Beats x %" under it.
function Stat({ label, value, beats }) {
	return (
		<div>
			<div className='text-xs text-vs-muted'>{label}</div>
			<div className='text-lg font-semibold'>{value}</div>
			{beats != null && <div className='text-xs text-vs-muted'>Beats {beats}%</div>}
		</div>
	);
}

export default function SubmissionPane({ submissionLoading, submissionResult, metaData }) {
	const r = submissionResult;
	const accepted = r?.status === "Accepted";
	const compileError = r && (r.compile_error || r.full_compile_error || r.status === "Compile Error");
	const runtimeError = r && (r.runtime_error || r.full_runtime_error || r.status === "Runtime Error");
	const hasCounts = r?.total_testcases != null && !compileError && !runtimeError;

	// The line under the verdict
	let summary = null;
	if (r) {
		if (accepted) summary = hasCounts ? `All ${r.total_testcases} test cases passed` : null;
		else if (hasCounts) summary = `${r.total_correct || 0} of ${r.total_testcases} test cases passed`;
		else summary = r.message || "Submission failed. Please try again.";
	}

	// The failed case's input, one "name = value" line per parameter
	let failedInput = null;
	if (r?.last_testcase) {
		const params = parseFailedTestInput(r.last_testcase, metaData.params.length);
		failedInput =
			params.length > 0 && metaData.params.length > 0
				? params.map((v, idx) => `${metaData.params[idx]?.name || `param${idx + 1}`} = ${v}`).join("\n")
				: r.last_testcase;
	}

	return (
		<div className='h-full p-4 overflow-auto'>
			{submissionLoading && (
				<div>
					<div className='flex items-center gap-2 font-semibold'>
						<span
							className='animate-spin h-3.5 w-3.5 border-2 border-current border-t-transparent rounded-full'
							aria-hidden='true'
						></span>
						Submitting…
					</div>
					<div className='text-sm text-vs-muted mt-1'>Running your code against all of LeetCode's test cases.</div>
				</div>
			)}

			{!submissionLoading && r && (
				<div className='space-y-6'>
					{/* Verdict */}
					<div>
						<div
							className={`flex items-center gap-2 text-lg font-semibold ${
								accepted ? "text-vs-passed" : "text-vs-failed"
							}`}
						>
							<Icon name={accepted ? "check" : "close"} size={18} />
							{r.status || "Failed"}
						</div>
						{summary && <div className='text-sm text-vs-muted mt-1'>{summary}</div>}
					</div>

					{/* Runtime, memory, language */}
					{accepted && (
						<div className='grid grid-cols-3 gap-4'>
							{r.runtime && <Stat label='Runtime' value={r.runtime} beats={r.runtime_percentile} />}
							{r.memory && <Stat label='Memory' value={r.memory} beats={r.memory_percentile} />}
							{r.lang && <Stat label='Language' value={r.lang} />}
						</div>
					)}

					{/* Compiler or runtime error output */}
					{(compileError || runtimeError) && (
						<CodeBox className='max-h-80 overflow-auto'>
							{(compileError
								? r.full_compile_error || r.compile_error
								: r.full_runtime_error || r.runtime_error) || "No details given."}
						</CodeBox>
					)}

					{/* The test case that failed */}
					{!accepted && (failedInput || r.expected_output || r.code_output) && (
						<div>
							<div className='text-sm font-semibold mb-2'>Failed test case</div>
							<div className='space-y-2'>
								{failedInput && (
									<div>
										<Label>Input</Label>
										<CodeBox>{failedInput}</CodeBox>
									</div>
								)}
								<div className='grid grid-cols-2 gap-2'>
									{r.expected_output && (
										<div>
											<Label>Expected</Label>
											<CodeBox>{r.expected_output}</CodeBox>
										</div>
									)}
									{r.code_output && (
										<div>
											<Label className='!text-vs-failed'>Your output</Label>
											<CodeBox>{r.code_output}</CodeBox>
										</div>
									)}
								</div>
								{r.std_output_list && String(r.std_output_list).trim() && (
									<div>
										<Label>Standard output</Label>
										<CodeBox>
											{Array.isArray(r.std_output_list) ? r.std_output_list.join("\n") : r.std_output_list}
										</CodeBox>
									</div>
								)}
							</div>
						</div>
					)}

					{!accepted && r.run_success === false && <RawResponse data={r} />}
				</div>
			)}

			{!submissionLoading && !r && (
				<div className='text-sm text-vs-muted'>
					No submission yet. Submit runs your code against all of LeetCode's test cases.
				</div>
			)}
		</div>
	);
}
