import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	userinfo: vi.fn(),
	from: vi.fn()
}));

vi.mock('#lib/blizzard/userinfo.ts', () => ({ userinfo: mocks.userinfo }));
vi.mock('#lib/supabase/admin.ts', () => ({
	createSupabaseAdminClient: () => ({ from: mocks.from })
}));

import { GET } from './+server';

function event(url = 'http://localhost/auth/callback?code=auth-code') {
	return {
		url: new URL(url),
		cookies: { delete: vi.fn() },
		locals: {
			supabase: {
				auth: {
					exchangeCodeForSession: vi.fn().mockResolvedValue({
						data: { session: { provider_token: 'token' }, user: { id: 'user-1' } },
						error: null
					}),
					signOut: vi.fn().mockResolvedValue({ error: null }),
					updateUser: vi.fn().mockResolvedValue({ error: null })
				}
			}
		}
	} as unknown as Parameters<typeof GET>[0];
}

describe('authentication callback sync routing', () => {
	const now = new Date('2026-11-23T01:00:00Z');
	const eq = vi.fn();
	const maybeSingle = vi.fn();

	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(now);
		mocks.userinfo.mockResolvedValue({ sub: 'account-1', battletag: 'User#1234' });
		eq.mockReturnThis();
		mocks.from.mockImplementation((table: string) => {
			if (table === 'profiles') {
				return {
					upsert: () => ({
						select: () => ({
							single: async () => ({ data: { public_id: 'profile-1' }, error: null })
						})
					})
				};
			}
			if (table === 'user_sync_state') {
				return { select: () => ({ eq, maybeSingle }) };
			}
			throw new Error(`Unexpected table: ${table}`);
		});
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.resetAllMocks();
	});

	it.each([
		['a recent sync', '2026-11-23T00:59:59Z', '/warband'],
		['a sync exactly one hour ago', '2026-11-23T00:00:00Z', '/warband'],
		['an older sync', '2026-11-22T23:59:59Z', '/sync'],
		['a future timestamp', '2026-11-23T01:00:01Z', '/sync'],
		['no successful sync', null, '/sync']
	])('routes after %s', async (_description, timestamp, destination) => {
		maybeSingle.mockResolvedValue({
			data: timestamp ? { last_successful_sync_at: timestamp, last_attempt_at: timestamp } : null,
			error: null
		});

		await expect(GET(event())).rejects.toMatchObject({ status: 303, location: destination });
		expect(eq).toHaveBeenCalledWith('user_id', 'user-1');
		expect(eq).toHaveBeenCalledWith('resource', 'account-profile');
	});

	it('syncs when Forever has never been attempted even if Retail is fresh', async () => {
		maybeSingle
			.mockResolvedValueOnce({
				data: { last_successful_sync_at: '2026-11-23T00:59:59Z' },
				error: null
			})
			.mockResolvedValueOnce({ data: null, error: null });
		await expect(GET(event())).rejects.toMatchObject({ status: 303, location: '/sync' });
	});

	it('surfaces errors reading sync state', async () => {
		const error = new Error('Database unavailable');
		maybeSingle.mockResolvedValue({ data: null, error });

		await expect(GET(event())).rejects.toBe(error);
	});

	it('offers a retry when the callback code is missing or expired', async () => {
		const missing = event('http://localhost/auth/callback');
		await expect(GET(missing)).rejects.toMatchObject({
			status: 303,
			location: '/auth?error=oauth_failed'
		});

		const expired = event();
		vi.mocked(expired.locals.supabase.auth.exchangeCodeForSession).mockResolvedValue({
			data: { session: null, user: null },
			error: new Error('expired') as never
		});
		await expect(GET(expired)).rejects.toMatchObject({
			status: 303,
			location: '/auth?error=oauth_failed'
		});
	});

	it('clears incomplete sessions so retry can start a fresh sign-in', async () => {
		const request = event();
		vi.mocked(request.locals.supabase.auth.exchangeCodeForSession).mockResolvedValue({
			data: { session: { provider_token: null } as never, user: { id: 'user-1' } as never },
			error: null
		});
		await expect(GET(request)).rejects.toMatchObject({
			status: 303,
			location: '/auth?error=oauth_failed'
		});
		expect(request.locals.supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
	});
});
