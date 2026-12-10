// Not used yet: sign-in runs through the extension's command, not this page.
export function LoginPage() {
	return (
		<div className='min-h-screen flex items-center justify-center px-6 bg-vs-bg text-vs-fg'>
			<div className='w-full max-w-sm text-center'>
				<h1 className='text-lg font-semibold'>Sign in to LeetCode</h1>
				<p className='mt-2 text-sm text-vs-muted'>Connect your account to start solving problems.</p>
				<button
					onClick={() => {
						if (window.vscode) {
							window.vscode.postMessage({ command: "login" });
						}
					}}
					className='btn mt-5 px-3 py-1 text-sm rounded'
				>
					Sign in with browser
				</button>
			</div>
		</div>
	);
}
