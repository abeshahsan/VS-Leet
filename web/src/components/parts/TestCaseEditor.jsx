import Icon from "./Icon";

export default function TestCaseEditor({ testcases, examples = [], metaData, onAdd, onRemove, onUpdate }) {
	const paramCount = (metaData?.params || []).length;

	return (
		<>
			<div className='text-xs text-vs-muted mb-3'>
				{testcases.length} case{testcases.length !== 1 ? "s" : ""}
				{paramCount > 0 && ` · ${paramCount} parameter${paramCount !== 1 ? "s" : ""} each`}
			</div>

			{testcases.length === 0 ? (
				<div className='py-6 text-sm text-vs-muted'>No test cases. Add one with Add Case.</div>
			) : (
				<div className='space-y-6'>
					{testcases.map((testCase, caseIdx) => (
						<div key={caseIdx}>
							<div className='flex items-center justify-between mb-2'>
								<div className='flex items-center gap-2'>
									<span className='text-sm font-semibold'>Case {caseIdx + 1}</span>
									{caseIdx < examples.length && (
										<span className='text-xs text-vs-muted'>example</span>
									)}
								</div>
								<button
									onClick={() => onRemove(caseIdx)}
									className='btn-icon danger rounded p-1'
									aria-label={`Remove case ${caseIdx + 1}`}
									title={`Remove case ${caseIdx + 1}`}
								>
									<Icon name='close' size={14} />
								</button>
							</div>

							<div className='space-y-2'>
								{testCase.map((param, paramIdx) => {
									const p = metaData.params[paramIdx];
									const id = `case-${caseIdx}-param-${paramIdx}`;
									return (
										<div key={paramIdx}>
											{p && (
												<label htmlFor={id} className='block text-xs mb-1'>
													<span className='font-mono'>{p.name}</span>
													<span className='text-vs-muted ml-1.5'>{p.type}</span>
												</label>
											)}
											<textarea
												id={id}
												value={param}
												onChange={(e) => onUpdate(caseIdx, paramIdx, e.target.value)}
												placeholder={`Enter ${p?.name || `parameter ${paramIdx + 1}`}`}
												spellCheck={false}
												rows={1}
												className='input w-full px-2 py-1.5 font-mono text-sm rounded resize-y [field-sizing:content]'
											/>
										</div>
									);
								})}
							</div>
						</div>
					))}
				</div>
			)}

			<div className='mt-4'>
				<button
					onClick={onAdd}
					className='btn-secondary px-3 py-1 text-sm rounded flex items-center gap-1.5'
				>
					<Icon name='plus' size={14} />
					Add Case
				</button>
			</div>
		</>
	);
}
