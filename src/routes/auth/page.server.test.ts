import { describe, expect, it, vi } from 'vitest';
import { load } from './+page.server';

describe('sign-in start', () => {
	it('shows a retryable error when the OAuth provider cannot be reached', async () => {
		const signInWithOAuth = vi.fn().mockResolvedValue({
			data: { url: null },
			error: new Error('Provider unavailable')
		});
		const request = {
			url: new URL('http://localhost/auth'),
			locals: {
				supabase: {
					auth: {
						getSession: async () => ({ data: { session: null }, error: null }),
						signInWithOAuth
					}
				}
			}
		} as unknown as Parameters<typeof load>[0];

		expect(await load(request)).toEqual({
			error: 'We could not connect to Battle.net. Please try again.'
		});
		expect(signInWithOAuth).toHaveBeenCalledOnce();
	});
});
