import { VonageClient } from '@vonage/client-sdk';

export function createClient() {
  return new VonageClient();
}

export async function loginClient(client, jwt) {
  await client.createSession(jwt);
}
