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

describe('authentication callback', () => {
	const now = new Date('2026-11-23T01:00:00Z');

	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(now);
		mocks.userinfo.mockResolvedValue({ sub: 'account-1', battletag: 'User#1234' });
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
			throw new Error(`Unexpected table: ${table}`);
		});
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.resetAllMocks();
	});

	it('redirects to the saved warband without checking or starting a sync', async () => {
		const request = event();
		await expect(GET(request)).rejects.toMatchObject({ status: 303, location: '/warband' });
		expect(mocks.from).toHaveBeenCalledTimes(1);
		expect(mocks.from).toHaveBeenCalledWith('profiles');
		expect(request.locals.supabase.auth.updateUser).toHaveBeenCalledWith({
			data: {
				battletag: 'User#1234',
				display_name: 'User',
				public_profile_id: 'profile-1'
			}
		});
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
