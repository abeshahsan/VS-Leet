import Icon from "./Icon";
import { CodeBox, Label } from "./result-parts";

// Title line for an error or notice: icon and text in one colour.
function Title({ icon, tone, children }) {
	const color = tone === "error" ? "text-vs-error" : tone === "warning" ? "text-vs-warning" : "text-vs-muted";
	return (
		<div className={`flex items-center gap-1.5 font-semibold ${color}`}>
			<Icon name={icon} size={16} />
			{children}
		</div>
	);
}

function ErrorResult({ title, details }) {
	return (
		<div className='space-y-2'>
			<Title icon='error' tone='error'>{title}</Title>
			<CodeBox className='max-h-60 overflow-auto'>{details || "No details given."}</CodeBox>
		</div>
	);
}

export default function RemoteResults({ remoteResults, testcases, metaData }) {
	if (!remoteResults) return null;

	if (remoteResults.type === "error") {
		return <ErrorResult title='Could not run the code' details={remoteResults.error} />;
	}

	if (remoteResults.type === "poll") {
		return (
			<div className='space-y-2'>
				<Title icon='info'>Polling results</Title>
				{remoteResults.polls.map((p, i) => (
					<CodeBox key={i} className='max-h-40 overflow-auto'>
						{JSON.stringify(p, null, 2)}
					</CodeBox>
				))}
			</div>
		);
	}

	if (remoteResults.type !== "response") return null;

	const data = remoteResults.data;

	// Compile error
	if (data?.compile_error || data?.full_compile_error || data?.status_msg === "Compile Error") {
		return <ErrorResult title='Compile Error' details={data.full_compile_error || data.compile_error} />;
	}

	// Runtime error
	if (data?.runtime_error || data?.full_runtime_error || data?.status_msg === "Runtime Error") {
		return <ErrorResult title='Runtime Error' details={data.full_runtime_error || data.runtime_error} />;
	}

	// Other errors
	if (
		data?.run_success === false &&
		data?.status_msg &&
		data?.status_msg !== "Compile Error" &&
		data?.status_msg !== "Runtime Error"
	) {
		return data.error_message ? (
			<ErrorResult title={data.status_msg} details={data.error_message} />
		) : (
			<Title icon='error' tone='error'>{data.status_msg}</Title>
		);
	}

	// Debug info on failed runs
	if (data?.run_success === false || data?.status_msg === "Compile Error" || data?.status_msg === "Runtime Error") {
		return (
			<div className='space-y-2'>
				<Title icon='info'>The run failed. Raw response:</Title>
				<CodeBox className='max-h-60 overflow-auto'>{JSON.stringify(data, null, 2)}</CodeBox>
			</div>
		);
	}

	// Happy path: compare outputs
	if (data?.code_answer && data?.expected_code_answer && data?.compare_result) {
		const outputs = data.code_answer.slice(0, -1) || [];
		const expected = data.expected_code_answer;
		const compareResult = data.compare_result;
		const totalCorrect = data.total_correct || 0;
		const totalCases = data.total_testcases || outputs.length;
		const allPassed = totalCorrect === totalCases;
		const stats = [
			data.status_runtime && `Runtime ${data.status_runtime}`,
			data.status_memory && `Memory ${data.status_memory}`,
			data.pretty_lang || data.lang,
		].filter(Boolean);

		return (
			<div className='space-y-6'>
				{/* Summary */}
				<div>
					<div
						className={`flex items-center gap-1.5 font-semibold ${
							allPassed ? "text-vs-passed" : "text-vs-failed"
						}`}
					>
						<Icon name={allPassed ? "check" : "close"} size={16} />
						{allPassed
							? `All ${totalCases} test${totalCases !== 1 ? "s" : ""} passed`
							: `${totalCases - totalCorrect} of ${totalCases} tests failed`}
					</div>
					{stats.length > 0 && <div className='text-xs text-vs-muted mt-1'>{stats.join(" · ")}</div>}
				</div>

				{/* One block per case */}
				{outputs.map((output, i) => {
					const passed = compareResult[i] === "1";
					return (
						<div key={i}>
							<div className='flex items-center gap-1.5 mb-2'>
								<span className='text-sm font-semibold'>Case {i + 1}</span>
								<span
									className={`flex items-center gap-1 text-xs ${
										passed ? "text-vs-passed" : "text-vs-failed"
									}`}
								>
									<Icon name={passed ? "check" : "close"} size={12} />
									{passed ? "passed" : "failed"}
								</span>
							</div>

							<div className='space-y-2'>
								{testcases[i] && (
									<div>
										<Label>Input</Label>
										<CodeBox>
											{testcases[i]
												.map(
													(param, paramIdx) =>
														`${metaData.params[paramIdx]?.name || `param${paramIdx + 1}`} = ${param}`
												)
												.join("\n")}
										</CodeBox>
									</div>
								)}

								<div className='grid grid-cols-2 gap-2'>
									<div>
										<Label>Expected</Label>
										<CodeBox>{expected[i] || ""}</CodeBox>
									</div>
									<div>
										<Label className={passed ? "" : "!text-vs-failed"}>Output</Label>
										<CodeBox>{output || ""}</CodeBox>
									</div>
								</div>

								{data.std_output_list && data.std_output_list[i] && (
									<div>
										<Label>Standard output</Label>
										<CodeBox>{data.std_output_list[i]}</CodeBox>
									</div>
								)}
							</div>
						</div>
					);
				})}
			</div>
		);
	}

	// Fallback for unexpected response format
	return (
		<div className='space-y-2'>
			<Title icon='warning' tone='warning'>Unexpected response</Title>
			<CodeBox className='max-h-40 overflow-auto'>{JSON.stringify(data, null, 2)}</CodeBox>
		</div>
	);
}
