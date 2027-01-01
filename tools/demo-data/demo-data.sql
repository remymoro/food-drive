-- Invented centers, stores and products. Never add a real one here.
INSERT INTO directory.center (id, name) VALUES
  ('demo-north', 'Centre Nord (démo)'),
  ('demo-south', 'Centre Sud (démo)'),
  ('demo-east', 'Centre Est (démo)')
ON CONFLICT DO NOTHING;

INSERT INTO directory.store (id, name, center_id) VALUES
  ('demo-market', 'Marché du Centre (démo)', 'demo-north'),
  ('demo-corner', 'Épicerie des Halles (démo)', 'demo-north'),
  ('demo-plaza', 'Supermarché du Pont (démo)', 'demo-south'),
  ('demo-station', 'Supérette de la Gare (démo)', 'demo-south'),
  ('demo-shop', 'Boutique du Moulin (démo)', 'demo-east')
ON CONFLICT DO NOTHING;

INSERT INTO directory.product_family (id, name) VALUES
  ('demo-canned', 'Conserves (démo)'),
  ('demo-pasta', 'Pâtes (démo)'),
  ('demo-rice', 'Riz (démo)'),
  ('demo-milk', 'Lait (démo)'),
  ('demo-baby', 'Petits pots (démo)')
ON CONFLICT DO NOTHING;

-- The codes of the mock-up of the weighing screen: its sheet of bar codes works here too.
INSERT INTO directory.product (id, code, subfamily, product_family_id) VALUES
  ('demo-spaghetti', 'D000123', 'Spaghettis (démo)', 'demo-pasta'),
  ('demo-long-rice', 'D000214', 'Riz long (démo)', 'demo-rice'),
  ('demo-vegetables', 'D000305', 'Légumes en boîte (démo)', 'demo-canned'),
  ('demo-long-life-milk', 'D000418', 'Lait longue conservation (démo)', 'demo-milk'),
  ('demo-baby-food', 'D000527', 'Petits pots de légumes (démo)', 'demo-baby')
ON CONFLICT DO NOTHING;
