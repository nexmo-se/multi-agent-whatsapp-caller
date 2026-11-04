import { vcr } from '@vonage/vcr-sdk';

// Instance state is shared by every Cloud Runtime replica. Do not replace this
// with a process-local database: VCR debug supplies the same State Provider.
export const state = vcr.getInstanceState();
