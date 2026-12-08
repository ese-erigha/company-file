-- The SEC list names this company ExxonMobil Holdings Corp.

UPDATE company
SET legal_name = 'ExxonMobil Holdings Corp',
    updated_at = 1733500003000
WHERE id = 'exxon-mobil';
