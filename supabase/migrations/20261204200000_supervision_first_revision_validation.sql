create or replace function private.eylo_reserve_supervision_revision() returns trigger
language plpgsql security definer set search_path = '' as $$
declare parts text[]; requested integer; reserved integer; manuscript text;
begin
 if new.title not like 'EYLO Supervision · v%' then return new; end if;
 parts := regexp_match(new.title,'^EYLO Supervision · v([1-9][0-9]{0,2}) · (.+)$');
 if parts is null then raise exception 'Invalid supervision revision title' using errcode='22023'; end if;
 requested := parts[1]::integer; manuscript := lower(btrim(parts[2]));
 if requested not between 1 and 100 or length(manuscript) not between 1 and 160 then raise exception 'Invalid supervision revision' using errcode='22023'; end if;

 -- A first revision must be v1. For later versions, update only an existing
 -- counter at exactly the previous version; deletion never frees a number.
 if requested = 1 then
   insert into private.eylo_supervision_revision_counters(author_id,reviewer_id,manuscript_key,last_version)
   values(new.user_id,new.reviewer_id,manuscript,1)
   on conflict(author_id,reviewer_id,manuscript_key) do nothing
   returning last_version into reserved;
 else
   update private.eylo_supervision_revision_counters
   set last_version=requested
   where author_id=new.user_id and reviewer_id=new.reviewer_id and manuscript_key=manuscript
     and last_version+1=requested
   returning last_version into reserved;
 end if;

 if reserved is null then raise exception 'Stale supervision revision: reload before retrying' using errcode='40001'; end if;
 return new;
end $$;

revoke all on function private.eylo_reserve_supervision_revision() from public, anon, authenticated;
