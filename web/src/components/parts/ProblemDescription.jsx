export default function ProblemDescription({ html }) {
	return (
		<div className='flex-1 flex flex-col min-h-0'>
			<div className='flex-1 overflow-auto'>
				<div className='max-w-none p-4'>
					<div
						className='leetcode-content text-vs-fg leading-relaxed'
						dangerouslySetInnerHTML={{ __html: html }}
					/>
				</div>
			</div>
		</div>
	);
}
