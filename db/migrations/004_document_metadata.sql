CREATE TABLE p13.document_metadata_versions (
 document_id uuid PRIMARY KEY REFERENCES p13.documents(id),
 version integer NOT NULL CHECK (version > 0)
);
CREATE TABLE p13.metadata_receipts (
 actor_id uuid NOT NULL REFERENCES p13.users(id), key uuid NOT NULL,
 fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
 document_id uuid NOT NULL REFERENCES p13.documents(id),
 metadata_version integer NOT NULL CHECK (metadata_version > 0),
 metadata jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,key)
);
CREATE TABLE p13.metadata_audit_details (
 event_id uuid PRIMARY KEY REFERENCES p13.audit_events(id),
 version integer NOT NULL CHECK (version > 0),
 previous jsonb NOT NULL, current jsonb NOT NULL
);
ALTER TABLE p13.audit_events DROP CONSTRAINT audit_events_event_check;
ALTER TABLE p13.audit_events ADD CONSTRAINT audit_events_event_check CHECK
 (event IN ('document.created','revision.created','download.authorized','access.denied','download.integrity_error',
 'access.granted','access.changed','access.revoked','metadata.updated'));
CREATE TRIGGER immutable_metadata_receipts BEFORE UPDATE OR DELETE ON p13.metadata_receipts
 FOR EACH ROW EXECUTE FUNCTION p13.reject_mutation();
CREATE TRIGGER immutable_metadata_audit BEFORE UPDATE OR DELETE ON p13.metadata_audit_details
 FOR EACH ROW EXECUTE FUNCTION p13.reject_mutation();
CREATE INDEX audit_document_date ON p13.audit_events(document_id,occurred_at DESC,id DESC);
REVOKE ALL ON p13.document_metadata_versions,p13.metadata_receipts,p13.metadata_audit_details FROM PUBLIC;
GRANT SELECT,INSERT ON p13.document_metadata_versions,p13.metadata_receipts,p13.metadata_audit_details TO p13_runtime;
GRANT UPDATE(version) ON p13.document_metadata_versions TO p13_runtime;
GRANT UPDATE(title,description,tags) ON p13.documents TO p13_runtime;
