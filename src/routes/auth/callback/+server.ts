import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { userinfo } from '#lib/blizzard/userinfo.ts';
import { createSupabaseAdminClient } from '#lib/supabase/admin.ts';

export const GET: RequestHandler = async ({ locals, url, cookies }) => {
	if (url.searchParams.has('error')) {
		throw redirect(303, '/auth?error=oauth_failed');
	}

	const code = url.searchParams.get('code');
	if (!code) {
		console.warn('Battle.net sign-in callback did not include an authorization code.');
		throw redirect(303, '/auth?error=oauth_failed');
	}

	const { data, error } = await locals.supabase.auth.exchangeCodeForSession(code);
	if (error) {
		console.warn('Battle.net sign-in code exchange failed.', error);
		throw redirect(303, '/auth?error=oauth_failed');
	}

	const session = data.session;
	const user = data.user;
	if (!session || !user || !session.provider_token) {
		console.warn('Battle.net sign-in returned an incomplete session.');
		if (session) {
			const { error: signOutError } = await locals.supabase.auth.signOut({ scope: 'local' });
			if (signOutError) throw signOutError;
		}
		throw redirect(303, '/auth?error=oauth_failed');
	}

	const blizzardUser = await userinfo(session.provider_token);
	const displayName = blizzardUser.battletag.split('#')[0];
	const admin = createSupabaseAdminClient();
	const { data: profile, error: profileError } = await admin
		.from('profiles')
		.upsert(
			{
				id: user.id,
				blizzard_account_id: blizzardUser.sub,
				display_name: displayName,
				battle_tag: blizzardUser.battletag,
				locale: 'en_US',
				last_login_at: new Date().toISOString()
			},
			{ onConflict: 'id' }
		)
		.select('public_id')
		.single();
	if (profileError) throw profileError;

	const { error: metadataError } = await locals.supabase.auth.updateUser({
		data: {
			battletag: blizzardUser.battletag,
			display_name: displayName,
			public_profile_id: profile.public_id
		}
	});
	if (metadataError) throw metadataError;

	cookies.delete('token', { path: '/' });
	cookies.delete('id_token', { path: '/' });

	throw redirect(303, '/warband');
};
