import {
	defaultConfig,
	normalizeConfig,
	randomizeConfig,
	type Config,
	type Locks,
	type RandomizeScope
} from './engine/config';
import { FIELD_MAP, defaultParams } from './engine/fields';
import { randomSeed } from './engine/rng';

const STORAGE_KEY = 'particlefield:config:v1';
const LOCKS_KEY = 'particlefield:locks:v1';
const HISTORY_LIMIT = 80;

function load<T>(key: string): T | null {
	try {
		const raw = localStorage.getItem(key);
		return raw ? (JSON.parse(raw) as T) : null;
	} catch {
		return null;
	}
}

class AppState {
	config = $state<Config>(defaultConfig());
	locks = $state<Locks>({ field: false, style: false, color: false });
	/** Snapshots for back/forward navigation through randomizations. */
	history = $state.raw<Config[]>([]);
	historyIndex = $state(0);

	field = $derived(FIELD_MAP[this.config.field]);
	params = $derived(this.config.fieldParams[this.config.field]);
	canBack = $derived(this.historyIndex > 0);
	canForward = $derived(this.historyIndex < this.history.length - 1);

	init() {
		const stored = load<unknown>(STORAGE_KEY);
		if (stored) this.config = normalizeConfig(stored);
		const locks = load<Locks>(LOCKS_KEY);
		if (locks) this.locks = { ...this.locks, ...locks };
		this.history = [this.snapshot()];
		this.historyIndex = 0;
	}

	persist() {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot()));
			localStorage.setItem(LOCKS_KEY, JSON.stringify($state.snapshot(this.locks)));
		} catch {
			/* storage full or unavailable — non-fatal */
		}
	}

	snapshot(): Config {
		return $state.snapshot(this.config) as Config;
	}

	/** Replace the config and record it as a new history step. */
	private push(next: Config) {
		const h = this.history.slice(0, this.historyIndex + 1);
		h[h.length - 1] = this.snapshot(); // keep any manual tweaks to the current step
		h.push(next);
		while (h.length > HISTORY_LIMIT) h.shift();
		this.history = h;
		this.historyIndex = h.length - 1;
		this.config = structuredClone(next);
	}

	randomize(scope: RandomizeScope = 'all') {
		this.push(randomizeConfig(this.snapshot(), scope, this.locks));
	}

	reseed() {
		const next = this.snapshot();
		next.seed = randomSeed();
		this.push(next);
	}

	back() {
		if (!this.canBack) return;
		this.go(this.historyIndex - 1);
	}

	forward() {
		if (!this.canForward) return;
		this.go(this.historyIndex + 1);
	}

	private go(index: number) {
		const h = this.history.slice();
		h[this.historyIndex] = this.snapshot();
		this.history = h;
		this.historyIndex = index;
		this.config = structuredClone(h[index]);
	}

	resetFieldParams() {
		this.config.fieldParams[this.config.field] = defaultParams(this.field);
	}

	resetAll() {
		this.push(defaultConfig());
	}
}

export const app = new AppState();
