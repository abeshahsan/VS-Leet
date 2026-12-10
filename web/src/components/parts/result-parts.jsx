// Pieces shared by the run results and the submission result.

// Text the user reads as code or program output.
export function CodeBox({ children, className = "" }) {
	return (
		<pre className={`code-surface text-xs whitespace-pre-wrap break-all px-3 py-2 rounded ${className}`}>
			{children}
		</pre>
	);
}

// Small muted label over a box.
export function Label({ children, className = "" }) {
	return <div className={`text-xs text-vs-muted mb-1 ${className}`}>{children}</div>;
}

// The raw response, folded away; for reporting problems.
export function RawResponse({ data }) {
	return (
		<details className='text-xs'>
			<summary className='cursor-pointer text-vs-muted hover:text-vs-fg'>Raw response</summary>
			<CodeBox className='mt-2 max-h-60 overflow-auto'>{JSON.stringify(data, null, 2)}</CodeBox>
		</details>
	);
}
