import { core } from 'blizzard.js';
import { api, BATTLE_NET_LOCALE, BATTLE_NET_REGION } from '#lib/blizzard/api.ts';
import { userinfo } from '#lib/blizzard/userinfo.ts';
import { foreverSyncResource } from '#lib/blizzard/product.ts';
import { createSupabaseAdminClient } from '#lib/supabase/admin.ts';
import type { ProductProgress } from '#lib/sync-progress.ts';

function check(result: { error: { message: string } | null }) {
	if (result.error) throw new Error(result.error.message);
}

export async function syncForever(
	token: string,
	userId: string,
	report: (progress: ProductProgress) => void
): Promise<void> {
	const admin = createSupabaseAdminClient();
	const started = new Date().toISOString();
	const state = { user_id: userId, resource: foreverSyncResource(BATTLE_NET_REGION) };
	const blizzardUser = await userinfo(token);
	const { data: profile, error: profileError } = await admin
		.from('profiles')
		.upsert(
			{
				id: userId,
				blizzard_account_id: blizzardUser.sub,
				display_name: blizzardUser.battletag.split('#')[0],
				battle_tag: blizzardUser.battletag,
				locale: BATTLE_NET_LOCALE
			},
			{ onConflict: 'id' }
		)
		.select('public_id')
		.single();
	if (profileError) throw profileError;

	check(
		await admin
			.from('user_sync_state')
			.upsert(
				{ ...state, last_attempt_at: started, last_error: null },
				{ onConflict: 'user_id,resource' }
			)
	);

	let fetchingAccount = false;
	try {
		await api.checkAuth();
		fetchingAccount = true;
		const account = await api.forever.profile(token);
		fetchingAccount = false;
		const characters = account.wow_accounts.flatMap((entry) => entry.characters);
		report({ stage: 'saving', product: 'forever' });
		const rows = characters.map((character) => ({
			user_id: userId,
			public_profile_id: profile.public_id,
			product: 'forever',
			source_namespace: `profile-forever-${BATTLE_NET_REGION}`,
			region: BATTLE_NET_REGION,
			realm_id: null,
			realm: null,
			blizzard_character_id: character.id,
			name: character.name,
			surname: character.surname,
			ruleset_id: character.ruleset?.id ?? null,
			ruleset_name: character.ruleset?.name ?? null,
			class: character.playable_class.name,
			race: character.playable_race.name,
			gender: character.gender.name,
			faction: character.faction.name,
			level: character.level
		}));
		const ids = new Map<number, string>();
		if (rows.length) {
			const { data, error } = await admin
				.from('characters')
				.upsert(rows, {
					onConflict: 'user_id,product,region,realm_id,blizzard_character_id'
				})
				.select('id,blizzard_character_id');
			if (error) throw error;
			for (const row of data) ids.set(Number(row.blizzard_character_id), row.id);
			if (ids.size !== rows.length)
				throw new Error('The database did not return every Forever character.');
		}

		let completed = 0;
		report({ stage: 'processing', product: 'forever', completed, total: characters.length });
		for (const character of characters) {
			const characterId = ids.get(character.id);
			if (!characterId) throw new Error('The database did not return a Forever character ID.');
			const [details, media, professions] = await Promise.all([
				api.forever.character.profile(character),
				api.forever.character.media(character),
				api.forever.character.professions(character)
			]);
			if (details) {
				check(
					await admin.from('character_extended').upsert(
						{
							character_id: characterId,
							active_spec: details.active_spec?.name ?? null,
							guild_name: details.guild?.name ?? null,
							experience: details.experience ?? null,
							achievement_points: details.achievement_points ?? null,
							item_level:
								details.equipped_item_level == null
									? null
									: Math.round(details.equipped_item_level),
							title: details.active_title?.name ?? null,
							last_login_at: details.last_login_timestamp
								? new Date(details.last_login_timestamp).toISOString()
								: null
						},
						{ onConflict: 'character_id' }
					)
				);
			}
			if (media) {
				const asset = (key: string) => media.assets.find((entry) => entry.key === key)?.value ?? '';
				check(
					await admin.from('character_media').upsert(
						{
							character_id: characterId,
							avatar: asset('avatar'),
							inset: asset('inset'),
							main_raw: asset('main-raw')
						},
						{ onConflict: 'character_id' }
					)
				);
			}
			if (professions) {
				check(
					await admin.from('character_professions').upsert(
						{
							character_id: characterId,
							primary_one: professions.primaries?.[0]?.profession.name ?? null,
							primary_two: professions.primaries?.[1]?.profession.name ?? null
						},
						{ onConflict: 'character_id' }
					)
				);
			}
			for (const [resource, value] of [
				['profile', details],
				['media', media],
				['professions', professions]
			] as const) {
				check(
					await admin.from('character_sync_state').upsert(
						{
							character_id: characterId,
							resource,
							last_attempt_at: started,
							...(value
								? { last_successful_sync_at: new Date().toISOString(), last_error: null }
								: {
										last_error: `Blizzard returned 404 for character ${resource}.`
									})
						},
						{ onConflict: 'character_id,resource' }
					)
				);
			}
			report({
				stage: 'processing',
				product: 'forever',
				completed: ++completed,
				total: characters.length
			});
		}
		report({ stage: 'finishing', product: 'forever' });
		check(
			await admin.from('user_sync_state').upsert(
				{
					...state,
					last_attempt_at: started,
					last_successful_sync_at: new Date().toISOString(),
					account_count: account.wow_accounts.length,
					last_error: null
				},
				{ onConflict: 'user_id,resource' }
			)
		);
	} catch (error) {
		const message =
			fetchingAccount && error instanceof core.ResponseError && error.response.status === 404
				? 'Blizzard returned 404 for the Forever account summary; roster availability is unconfirmed.'
				: fetchingAccount && error instanceof core.ResponseError && error.response.status === 401
					? 'Blizzard account authorization expired (401); sign in again.'
					: fetchingAccount && error instanceof core.ResponseError && error.response.status === 403
						? 'Blizzard denied access to the Forever account summary (403).'
						: error instanceof Error
							? error.message
							: 'Forever sync failed.';
		const result = await admin
			.from('user_sync_state')
			.upsert(
				{ ...state, last_attempt_at: started, last_error: message },
				{ onConflict: 'user_id,resource' }
			);
		check(result);
		throw error;
	}
}
