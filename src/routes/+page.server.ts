import { DEFAULT_REGION, foreverSyncResource } from '#lib/blizzard/product.ts';
import { createSupabaseAdminClient } from '#lib/supabase/admin.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent, locals, cookies }) => {
	const { username } = await parent();
	if (!username) return {};

	const {
		data: { user },
		error: userError
	} = await locals.supabase.auth.getUser();
	if (userError) throw userError;
	if (!user) return {};

	const product = cookies.get('warband_product') === 'forever' ? 'forever' : 'retail';
	const resource = product === 'forever' ? foreverSyncResource(DEFAULT_REGION) : 'account-profile';
	const { data, error } = await createSupabaseAdminClient()
		.from('user_sync_state')
		.select('last_successful_sync_at')
		.eq('user_id', user.id)
		.eq('resource', resource)
		.maybeSingle();
	if (error) throw error;

	return { product, lastSuccessfulSyncAt: data?.last_successful_sync_at ?? null };
};
