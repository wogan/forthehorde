import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('#lib/supabase/admin.ts', () => ({
	createSupabaseAdminClient: () => ({ from: mocks.from })
}));

import { load } from './+page.server';

function event(signOut: ReturnType<typeof vi.fn>) {
	return {
		cookies: { get: vi.fn() },
		locals: {
			supabase: {
				auth: {
					getSession: vi.fn().mockResolvedValue({ data: { session: {} }, error: null }),
					getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
					signOut
				}
			}
		}
	} as unknown as Parameters<typeof load>[0];
}

describe('warband loader', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.resetAllMocks();
	});

	describe('warband roster loading', () => {
		function setup(
			responses: Record<string, unknown>,
			failedTable?: string,
			characterGate?: Promise<void>
		) {
			const requests: { table: string; url: URL; role: string }[] = [];
			const makeClient = (role: string) =>
				createClient('http://localhost:54321', 'test-key', {
					global: {
						fetch: async (input) => {
							const url = new URL(String(input));
							const table = url.pathname.split('/').pop()!;
							requests.push({ table, url, role });
							if (table === 'characters') await characterGate;
							const failed = table === failedTable;
							return new Response(
								JSON.stringify(failed ? { message: 'Query failed' } : responses[table]),
								{
									status: failed ? 500 : 200,
									headers: { 'Content-Type': 'application/json' }
								}
							);
						}
					}
				});
			const admin = makeClient('admin');
			const userClient = makeClient('user');
			mocks.from.mockImplementation(admin.from.bind(admin));
			const request = {
				setHeaders: vi.fn(),
				cookies: { get: vi.fn() },
				locals: {
					supabase: {
						auth: {
							getSession: vi.fn().mockResolvedValue({ data: { session: {} }, error: null }),
							getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null })
						},
						from: userClient.from.bind(userClient)
					}
				}
			} as unknown as Parameters<typeof load>[0];
			return { request, requests };
		}

		it('loads joined details and counts each character with unavailable resources once', async () => {
			const { request, requests } = setup({
				profiles: { public_id: 'profile-1' },
				user_sync_state: { account_count: 2 },
				characters: [
					{
						id: 'character-1',
						blizzard_character_id: 123,
						name: 'Thrall',
						realm: 'Realm',
						class: 'Shaman',
						race: 'Orc',
						level: 90,
						gender: 'Male',
						faction: 'Horde',
						character_extended: { active_spec: 'Enhancement', guilds: { name: 'Horde' } },
						character_media: { avatar: 'avatar', inset: 'inset', main_raw: 'main' }
					},
					{
						id: 'character-2',
						blizzard_character_id: 456,
						name: 'Alt',
						realm: 'Realm',
						class: 'Mage',
						race: 'Orc',
						level: 1,
						gender: 'Female',
						faction: 'Horde',
						character_extended: null,
						character_media: null
					}
				],
				character_sync_state: [{ character_id: 'character-1' }, { character_id: 'character-1' }]
			});

			const result = await (await load(request)).warband;
			expect(result.accountCount).toBe(2);
			expect(result.unavailableDetailsCount).toBe(1);
			expect(result.characters.map(({ name }) => name)).toEqual(['Thrall', 'Alt']);
			expect(await result.characters[0].extra).toEqual({ spec: 'Enhancement', guild: 'Horde' });
			expect(await result.characters[0].media).toEqual({
				main: 'main',
				avatar: 'avatar',
				inset: 'inset'
			});
			expect(await result.characters[1].extra).toEqual({ spec: undefined, guild: undefined });
			expect(await result.characters[1].media).toEqual({ main: '', avatar: '', inset: '' });

			const roster = requests.find(({ table }) => table === 'characters')!;
			expect(roster.role).toBe('user');
			expect(roster.url.searchParams.get('select')).toContain(
				'character_extended(active_spec,guilds(name))'
			);
			expect(roster.url.searchParams.get('select')).toContain(
				'character_media(avatar,inset,main_raw)'
			);
			expect(roster.url.searchParams.get('public_profile_id')).toBe('eq.profile-1');
			expect(roster.url.searchParams.get('order')).toBe('level.desc');
			const errors = requests.find(({ table }) => table === 'character_sync_state')!;
			expect(errors.role).toBe('admin');
			expect(errors.url.searchParams.get('character_id')).toBe('in.(character-1,character-2)');
			expect(errors.url.searchParams.get('resource')).toBe(
				'in.(profile,protected,media,professions)'
			);
			expect(errors.url.searchParams.get('last_error')).toBe('not.is.null');
			expect(requests).toHaveLength(4);
		});

		it('returns an empty roster when no characters or sync state exist', async () => {
			const { request } = setup({
				profiles: { public_id: 'profile-1' },
				user_sync_state: null,
				characters: [],
				character_sync_state: []
			});
			expect(await (await load(request)).warband).toEqual({
				characters: [],
				accountCount: null,
				lastSuccessfulSyncAt: null,
				syncError: null,
				unavailableDetailsCount: 0
			});
		});

		it('loads only the signed-in user’s Forever roster using the saved selection', async () => {
			const { request, requests } = setup({
				profiles: { public_id: 'profile-1' },
				user_sync_state: { account_count: 1, last_successful_sync_at: '2026-12-05T00:00:00Z' },
				characters: [
					{
						id: 'forever-uuid',
						blizzard_character_id: 123,
						name: 'Example',
						surname: 'Surname',
						ruleset_name: 'Normal',
						realm: null,
						class: 'Mage',
						race: 'Orc',
						level: 10,
						gender: 'Male',
						faction: 'Horde',
						character_extended: null,
						character_media: null
					}
				],
				character_sync_state: []
			});
			vi.mocked(request.cookies.get).mockReturnValue('forever');
			const result = await (await load(request)).warband;
			expect(result.characters[0]).toMatchObject({
				id: 'forever-uuid',
				name: 'Example Surname',
				realm: 'Normal'
			});
			const roster = requests.find(({ table }) => table === 'characters')!;
			expect(roster.role).toBe('admin');
			expect(roster.url.searchParams.get('public_profile_id')).toBe('eq.profile-1');
			expect(roster.url.searchParams.get('product')).toBe('eq.forever');
			expect(
				requests.find(({ table }) => table === 'user_sync_state')!.url.searchParams.get('resource')
			).toBe('eq.account-profile:forever:us');
		});

		it.each(['user_sync_state', 'characters', 'character_sync_state'])(
			'surfaces a failure querying %s',
			async (table) => {
				const { request } = setup(
					{
						profiles: { public_id: 'profile-1' },
						user_sync_state: null,
						characters: [{ id: 'character-1' }],
						character_sync_state: []
					},
					table
				);
				await expect((await load(request)).warband).rejects.toMatchObject({
					message: 'Query failed'
				});
			}
		);

		it('returns before the roster query finishes', async () => {
			let release!: () => void;
			const gate = new Promise<void>((resolve) => (release = resolve));
			const { request } = setup(
				{
					profiles: { public_id: 'profile-1' },
					user_sync_state: null,
					characters: [],
					character_sync_state: []
				},
				undefined,
				gate
			);

			const { warband } = await load(request);
			let finished = false;
			void warband.then(() => (finished = true));
			await Promise.resolve();
			expect(finished).toBe(false);
			release();
			await expect(warband).resolves.toMatchObject({ characters: [] });
		});

		it('reports timings without including account identifiers', async () => {
			const log = vi.spyOn(console, 'info').mockImplementation(() => {});
			const { request } = setup({
				profiles: { public_id: 'profile-1' },
				user_sync_state: null,
				characters: [],
				character_sync_state: []
			});

			await (
				await load(request)
			).warband;

			expect(request.setHeaders).toHaveBeenCalledWith({
				'server-timing': expect.stringMatching(
					/^session;dur=\d+(?:\.\d+)?, user;dur=\d+(?:\.\d+)?, profile;dur=\d+(?:\.\d+)?, loader;dur=\d+(?:\.\d+)?$/
				)
			});
			const entries = log.mock.calls.filter(([message]) => message === 'warband_timing');
			expect(entries.map(([, fields]) => fields.stage)).toEqual(
				expect.arrayContaining([
					'session',
					'user',
					'profile',
					'loader_exit',
					'characters',
					'warband_data'
				])
			);
			expect(JSON.stringify(entries)).not.toContain('user-1');
			expect(JSON.stringify(entries)).not.toContain('profile-1');
		});
	});

	it('clears a session without a profile and restarts sign-in', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		mocks.from.mockReturnValue({
			select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) })
		});
		const signOut = vi.fn().mockResolvedValue({ error: null });

		await expect(load(event(signOut))).rejects.toMatchObject({ status: 303, location: '/auth' });
		expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
	});

	it('surfaces profile lookup errors instead of signing out', async () => {
		const error = new Error('Database unavailable');
		mocks.from.mockReturnValue({
			select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error }) }) })
		});
		const signOut = vi.fn();

		await expect(load(event(signOut))).rejects.toBe(error);
		expect(signOut).not.toHaveBeenCalled();
	});

	it('surfaces errors clearing the incomplete session', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		mocks.from.mockReturnValue({
			select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) })
		});
		const error = new Error('Sign-out failed');

		await expect(load(event(vi.fn().mockResolvedValue({ error })))).rejects.toBe(error);
	});
});
