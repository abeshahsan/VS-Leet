// Reads LEETCODE_SESSION (and csrftoken, if present) from text the user pasted.
// Accepts what browsers copy from DevTools: "Copy as cURL" (bash or cmd),
// "Copy as PowerShell", a "Cookie:" header, or the bare LEETCODE_SESSION value.

const VALUE = "[A-Za-z0-9._%-]+";

function findCookie(text, name) {
	// name=value (cURL, Cookie header) or "name", "value" (PowerShell)
	const match = text.match(new RegExp(`${name}["']?\\s*(?:=|,\\s*["'])\\s*(${VALUE})`));
	return match ? match[1] : undefined;
}

/**
 * @param {string} text
 * @returns {{ session: string, csrftoken?: string } | null}
 */
export function parseCookieInput(text) {
	const input = (text || "").trim();
	let session = findCookie(input, "LEETCODE_SESSION");
	if (!session && new RegExp(`^${VALUE}$`).test(input) && input.length >= 20) {
		session = input;
	}
	if (!session) return null;
	return { session, csrftoken: findCookie(input, "csrftoken") };
}
