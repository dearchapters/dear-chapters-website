-- RUN THIS ONCE if you already ran payments.sql before the trial had four editions.
-- It lets the free trial come in four editions too.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.product_files'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%trial%'
  loop
    execute format('alter table public.product_files drop constraint %I', c.conname);
  end loop;
end $$;

delete from public.product_files where product = 'trial' and edition = '';

alter table public.product_files add constraint product_files_edition_required check (edition <> '');

insert into public.product_files (product, edition, kind, file_path, label) values
  ('trial', 'og',         'planner', 'DC_Trial_Signature_2027_Planner.pdf',  'Dear Chapters Trial, Signature Edition'),
  ('trial', 'minimalist', 'planner', 'DC_Trial_Minimalist_2027_Planner.pdf', 'Dear Chapters Trial, Minimalist Edition'),
  ('trial', 'coquette',   'planner', 'DC_Trial_Coquette_2027_Planner.pdf',   'Dear Chapters Trial, Coquette Edition'),
  ('trial', 'luxury',     'planner', 'DC_Trial_Luxury_2027_Planner.pdf',     'Dear Chapters Trial, Luxury Edition')
on conflict (product, edition, kind) do nothing;
