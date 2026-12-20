const RETRY_DELAY = 2;
const MAX_ATTEMPTS = 5; // 5 x WaitForChild(5s) plus delays, then it gives up loudly

/** WaitForChild down a path ("SurfaceGui", "Frame", "TextLabel"). Returns undefined if any step never appears. */
export function waitPath<T extends Instance>(root: Instance, path: string[], timeout = 5): T | undefined {
	let cur: Instance = root;
	for (const name of path) {
		const Next = cur.WaitForChild(name, timeout);
		if (Next === undefined) return undefined;
		cur = Next;
	}
	return cur as T;
}

/**
 * Runs `setup` and, if it reports something missing, retries until it succeeds.
 * `setup` returns the names of what was missing (empty array = success).
 * Anything bound before a failure must be idempotent, so setup is written to bind each button only once (see bindOnce).
 */
export function setupWithRetry(label: string, setup: () => string[]) {
	task.spawn(() => {
		for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
			const missing = setup();
			if (missing.size() === 0) {
				if (attempt > 1) print(`[${label}] ready after ${attempt} attempts`);
				return;
			}
			if (attempt < MAX_ATTEMPTS) {
				task.wait(RETRY_DELAY);
			} else {
				warn(`[${label}] GAVE UP after ${MAX_ATTEMPTS} attempts, still missing: ${missing.join(", ")}`);
			}
		}
	});
}

/** remembers which instances already have their handlers, so a retry doesn't double-connect */
const bound = new WeakSet<Instance>();
export function bindOnce(inst: Instance, bind: () => void): boolean {
	if (bound.has(inst)) return true;
	bound.add(inst);
	bind();
	return true;
}
