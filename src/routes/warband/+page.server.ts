import { redirect } from '@sveltejs/kit';
import type { Character } from '#lib/model.ts';
import { createSupabaseAdminClient } from '#lib/supabase/admin.ts';
import type { PageServerLoad } from './$types';

type CharacterRow = {
	id: string;
	blizzard_character_id: number;
	name: string;
	realm: string;
	class: string;
	race: string;
	level: number;
	gender: string;
	faction: string;
	character_extended: { active_spec: string | null; guilds: { name: string } | null } | null;
	character_media: { avatar: string; inset: string; main_raw: string } | null;
};

export const load = (async ({ locals }) => {
	const {
		data: { session },
		error: sessionError
	} = await locals.supabase.auth.getSession();
	if (sessionError) throw sessionError;
	if (!session) throw redirect(303, '/auth');

	const {
		data: { user },
		error: userError
	} = await locals.supabase.auth.getUser();
	if (userError) throw userError;
	if (!user) throw redirect(303, '/auth');

	const admin = createSupabaseAdminClient();
	const { data: profile, error: profileError } = await admin
		.from('profiles')
		.select('public_id')
		.eq('id', user.id)
		.maybeSingle();
	if (profileError) throw profileError;
	if (!profile) {
		console.warn('Authenticated user has no profile; restarting sign-in.');
		const { error } = await locals.supabase.auth.signOut({ scope: 'local' });
		if (error) throw error;
		throw redirect(303, '/auth');
	}
	const warband = loadWarband(locals.supabase, admin, user.id, profile.public_id);
	// Mark early rejections as handled until SvelteKit starts streaming the original promise.
	void warband.catch(() => {});
	return { warband };
}) satisfies PageServerLoad;

async function loadWarband(
	supabase: App.Locals['supabase'],
	admin: ReturnType<typeof createSupabaseAdminClient>,
	userId: string,
	publicProfileId: string
) {
	const [syncResult, charactersResult] = await Promise.all([
		admin
			.from('user_sync_state')
			.select('account_count')
			.eq('user_id', userId)
			.eq('resource', 'account-profile')
			.maybeSingle(),
		supabase
			.from('characters')
			.select(
				'id,blizzard_character_id,name,realm,class,race,level,gender,faction,character_extended(active_spec,guilds(name)),character_media(avatar,inset,main_raw)'
			)
			.eq('public_profile_id', publicProfileId)
			.order('level', { ascending: false })
			.overrideTypes<CharacterRow[], { merge: false }>()
	]);

	const { data: syncState, error: syncError } = syncResult;
	if (syncError) throw syncError;
	const { data: characterRows, error: charactersError } = charactersResult;
	if (charactersError) throw charactersError;
	let unavailableDetailsCount = 0;
	if (characterRows.length > 0) {
		const { data: unavailable, error: detailError } = await admin
			.from('character_sync_state')
			.select('character_id')
			.in(
				'character_id',
				characterRows.map(({ id }) => id)
			)
			.in('resource', ['profile', 'protected', 'media', 'professions'])
			.not('last_error', 'is', null);
		if (detailError) throw detailError;
		unavailableDetailsCount = new Set(unavailable.map((row) => row.character_id)).size;
	}

	const characters: Character[] = characterRows.map((row) => {
		const extended = row.character_extended;
		const media = row.character_media;
		return {
			id: Number(row.blizzard_character_id),
			name: row.name,
			realm: row.realm,
			cls: row.class,
			race: row.race,
			level: row.level,
			gender: row.gender,
			faction: row.faction,
			extra: Promise.resolve({
				spec: extended?.active_spec ?? undefined,
				guild: extended?.guilds?.name ?? undefined
			}),
			media: Promise.resolve({
				main: media?.main_raw ?? '',
				avatar: media?.avatar ?? '',
				inset: media?.inset ?? ''
			})
		};
	});

	return {
		characters,
		accountCount: syncState?.account_count ?? null,
		unavailableDetailsCount
	};
}
