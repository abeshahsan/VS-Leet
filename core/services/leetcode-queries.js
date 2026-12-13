import { sessionSignal } from "../utils/session.js";

export class BaseLeetQuery {
	constructor(options = {}) {
		this.endpoint = "https://leetcode.com/graphql";

		this.cookieStr = options.cookies || "";
		this.csrftoken = options.csrftoken || "";
		// Aborted on sign-out (see utils/session.js)
		this.signal = options.signal || sessionSignal();
	}

	baseHeaders() {
		return {
			"Content-Type": "application/json",
			Cookie: this.cookieStr,
			"x-csrftoken": this.csrftoken,
		};
	}

	async post(body, extraHeaders = {}) {
		const res = await fetch(this.endpoint, {
			method: "POST",
			headers: { ...this.baseHeaders(), ...extraHeaders },
			body: JSON.stringify(body),
			signal: this.signal,
		});
		const json = await res.json().catch(() => ({}));
		if (!res.ok) {
			const msg = json?.errors ? JSON.stringify(json.errors) : `${res.status} ${res.statusText}`;
			const err = new Error(`LeetCode GraphQL error: ${msg}`);
			err.status = res.status; // 429: too many requests
			throw err;
		}
		return json;
	}
}

export class ProblemListQuery extends BaseLeetQuery {
	buildBody({ categorySlug = "", limit = 100, skip = 0, filters = {} } = {}) {
		return {
			operationName: "problemsetQuestionList",
			variables: { categorySlug, limit, skip, filters },
			query: `
				query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
					problemsetQuestionList: questionList(
						categorySlug: $categorySlug
						limit: $limit
						skip: $skip
						filters: $filters
					) {
						total: totalNum
						questions: data {
							acRate
							difficulty
							frontendId: questionFrontendId
							isPaidOnly
							status
							title
							titleSlug
							topicTags { name }
						}
					}
				}
			`,
		};
	}

	async run(params = {}) {
		const body = this.buildBody(params);

		const { data } = await this.post(body, { referer: "https://leetcode.com" });
		return data;
	}
}

export class ProblemDetailsQuery extends BaseLeetQuery {
	buildBody(slug) {
		return {
			operationName: "questionData",
			variables: { titleSlug: slug },
			query: `
				query questionData($titleSlug: String!) {
					question(titleSlug: $titleSlug) {
						questionId
						questionFrontendId
						titleSlug
						metaData
						title
						content
						difficulty
						isPaidOnly
						exampleTestcases
						acRate
						likes
						status
						dislikes
						topicTags { name id slug }
						codeSnippets { lang langSlug code }
					}
				}
			`,
		};
	}

	async run(slug) {
		const body = this.buildBody(slug);
		// Details endpoint used capitalized Referer previously
		const { data, errors } = await this.post(body, { Referer: "https://leetcode.com/problems/" });
		if (errors) throw new Error(JSON.stringify(errors, null, 2));
		return data;
	}
}

// Backward-compatible function exports using the OOP classes above
// Removed unused function-style exports in favor of class-based queries

export const langToExtentionMap = {
	javascript: "js",
	typescript: "ts",
	python: "py",
	python3: "py",
	java: "java",
	cpp: "cpp",
	c: "c",
	csharp: "cs",
	golang: "go",
	go: "go",
	rust: "rs",
	kotlin: "kt",
	swift: "swift",
	ruby: "rb",
	scala: "scala",
	php: "php",
	dart: "dart",
	racket: "rkt",
	erlang: "erl",
	elixir: "ex",
	typescriptreact: "tsx",
	javascriptreact: "jsx",
};
