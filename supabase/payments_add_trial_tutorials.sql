insert into public.product_files (product, edition, kind, file_path, label) values
  ('trial', 'og',         'tutorial', 'Tutorial_Signature.pdf',  'Dear Chapters Tutorial, Signature Edition'),
  ('trial', 'minimalist', 'tutorial', 'Tutorial_Minimalist.pdf', 'Dear Chapters Tutorial, Minimalist Edition'),
  ('trial', 'coquette',   'tutorial', 'Tutorial_Coquette.pdf',   'Dear Chapters Tutorial, Coquette Edition'),
  ('trial', 'luxury',     'tutorial', 'Tutorial_Luxury.pdf',     'Dear Chapters Tutorial, Luxury Edition')
on conflict (product, edition, kind) do nothing;
