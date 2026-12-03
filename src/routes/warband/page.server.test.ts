import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('#lib/supabase/admin.ts', () => ({
	createSupabaseAdminClient: () => ({ from: mocks.from })
}));

import { load } from './+page.server';

function event(signOut: ReturnType<typeof vi.fn>) {
	return {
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

describe('warband profile recovery', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.resetAllMocks();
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
