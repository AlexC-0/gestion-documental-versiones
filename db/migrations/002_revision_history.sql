ALTER TABLE p13.audit_events DROP CONSTRAINT audit_events_event_check;
ALTER TABLE p13.audit_events ADD CONSTRAINT audit_events_event_check
 CHECK (event IN ('document.created','revision.created','download.authorized','access.denied','download.integrity_error'));

ALTER TABLE p13.idempotency DROP CONSTRAINT idempotency_operation_check;
ALTER TABLE p13.idempotency ADD CONSTRAINT idempotency_operation_check
 CHECK (operation IN ('document.create','revision.create'));

GRANT UPDATE(current_revision_id,updated_at) ON p13.documents TO p13_runtime;
