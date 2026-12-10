import { Component } from "react";
import Icon from "./parts/Icon";
import { CodeBox } from "./parts/result-parts";

class ErrorBoundary extends Component {
	constructor(props) {
		super(props);
		this.state = { hasError: false, error: null };
	}

	static getDerivedStateFromError(error) {
		return { hasError: true, error };
	}

	componentDidCatch(error, errorInfo) {
		// Error caught by boundary
	}

	render() {
		if (this.state.hasError) {
			return (
				<div className='min-h-screen flex items-center justify-center px-6 bg-vs-bg text-vs-fg'>
					<div role='alert' className='w-full max-w-md'>
						<h1 className='flex items-center gap-2 text-base font-semibold text-vs-failed'>
							<Icon name='error' />
							Something went wrong
						</h1>
						<p className='mt-2 text-sm text-vs-muted'>
							This page hit an unexpected error. Reload it to try again.
						</p>
						<button
							onClick={() => window.location.reload()}
							className='btn mt-4 px-3 py-1 text-sm rounded'
						>
							Reload
						</button>
						{this.state.error && (
							<details className='mt-6'>
								<summary className='text-xs text-vs-muted cursor-pointer'>Error details</summary>
								<CodeBox className='mt-2 max-h-40 overflow-auto'>{this.state.error.toString()}</CodeBox>
							</details>
						)}
					</div>
				</div>
			);
		}

		return this.props.children;
	}
}

export default ErrorBoundary;
