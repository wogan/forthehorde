import { describe, expect, it } from 'vitest';
import { assertForeverAccount, foreverPath } from './forever';
import type { ForeverCharacter } from './forever';

describe('Forever character discovery', () => {
	it('encodes the realmless name and surname in the character path', () => {
		expect(foreverPath({ name: 'Élodie', surname: 'Moon Star' } as ForeverCharacter)).toBe(
			'/profile/wow/character/%C3%A9lodie-moon%20star'
		);
	});

	it('rejects malformed summaries rather than treating them as empty', () => {
		expect(() => assertForeverAccount({ wow_accounts: [{ id: 1 }] })).toThrow();
		expect(() => assertForeverAccount({ wow_accounts: [] })).not.toThrow();
	});
});
