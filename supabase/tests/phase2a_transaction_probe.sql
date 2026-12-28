-- Read-only probe for multi-statement SQL submission. No database changes.
begin read only;
select current_user as database_role, session_user as session_role,
  current_setting('transaction_read_only') as read_only;
rollback;
