-- A short code for each circle that people can read out or type: 8 characters, no look-alikes
-- (no 0/O, 1/I/L) and no vowels, so it never spells a word. Capitals don't matter. Links keep their own longer code and work as before.
-- Safe to run more than once.

create or replace function public._new_join_code()
returns text language sql volatile set search_path = public, extensions as $$
  -- 28^8, about 380 billion codes. Bytes past 251 are dropped so every character is equally likely.
  select string_agg(substr('BCDFGHJKMNPQRSTVWXYZ23456789', 1 + (b % 28), 1), '')
    from (select get_byte(r.raw, i) b
            from (select extensions.gen_random_bytes(64) raw) r, generate_series(0, 63) i
           where get_byte(r.raw, i) < 252 limit 8) s;
$$;
revoke execute on function public._new_join_code() from public, anon, authenticated;

alter table public.circles add column if not exists join_code text;
update public.circles set join_code = public._new_join_code() where join_code is null;
alter table public.circles alter column join_code set default public._new_join_code();
alter table public.circles alter column join_code set not null;
create unique index if not exists circles_join_code_key on public.circles (join_code);

-- Turns a typed code into the circle's invite link code. Says nothing else about the circle.
create or replace function public.invite_for_join_code(p_code text)
returns text language sql stable security definer set search_path = public as $$
  select invite_code from circles
   where join_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
     and status <> 'archived';
$$;
revoke execute on function public.invite_for_join_code(text) from public;
grant execute on function public.invite_for_join_code(text) to anon, authenticated;
