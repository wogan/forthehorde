import type { Asset, Entity, Faction } from '../model';
import type { Gender } from './profile';

export interface ForeverCharacter {
	id: number;
	name: string;
	surname: string;
	ruleset?: Pick<Entity, 'id' | 'name'>;
	playable_class: Pick<Entity, 'name'>;
	playable_race: Pick<Entity, 'name'>;
	gender: Pick<Gender, 'name'>;
	faction: Pick<Faction, 'name'>;
	level: number;
}

export interface ForeverAccount {
	wow_accounts: { id: number; characters: ForeverCharacter[] }[];
}

export interface ForeverProfile {
	id: number;
	level: number;
	character_class: Pick<Entity, 'name'>;
	race: Pick<Entity, 'name'>;
	gender: Pick<Gender, 'name'>;
	faction: Pick<Faction, 'name'>;
	experience?: number;
	achievement_points?: number;
	equipped_item_level?: number;
	last_login_timestamp?: number;
	active_spec?: Pick<Entity, 'name'>;
	active_title?: Pick<Entity, 'name'>;
	guild?: Pick<Entity, 'name'>;
}

export interface ForeverMedia {
	assets: Pick<Asset<string>, 'key' | 'value'>[];
}

export interface ForeverProfessions {
	primaries?: { profession: Pick<Entity, 'name'> }[];
}

export function foreverPath(character: ForeverCharacter): string {
	return `/profile/wow/character/${encodeURIComponent(`${character.name}-${character.surname}`.toLowerCase())}`;
}

export function assertForeverAccount(value: unknown): asserts value is ForeverAccount {
	if (
		!value ||
		typeof value !== 'object' ||
		!('wow_accounts' in value) ||
		!Array.isArray(value.wow_accounts)
	) {
		throw new Error('Blizzard returned an invalid Forever account summary.');
	}
	for (const account of value.wow_accounts) {
		if (
			!account ||
			typeof account !== 'object' ||
			!Number.isSafeInteger(account.id) ||
			!Array.isArray(account.characters)
		) {
			throw new Error('Blizzard returned an invalid Forever account.');
		}
		for (const character of account.characters) {
			if (
				!character ||
				typeof character !== 'object' ||
				!Number.isSafeInteger(character.id) ||
				typeof character.name !== 'string' ||
				typeof character.surname !== 'string' ||
				typeof character.level !== 'number' ||
				typeof character.playable_class?.name !== 'string' ||
				typeof character.playable_race?.name !== 'string' ||
				typeof character.gender?.name !== 'string' ||
				typeof character.faction?.name !== 'string'
			) {
				throw new Error('Blizzard returned an invalid Forever character.');
			}
		}
	}
}
