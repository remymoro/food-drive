-- Invented centers, stores and products. Never add a real one here.
INSERT INTO directory.center (id, name) VALUES
  ('demo-north', 'Centre Nord (démo)'),
  ('demo-south', 'Centre Sud (démo)'),
  ('demo-east', 'Centre Est (démo)')
ON CONFLICT DO NOTHING;

-- Two stores have the same name, as it happens: only the address tells them apart.
INSERT INTO directory.store (id, name, center_id, street, postal_code, city) VALUES
  ('demo-market', 'Marché du Centre (démo)', 'demo-north', '3 place de la Halle', '00100', 'Ville-Basse'),
  ('demo-corner', 'Épicerie des Halles (démo)', 'demo-north', '18 rue du Four', '00100', 'Ville-Basse'),
  ('demo-corner-uptown', 'Épicerie des Halles (démo)', 'demo-north', '45 rue des Tilleuls', '00200', 'Ville-Haute'),
  ('demo-plaza', 'Supermarché du Pont (démo)', 'demo-south', '12 avenue du Pont', '00300', 'Port-Neuf'),
  ('demo-station', 'Supérette de la Gare (démo)', 'demo-south', '1 place de la Gare', '00300', 'Port-Neuf'),
  ('demo-shop', 'Boutique du Moulin (démo)', 'demo-east', '7 chemin du Moulin', '00400', 'Val-Fleuri')
-- A database loaded before the addresses receives them.
ON CONFLICT (id) DO UPDATE SET
  street = excluded.street, postal_code = excluded.postal_code, city = excluded.city;

INSERT INTO directory.product_family (id, name) VALUES
  ('demo-canned', 'Conserves (démo)'),
  ('demo-pasta', 'Pâtes (démo)'),
  ('demo-rice', 'Riz (démo)'),
  ('demo-milk', 'Lait (démo)'),
  ('demo-baby', 'Petits pots (démo)')
ON CONFLICT DO NOTHING;

-- The codes of the mock-up of the weighing screen: its sheet of bar codes works here too.
INSERT INTO directory.product (id, code, name, product_family_id) VALUES
  ('demo-spaghetti', 'D000123', 'Spaghettis (démo)', 'demo-pasta'),
  ('demo-long-rice', 'D000214', 'Riz long (démo)', 'demo-rice'),
  ('demo-vegetables', 'D000305', 'Légumes en boîte (démo)', 'demo-canned'),
  ('demo-long-life-milk', 'D000418', 'Lait longue conservation (démo)', 'demo-milk'),
  ('demo-baby-food', 'D000527', 'Petits pots de légumes (démo)', 'demo-baby'),
  -- For what nobody can put elsewhere: nothing is added while a food drive runs.
  ('demo-other-canned', 'D000399', 'Autres conserves (démo)', 'demo-canned')
ON CONFLICT DO NOTHING;
