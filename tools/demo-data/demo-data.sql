-- Invented centers, stores and product families. Never add a real one here.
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
