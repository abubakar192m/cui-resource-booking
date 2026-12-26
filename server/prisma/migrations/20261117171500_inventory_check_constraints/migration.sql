-- Inventory invariants enforced by the database itself (Prisma cannot model CHECK constraints).
ALTER TABLE "Equipment" ADD CONSTRAINT equipment_total_nonneg CHECK ("totalQuantity" >= 0);
ALTER TABLE "Equipment" ADD CONSTRAINT equipment_avail_range CHECK ("availableQuantity" >= 0 AND "availableQuantity" <= "totalQuantity");
ALTER TABLE "Loan" ADD CONSTRAINT loan_qty_pos CHECK ("quantity" > 0);
ALTER TABLE "Loan" ADD CONSTRAINT loan_dates CHECK ("endDate" > "startDate");
