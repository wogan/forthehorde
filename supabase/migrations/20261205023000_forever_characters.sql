alter table public.characters
    add column product text not null default 'retail',
    add column source_namespace text,
    add column surname text,
    add column ruleset_id bigint,
    add column ruleset_name text,
    alter column realm_id drop not null,
    alter column realm drop not null;

update public.characters set source_namespace = 'profile-' || region;

alter table public.characters
    add constraint characters_product_identity_key
        unique nulls not distinct (user_id, product, region, realm_id, blizzard_character_id),
    add constraint characters_realm_by_product_check
        check ((product = 'forever' and realm_id is null and realm is null)
            or (product <> 'forever' and realm_id is not null and realm is not null));

create index characters_product_roster_idx
    on public.characters (user_id, product, region, level desc);

grant select (product) on public.characters to anon, authenticated;

alter table public.character_extended
    add column guild_name text,
    alter column experience drop not null,
    alter column achievement_points drop not null,
    alter column item_level drop not null;

-- Existing public access remains limited to Retail. Forever is read by the
-- server after authenticating the owner, not through public table grants.
drop policy "Characters are publicly readable" on public.characters;
create policy "Retail characters are publicly readable"
    on public.characters for select to anon, authenticated using (product = 'retail');

drop policy "Extended character data is publicly readable" on public.character_extended;
create policy "Retail extended character data is publicly readable"
    on public.character_extended for select to anon, authenticated using (
        exists (select 1 from public.characters c where c.id = character_id and c.product = 'retail')
    );

drop policy "Protected character data is publicly readable" on public.character_protected;
create policy "Retail protected character data is publicly readable"
    on public.character_protected for select to anon, authenticated using (
        exists (select 1 from public.characters c where c.id = character_id and c.product = 'retail')
    );

drop policy "Character media is publicly readable" on public.character_media;
create policy "Retail character media is publicly readable"
    on public.character_media for select to anon, authenticated using (
        exists (select 1 from public.characters c where c.id = character_id and c.product = 'retail')
    );

drop policy "Character professions are publicly readable" on public.character_professions;
create policy "Retail character professions are publicly readable"
    on public.character_professions for select to anon, authenticated using (
        exists (select 1 from public.characters c where c.id = character_id and c.product = 'retail')
    );
