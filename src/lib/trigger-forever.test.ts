import { beforeEach, describe, expect, it, vi } from 'vitest';
import { core } from 'blizzard.js';

const mocks = vi.hoisted(() => ({
	account: vi.fn(),
	profile: vi.fn(),
	media: vi.fn(),
	professions: vi.fn(),
	report: vi.fn(),
	writes: [] as { table: string; rows: unknown; options: unknown }[]
}));

vi.mock('#lib/blizzard/api.ts', () => ({
	BATTLE_NET_REGION: 'us',
	BATTLE_NET_LOCALE: 'en_US',
	api: {
		checkAuth: vi.fn(),
		forever: {
			profile: mocks.account,
			character: { profile: mocks.profile, media: mocks.media, professions: mocks.professions }
		}
	}
}));

vi.mock('#lib/blizzard/userinfo.ts', () => ({
	userinfo: vi.fn().mockResolvedValue({ sub: 'account', battletag: 'User#1234' })
}));

vi.mock('#lib/supabase/admin.ts', () => ({
	createSupabaseAdminClient: () => ({
		from: (table: string) => ({
			upsert: (rows: unknown, options: unknown) => {
				mocks.writes.push({ table, rows, options });
				return Object.assign(Promise.resolve({ error: null }), {
					select: () =>
						table === 'profiles'
							? { single: async () => ({ data: { public_id: 'public' }, error: null }) }
							: Promise.resolve({ data: [{ id: 'uuid', blizzard_character_id: 42 }], error: null })
				});
			}
		})
	})
}));

import { syncForever } from './trigger/sync-forever';

describe('Forever sync', () => {
	beforeEach(() => {
		mocks.writes.length = 0;
		mocks.report.mockReset();
		mocks.account.mockReset().mockResolvedValue({
			wow_accounts: [
				{
					id: 1,
					characters: [
						{
							id: 42,
							name: 'First',
							surname: 'Last',
							ruleset: { id: 2, name: 'Normal' },
							playable_class: { name: 'Mage' },
							playable_race: { name: 'Orc' },
							gender: { name: 'Male' },
							faction: { name: 'Horde' },
							level: 10
						}
					]
				}
			]
		});
		mocks.profile.mockReset().mockResolvedValue(null);
		mocks.media.mockReset().mockResolvedValue(null);
		mocks.professions.mockReset().mockResolvedValue(null);
	});

	it('saves basic realmless characters and preserves missing details', async () => {
		await syncForever('token', 'user', mocks.report);
		const write = mocks.writes.find(({ table }) => table === 'characters')!;
		expect(write.rows).toEqual([
			expect.objectContaining({
				product: 'forever',
				region: 'us',
				realm_id: null,
				realm: null,
				name: 'First',
				surname: 'Last',
				ruleset_name: 'Normal'
			})
		]);
		expect(write.options).toEqual({
			onConflict: 'user_id,product,region,realm_id,blizzard_character_id'
		});
		expect(mocks.writes.some(({ table }) => table === 'character_media')).toBe(false);
		expect(mocks.writes.filter(({ table }) => table === 'character_sync_state')).toHaveLength(3);
		expect(mocks.writes.findLast(({ table }) => table === 'user_sync_state')?.rows).toEqual(
			expect.objectContaining({ last_successful_sync_at: expect.any(String), last_error: null })
		);
		expect(mocks.report.mock.calls).toEqual([
			[{ stage: 'saving', product: 'forever' }],
			[{ stage: 'processing', product: 'forever', completed: 0, total: 1 }],
			[{ stage: 'processing', product: 'forever', completed: 1, total: 1 }],
			[{ stage: 'finishing', product: 'forever' }]
		]);
	});

	it('records account 404 as unconfirmed without overwriting success or characters', async () => {
		mocks.account.mockRejectedValue(
			new core.ResponseError({ status: 404, statusText: '', data: null, headers: {} })
		);
		await expect(syncForever('token', 'user', mocks.report)).rejects.toBeInstanceOf(
			core.ResponseError
		);
		expect(mocks.writes.some(({ table }) => table === 'characters')).toBe(false);
		const failure = mocks.writes.findLast(({ table }) => table === 'user_sync_state')?.rows;
		expect(failure).toEqual(
			expect.objectContaining({ last_error: expect.stringContaining('unconfirmed') })
		);
		expect(failure).not.toHaveProperty('last_successful_sync_at');
	});
});
