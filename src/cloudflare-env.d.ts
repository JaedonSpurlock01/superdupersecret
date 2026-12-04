// Bindings from cloudflare.config.ts. Declared by hand rather than including
// the generated .cloudflare/types, whose Workers globals retype the DOM's
// fetch/Response for client components too.
declare module "cloudflare:workers" {
  export const env: {
    HYPERDRIVE?: { connectionString: string };
  };
}
