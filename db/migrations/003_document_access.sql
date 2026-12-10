CREATE TABLE p13.document_access (
 document_id uuid NOT NULL REFERENCES p13.documents(id),
 recipient_id uuid NOT NULL REFERENCES p13.users(id),
 permission text NOT NULL CHECK (permission IN ('reader','editor')),
 granted_by uuid NOT NULL REFERENCES p13.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(document_id,recipient_id)
);
CREATE INDEX document_access_recipient ON p13.document_access(recipient_id,document_id);
CREATE FUNCTION p13.validate_document_access() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner uuid;
BEGIN
 SELECT owner_id INTO owner FROM p13.documents WHERE id=NEW.document_id;
 IF NEW.recipient_id=owner OR NEW.granted_by IS DISTINCT FROM owner THEN
  RAISE EXCEPTION 'invalid document access owner' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER valid_document_access BEFORE INSERT OR UPDATE ON p13.document_access
 FOR EACH ROW EXECUTE FUNCTION p13.validate_document_access();

ALTER TABLE p13.audit_events DROP CONSTRAINT audit_events_event_check;
ALTER TABLE p13.audit_events ADD CONSTRAINT audit_events_event_check CHECK
 (event IN ('document.created','revision.created','download.authorized','access.denied','download.integrity_error',
 'access.granted','access.changed','access.revoked'));
CREATE TABLE p13.access_audit_details (
 event_id uuid PRIMARY KEY REFERENCES p13.audit_events(id),
 recipient_id uuid NOT NULL REFERENCES p13.users(id),
 previous_permission text CHECK (previous_permission IN ('reader','editor')),
 permission text CHECK (permission IN ('reader','editor')),
 CHECK (previous_permission IS DISTINCT FROM permission)
);
CREATE TRIGGER immutable_access_audit BEFORE UPDATE OR DELETE ON p13.access_audit_details
 FOR EACH ROW EXECUTE FUNCTION p13.reject_mutation();
REVOKE ALL ON p13.document_access,p13.access_audit_details FROM PUBLIC;
REVOKE ALL ON FUNCTION p13.validate_document_access() FROM PUBLIC;
GRANT SELECT,INSERT,DELETE ON p13.document_access TO p13_runtime;
GRANT UPDATE(permission,updated_at) ON p13.document_access TO p13_runtime;
GRANT SELECT,INSERT ON p13.access_audit_details TO p13_runtime;
