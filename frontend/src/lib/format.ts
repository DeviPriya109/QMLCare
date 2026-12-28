import type { Score } from '../types';

export const percent = (share: number, digits = 1) => `${(share * 100).toFixed(digits)}%`;
export const spread = ({ mean, std }: Score) => `${(mean * 100).toFixed(1)} ± ${(std * 100).toFixed(1)}`;
export const seconds = (s: number) => (s < 10 ? `${s.toFixed(1)} s` : `${Math.round(s)} s`);
export const dateTime = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const count = (n: number, one: string) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`;
export const FEATURE_MAPS = { ANGLE: 'Angle encoding', ZZ: 'ZZ encoding' };
