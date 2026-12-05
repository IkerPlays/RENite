-- Update for projects created with v0.2. Run once in the LIVE project.
insert into public.shop_pool (skin_id, price) values
  ('kit', 900), ('volt', 1800)
on conflict (skin_id) do nothing;
