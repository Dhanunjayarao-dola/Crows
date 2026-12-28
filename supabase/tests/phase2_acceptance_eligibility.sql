select jsonb_build_object(
 'active_creators',(select count(*) from public.creator_profiles c join public.profiles p on p.id=c.user_id where p.account_status='active'),
 'public_creators',(select count(*) from public.creator_profiles c join public.profiles p on p.id=c.user_id where p.account_status='active' and c.preparation_mode='public'),
 'active_accounts',(select count(*) from public.profiles where account_status='active')) as eligibility;
