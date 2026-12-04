UPDATE "reservations"
SET "payment_method" = 'CASH'
WHERE "payment_method" = 'CARD' OR "payment_method" = 'BANK_TRANSFER';