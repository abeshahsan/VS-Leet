import Icon from "./Icon";

// Tabs drawn like VS Code's panel titles: plain text, a line under the active one.
export default function TabsHeader({ tabs, activeTab, onTabChange, onCloseTab }) {
	return (
		<div className='flex items-center gap-1 px-2 border-b border-vs-border' role='tablist'>
			{tabs.map((tab) => {
				const active = activeTab === tab.id;
				return (
					<div
						key={tab.id}
						className={`flex items-center border-b -mb-px ${active ? "border-vs-tab-border" : "border-transparent"}`}
					>
						<button
							role='tab'
							aria-selected={active}
							onClick={() => onTabChange(tab.id)}
							className={`px-2 py-2 text-sm ${
								active ? "text-vs-tab-active" : "text-vs-tab-inactive hover:text-vs-tab-active"
							}`}
						>
							{tab.label}
						</button>
						{tab.closable && (
							<button
								onClick={() => onCloseTab(tab.id)}
								className='btn-icon rounded p-0.5 mr-1'
								aria-label={`Close ${tab.label}`}
								title={`Close ${tab.label}`}
							>
								<Icon name='close' size={14} />
							</button>
						)}
					</div>
				);
			})}
		</div>
	);
}
