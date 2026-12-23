-- Rezepte sind für Clients nur noch lesbar.
--
-- Bis hierher durfte jedes angemeldete Konto globale Rezepte anlegen, samt Prüfstempel
-- `allergens_classified_at` und `created_at`. Die App zeigt ein solches Rezept allen
-- Familien als „sicher" und kann es als Allergie-Alternative vorschlagen.
--
-- Die App schreibt keine Rezepte. Schreiben bleibt `service_role` und Migrationen.
--
-- Die Policies fallen mit weg, obwohl der Entzug allein genügt: Ein späteres `grant` für
-- eigene Rezepte machte die alte Insert-Policy sonst still wieder wirksam.

revoke insert, update, delete on public.recipes from authenticated;

drop policy if exists "recipes: insert authenticated" on public.recipes;
drop policy if exists "recipes: update own private" on public.recipes;
drop policy if exists "recipes: delete own private" on public.recipes;
