import { getStatusClass, getLikePercentage } from "../../utils/ui.js";
import Icon from "./Icon";

function computeStatus(problem) {
	return problem?.status === "ac" ? "Solved" : problem?.status === "notac" ? "Attempted" : "";
}

// Numbers in the text colour, their labels muted.
function Stat({ value, label }) {
	return (
		<span>
			<span className='text-vs-fg'>{value}</span> <span className='text-vs-muted'>{label}</span>
		</span>
	);
}

export default function ProblemHeader({ problem }) {
	const status = computeStatus(problem);
	const likes = problem?.likes || 0;
	const dislikes = problem?.dislikes || 0;
	const likePct = getLikePercentage(likes, dislikes);

	return (
		<div className='px-4 py-3 border-b border-vs-border'>
			{/* Stats, with the status at the end */}
			<div className='flex flex-wrap items-center gap-x-5 gap-y-1 text-sm'>
				{problem?.acRate && <Stat value={`${parseFloat(problem.acRate).toFixed(1)}%`} label='acceptance' />}
				{(likes > 0 || dislikes > 0) && (
					<Stat value={likes.toLocaleString("en-US")} label={`likes (${likePct}%)`} />
				)}
				{problem?.submissions && <Stat value={problem.submissions} label='submissions' />}
				{status && (
					<span className={`ml-auto flex items-center gap-1 ${getStatusClass(status)}`}>
						{status === "Solved" && <Icon name='check' size={14} />}
						{status}
					</span>
				)}
			</div>

			{/* Tags */}
			{problem?.topicTags && problem.topicTags.length > 0 && (
				<div className='flex flex-wrap gap-1.5 mt-3'>
					{problem.topicTags.slice(0, 8).map((tag, idx) => (
						<span key={idx} className='px-2 py-0.5 text-xs rounded border border-vs-border text-vs-muted'>
							{tag.name}
						</span>
					))}
					{problem.topicTags.length > 8 && (
						<span className='px-1 py-0.5 text-xs text-vs-muted'>+{problem.topicTags.length - 8} more</span>
					)}
				</div>
			)}
		</div>
	);
}
