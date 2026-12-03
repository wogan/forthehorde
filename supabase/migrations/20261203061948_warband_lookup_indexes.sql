create index characters_public_profile_level_idx
    on public.characters (public_profile_id, level desc);

create index character_sync_state_errors_idx
    on public.character_sync_state (character_id, resource)
    where last_error is not null;