-- CP03: identidades e credenciais de servico (CM, CMC, CMD).
-- Executada pela role de migracao (dona do banco). A role de execucao (cp_app) so le.
-- Nenhuma coluna guarda token em claro: apenas o hash SHA-256 (32 bytes).

CREATE TABLE public.service_identities (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_id  text        NOT NULL,
  service_type text        NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT service_identities_instance_id_key UNIQUE (instance_id),
  CONSTRAINT service_identities_instance_id_format CHECK (instance_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$'),
  -- Somente estes tipos podem se comunicar com o CP. Agent nunca.
  CONSTRAINT service_identities_service_type_check CHECK (service_type IN ('CM', 'CMC', 'CMD'))
);

CREATE TABLE public.service_credentials (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id uuid        NOT NULL REFERENCES public.service_identities (id),
  token_hash  bytea       NOT NULL,
  issued_at   timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz,
  CONSTRAINT service_credentials_token_hash_key UNIQUE (token_hash),
  CONSTRAINT service_credentials_token_hash_length CHECK (octet_length(token_hash) = 32),
  CONSTRAINT service_credentials_expiry_after_issue CHECK (expires_at > issued_at)
);

CREATE INDEX service_credentials_identity_id_idx ON public.service_credentials (identity_id);

-- Principio do menor privilegio: autenticar exige somente leitura.
-- Emitir e revogar sao operacoes locais do operador, feitas pela role de migracao (dona das tabelas).
GRANT SELECT ON public.service_identities, public.service_credentials TO cp_app;
