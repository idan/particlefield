import type { Noise2D } from './noise';
import type { Rng } from './rng';

export interface NumberParam {
	type: 'number';
	key: string;
	label: string;
	min: number;
	max: number;
	step: number;
	default: number;
	/** Narrower range used by the randomizer, so random results stay pleasant & fast. */
	random?: [number, number];
	unit?: string;
	hint?: string;
}

export interface BooleanParam {
	type: 'boolean';
	key: string;
	label: string;
	default: boolean;
	/** Probability the randomizer turns this on. */
	randomChance?: number;
	hint?: string;
}

export interface SelectParam {
	type: 'select';
	key: string;
	label: string;
	options: { value: string; label: string }[];
	default: string;
	hint?: string;
}

export type ParamDef = (NumberParam | BooleanParam | SelectParam) & {
	/** Only show this control when the predicate holds for the current values. */
	when?: (values: ParamValues) => boolean;
};
export type ParamValue = number | boolean | string;
export type ParamValues = Record<string, ParamValue>;

/** A raw point emitted by a field generator, before styling. */
export interface FieldPoint {
	x: number;
	y: number;
	/** Natural orientation in radians (flow direction, wave tangent…). */
	angle?: number;
	/** Field-specific scalar in [0, 1] — used by the "field value" colour mode. */
	value?: number;
	/** Optional importance in [0, 1] — drives size (e.g. star magnitude, trail taper). */
	weight?: number;
}

/** A continuous line emitted by a field (streamline, wave crest, orbit…). */
export interface FieldPath {
	points: number[];
	value: number;
	closed?: boolean;
}

export interface FieldOutput {
	points: FieldPoint[];
	paths?: FieldPath[];
}

export interface FieldContext {
	width: number;
	height: number;
	rng: Rng;
	noise: Noise2D;
	params: ParamValues;
	/** Hard cap on emitted points to keep things responsive. */
	maxPoints: number;
}

export type FieldCategory = 'Scatter' | 'Geometric' | 'Waves & Flow';

export interface FieldDef {
	id: string;
	name: string;
	category: FieldCategory;
	description: string;
	params: ParamDef[];
	/** True when the field can also output continuous lines. */
	supportsPaths?: boolean;
	generate(ctx: FieldContext): FieldOutput;
}
