-- Précision des positions du livreur (rayon en mètres donné par le navigateur).
-- Un PC sans GPS se situe par son adresse IP, parfois à des dizaines de km :
-- l'app affiche alors « position approximative » (au-delà de 1 km).
alter table public.order_tracking add column accuracy_m integer check (accuracy_m >= 0);
alter table public.driver_profiles add column accuracy_m integer check (accuracy_m >= 0);
grant update (accuracy_m) on public.driver_profiles to authenticated;
