-- Calculators live at /kalkulator. An empty header menu already shows them (the site falls back to channels + Kalkulator).
-- A custom header menu set in CMS Settings gets the item appended once; after that it is edited (or removed) there.
UPDATE menus
   SET items_json = json_insert(items_json, '$[#]', json_object('label', 'Kalkulator', 'url', '/kalkulator'))
 WHERE location = 'header'
   AND json_valid(items_json)
   AND json_array_length(items_json) > 0
   AND items_json NOT LIKE '%"/kalkulator"%';
