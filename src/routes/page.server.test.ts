import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('#lib/supabase/admin.ts', () => ({
	createSupabaseAdminClient: () => ({ from: mocks.from })
}));

import { load } from './+page.server';

describe('home page sync summary', () => {
	afterEach(() => vi.resetAllMocks());

	it('does not query account data for signed-out visitors', async () => {
		const request = { parent: async () => ({}) } as unknown as Parameters<typeof load>[0];
		expect(await load(request)).toEqual({});
		expect(mocks.from).not.toHaveBeenCalled();
	});

	it.each([
		['retail', 'account-profile'],
		['forever', 'account-profile:forever:us']
	])('loads the selected %s product for the authenticated user', async (product, resource) => {
		const eq = vi.fn().mockReturnThis();
		const maybeSingle = vi.fn().mockResolvedValue({
			data: { last_successful_sync_at: '2026-12-05T00:00:00Z' },
			error: null
		});
		mocks.from.mockReturnValue({ select: () => ({ eq, maybeSingle }) });
		const request = {
			parent: async () => ({ username: 'Player' }),
			cookies: { get: () => product },
			locals: {
				supabase: {
					auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) }
				}
			}
		} as unknown as Parameters<typeof load>[0];

		expect(await load(request)).toEqual({
			product,
			lastSuccessfulSyncAt: '2026-12-05T00:00:00Z'
		});
		expect(eq).toHaveBeenCalledWith('user_id', 'user-1');
		expect(eq).toHaveBeenCalledWith('resource', resource);
	});
});
