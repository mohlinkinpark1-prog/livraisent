-- 0025 : catégorie de chaque boutique (pastilles de l'accueil).
-- La boutique la choisit dans ses réglages ; les boutiques existantes reçoivent
-- une catégorie devinée d'après leur nom et leur description (mêmes mots que
-- lib/shop/categories.ts), modifiable ensuite.
alter table public.shops
  add column category text not null default 'autre'
  check (category in ('epicerie', 'boulangerie', 'boucherie', 'fruits-legumes', 'restaurant', 'telephonie', 'beaute', 'autre'));

update public.shops s set category = c.slug
from (
  select id,
    case
      when t ~* '(boulang|pâtiss|patiss|viennois|\mpain\M|مخبز|خبز|حلويات)' then 'boulangerie'
      when t ~* '(bouch|viande|volaille|poulet|جزار|لحم|دجاج)' then 'boucherie'
      when t ~* '(fruit|légume|legume|primeur|خضر|فواكه)' then 'fruits-legumes'
      when t ~* '(restau|pizz|fast.?food|snack|sandwich|grill|traiteur|cuisine|مطعم|بيتزا)' then 'restaurant'
      when t ~* '(phone|téléphon|telephon|mobile|smartphone|chargeur|accessoire|informatique|هاتف|هواتف)' then 'telephonie'
      when t ~* '(beaut|cosmét|cosmet|parfum|para.?pharma|pharma|coiff|صيدلية|عطور|تجميل)' then 'beaute'
      when t ~* '(épic|epic|supérette|superette|alimentation|supermarch|marché|market|بقالة|مواد غذائية)' then 'epicerie'
      else 'autre'
    end as slug
  from (select id, name || ' ' || coalesce(description, '') as t from public.shops) x
) c
where c.id = s.id;

create index shops_category_idx on public.shops (category) where is_active and is_open;

-- la boutique change sa catégorie elle-même, comme son nom ou son adresse
grant update (category) on public.shops to authenticated;
