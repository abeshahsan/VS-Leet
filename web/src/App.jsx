import { useEffect, useState } from "react";
import ProblemSession from "./components/problem-session";
import Icon from "./components/parts/Icon";

function App() {
	const [sessionData, setSessionData] = useState(null);
	const [errorMsg, setErrorMsg] = useState("");
	const [canRetry, setCanRetry] = useState(false);

	useEffect(() => {
		const handler = (event) => {
			const msg = event.detail || event.data;
			if (msg.command === "problemDetails") {
				setErrorMsg("");
				// Include defaultLanguage in session data
				setSessionData({
					...msg.data,
					defaultLanguage: msg.defaultLanguage
				});
			} else if (msg.command === "problemDetailsError") {
				// Show the error even if another problem was on screen, so the page matches
				// the problem picked in the sidebar.
				setSessionData(null);
				setErrorMsg(msg.error || "Failed to load problem details.");
				setCanRetry(true);
			} else if (msg.command === "loginResult" && msg.success === false) {
				setErrorMsg(msg.error || "Login failed.");
				setCanRetry(false);
			}
		};
		window.addEventListener("vscode-message", handler);
		// Listening now: ask for the problem. Anything sent before this point was lost
		// (first open, the Reload button on the error screen, a restore after a window reload).
		window.vscode?.postMessage({ command: "ready" });
		return () => window.removeEventListener("vscode-message", handler);
	}, []);

	// Back to "Loading problem…" and ask the extension to fetch it again.
	const retry = () => {
		setErrorMsg("");
		window.vscode?.postMessage({ command: "retry" });
	};

	if (sessionData) {
		return <ProblemSession data={sessionData} />;
	}

	// The panel opens before the problem arrives, so this is the loading screen
	// (or the error, if loading or sign-in failed).
	return (
		<div className='min-h-screen flex items-center justify-center px-6 bg-vs-bg text-vs-fg'>
			{errorMsg ? (
				<div className='flex flex-col items-center gap-3'>
					<div role='alert' className='error-box flex items-start gap-2 max-w-md px-3 py-2 rounded text-sm'>
						<Icon name='error' className='mt-0.5 text-vs-failed' />
						<span>{errorMsg}</span>
					</div>
					{canRetry && (
						<button type='button' onClick={retry} className='btn-secondary text-sm px-2 py-1 rounded'>
							Try again
						</button>
					)}
				</div>
			) : (
				<div role='status' className='flex items-center gap-2 text-sm text-vs-muted'>
					<span className='animate-spin h-3.5 w-3.5 border-2 border-current border-t-transparent rounded-full' aria-hidden='true'></span>
					Loading problem…
				</div>
			)}
		</div>
	);
}

export default App;
