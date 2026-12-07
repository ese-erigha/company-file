-- Keyword index on chunk text. A fact has no row here.
-- Filter a query by company id and file type on the chunk table.

CREATE VIRTUAL TABLE chunk_fts USING fts5(
  chunk_id UNINDEXED,
  company_id UNINDEXED,
  file_type UNINDEXED,
  text,
  tokenize = 'unicode61'
);

CREATE TRIGGER chunk_ai AFTER INSERT ON chunk BEGIN
  INSERT INTO chunk_fts(chunk_id, company_id, file_type, text)
  VALUES (new.id, new.company_id, new.file_type, new.text);
END;

CREATE TRIGGER chunk_ad AFTER DELETE ON chunk BEGIN
  DELETE FROM chunk_fts WHERE chunk_id = old.id;
END;

CREATE TRIGGER chunk_au AFTER UPDATE OF text ON chunk BEGIN
  DELETE FROM chunk_fts WHERE chunk_id = old.id;
  INSERT INTO chunk_fts(chunk_id, company_id, file_type, text)
  VALUES (new.id, new.company_id, new.file_type, new.text);
END;

INSERT INTO chunk_fts(chunk_id, company_id, file_type, text)
SELECT id, company_id, file_type, text FROM chunk;
