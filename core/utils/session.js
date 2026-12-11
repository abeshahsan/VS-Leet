// One AbortController per signed-in session. Every LeetCode request takes its signal;
// signing out aborts it, so list loads, problem downloads and Run / Submit stop at once.
let controller = new AbortController();

// The signal for requests starting now. Keep the one you got: after a sign-out a new one replaces it.
export function sessionSignal() {
	return controller.signal;
}

// Called on sign-out: cancels every request still running and starts a fresh session.
export function endSession() {
	controller.abort();
	controller = new AbortController();
}

export const CANCELLED_MESSAGE = "Cancelled: you signed out.";
