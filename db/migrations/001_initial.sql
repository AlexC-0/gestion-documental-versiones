CREATE SCHEMA p13 AUTHORIZATION p13_owner;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE TABLE p13.project_identity (project text PRIMARY KEY CHECK (project = 'p13-documentos'));
INSERT INTO p13.project_identity VALUES ('p13-documentos');
CREATE TABLE p13.users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), username text NOT NULL UNIQUE,
 password_hash text NOT NULL, active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE p13.sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES p13.users(id),
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE p13.documents (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES p13.users(id),
 title text NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
 description text NOT NULL DEFAULT '' CHECK (length(description) <= 2000),
 tags text[] NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 current_revision_id uuid NOT NULL
);
CREATE TABLE p13.revisions (
 id uuid PRIMARY KEY, document_id uuid NOT NULL REFERENCES p13.documents(id),
 number integer NOT NULL CHECK (number > 0),
 content bytea NOT NULL, filename text NOT NULL CHECK (length(filename) BETWEEN 1 AND 180),
 mime text NOT NULL CHECK (mime IN ('application/pdf','text/plain','image/png','image/jpeg')),
 size integer NOT NULL CHECK (size BETWEEN 1 AND 10485760 AND size = octet_length(content)),
 sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
 author_id uuid NOT NULL REFERENCES p13.users(id), created_at timestamptz NOT NULL DEFAULT now(),
 reason text NOT NULL CHECK (length(reason) BETWEEN 1 AND 500),
 UNIQUE(document_id, number), UNIQUE(document_id, id)
);
ALTER TABLE p13.documents ADD CONSTRAINT current_revision_same_document
 FOREIGN KEY(id,current_revision_id) REFERENCES p13.revisions(document_id,id)
 DEFERRABLE INITIALLY DEFERRED;
CREATE TABLE p13.audit_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid REFERENCES p13.users(id),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 event text NOT NULL CHECK (event IN ('document.created','download.authorized','access.denied','download.integrity_error')),
 document_id uuid, revision_id uuid, correlation_id uuid NOT NULL
);
CREATE TABLE p13.idempotency (
 actor_id uuid NOT NULL REFERENCES p13.users(id), operation text NOT NULL CHECK(operation='document.create'),
 key uuid NOT NULL, fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 document_id uuid NOT NULL REFERENCES p13.documents(id), revision_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(actor_id,operation,key),
 FOREIGN KEY(document_id,revision_id) REFERENCES p13.revisions(document_id,id)
);
CREATE INDEX documents_owner_date ON p13.documents(owner_id,created_at DESC);
CREATE INDEX sessions_expiry ON p13.sessions(expires_at);
CREATE FUNCTION p13.reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable record' USING ERRCODE='55000'; END $$;
CREATE TRIGGER immutable_revisions BEFORE UPDATE OR DELETE ON p13.revisions
 FOR EACH ROW EXECUTE FUNCTION p13.reject_mutation();
CREATE TRIGGER immutable_audit BEFORE UPDATE OR DELETE ON p13.audit_events
 FOR EACH ROW EXECUTE FUNCTION p13.reject_mutation();
REVOKE ALL ON ALL TABLES IN SCHEMA p13 FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p13 FROM PUBLIC;
GRANT CONNECT ON DATABASE CURRENT_DATABASE_PLACEHOLDER TO p13_runtime;
GRANT USAGE ON SCHEMA p13 TO p13_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA p13 TO p13_runtime;
GRANT INSERT,DELETE ON p13.sessions TO p13_runtime;
GRANT INSERT ON p13.documents,p13.revisions,p13.audit_events,p13.idempotency TO p13_runtime;
