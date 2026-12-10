export default function FunctionSignature({ metaData }) {
	if (!metaData || (metaData.params || []).length === 0) return null;
	return (
		<div>
			<div className='text-xs text-vs-muted mb-1'>Function signature</div>
			<div className='code-surface text-sm px-3 py-2 rounded'>
				<span className='font-semibold'>{metaData.functionName}</span>(
				{metaData.params.map((p, i) => (
					<span key={i}>
						<span className='text-vs-muted'>{p.type}</span> {p.name}
						{i < metaData.params.length - 1 && ", "}
					</span>
				))}
				)
			</div>
		</div>
	);
}
