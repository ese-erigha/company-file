-- The ticker XOM points at a holding company with no 10-K.
-- EXXON MOBIL CORP, CIK 0000034088, files the 10-K, the 10-Q, and the annual report PDF.

UPDATE company
SET legal_name = 'EXXON MOBIL CORP',
    cik = '0000034088',
    status = 'pending',
    failure_reason = '',
    updated_at = 1733500004000
WHERE id = 'exxon-mobil';
