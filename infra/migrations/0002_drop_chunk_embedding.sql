-- The vector for a chunk lives in Vectorize. This column is not a vector store.

ALTER TABLE chunk DROP COLUMN embedding;
