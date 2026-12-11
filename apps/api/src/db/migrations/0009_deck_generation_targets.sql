ALTER TABLE cards
  ADD COLUMN target_deck_id uuid,
  ADD CONSTRAINT cards_target_deck_fk
    FOREIGN KEY (target_deck_id, user_id)
    REFERENCES decks (id, user_id)
    ON DELETE SET NULL (target_deck_id),
  ADD CONSTRAINT cards_target_deck_drafts_only
    CHECK (target_deck_id IS NULL OR status = 'draft');

CREATE INDEX cards_user_target_deck_idx
  ON cards (user_id, target_deck_id)
  WHERE target_deck_id IS NOT NULL;
