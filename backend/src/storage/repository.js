import { createId, parseJson } from '../utils.js';

const TABLES = ['customers', 'calls', 'jobs', 'recordings', 'events'];

export function createRepository(state) {
  const get = async (table, key) => parseJson(await state.mapGetValue(table, key));
  const put = (table, key, value) => state.mapSet(table, { [key]: JSON.stringify(value) });
  const remove = (table, key) => state.mapDelete(table, [key]);
  const all = async (table) => {
    const values = await state.mapGetAll(table);
    return Object.entries(values || {})
      .map(([key, raw]) => ({ key, value: parseJson(raw) }))
      .filter((entry) => entry.value !== null);
  };

  return {
    async getCustomer(agentName, number) {
      return get('customers', `${agentName}:${number}`);
    },
    async saveCustomer(customer) {
      await put('customers', `${customer.agentName}:${customer.phoneNumber}`, customer);
      return customer;
    },
    async listCustomers(agentName) {
      const entries = await all('customers');
      return entries
        .filter(({ key }) => key.startsWith(`${agentName}:`))
        .map(({ value }) => value)
        .sort((a, b) => a.phoneNumber.localeCompare(b.phoneNumber));
    },
    async findCustomersByNumber(number) {
      const entries = await all('customers');
      return entries.map(({ value }) => value).filter((customer) => customer.phoneNumber === number);
    },
    async updateCustomerCallStatus(agentName, number, callStatus) {
      const customer = await get('customers', `${agentName}:${number}`);
      if (!customer) return null;
      customer.callStatus = callStatus;
      customer.updatedAt = new Date().toISOString();
      await put('customers', `${agentName}:${number}`, customer);
      return customer;
    },
    async deleteCustomer(agentName, number) {
      return remove('customers', `${agentName}:${number}`);
    },

    async getCall(id) {
      return get('calls', id);
    },
    async findCallByUuid(uuid) {
      if (!uuid) return null;
      const entry = (await all('calls')).find(
        ({ value }) =>
          value.uuid === uuid || value.callUuid === uuid || value.conversationId === uuid
      );
      return entry?.value || null;
    },
    async saveCall(call) {
      await put('calls', call.id, call);
      return call;
    },
    async updateCall(id, updater) {
      const current = await get('calls', id);
      if (!current) return null;
      const next = typeof updater === 'function' ? await updater(current) : { ...current, ...updater };
      await put('calls', id, next);
      return next;
    },
    async listCalls(page = 1, pageSize = 10) {
      const values = (await all('calls'))
        .map(({ value }) => value)
        .sort((a, b) => Date.parse(b.startedAt || 0) - Date.parse(a.startedAt || 0));
      const totalItems = values.length;
      const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
      const safePage = Math.min(Math.max(1, page), totalPages);
      return {
        items: values.slice((safePage - 1) * pageSize, safePage * pageSize),
        page: safePage,
        pageSize,
        totalItems,
        totalPages
      };
    },
    async clearCalls() {
      for (const { key } of await all('calls')) await remove('calls', key);
    },

    async getJob(agentName) {
      return get('jobs', agentName);
    },
    async saveJob(job) {
      await put('jobs', job.agentName, job);
      return job;
    },
    async deleteJob(agentName) {
      return remove('jobs', agentName);
    },

    async getRecording(id) {
      return get('recordings', id);
    },
    async saveRecording(recording) {
      await put('recordings', recording.id, recording);
      return recording;
    },
    async listRecordingsForCall(callId) {
      return (await all('recordings'))
        .map(({ value }) => value)
        .filter((recording) => recording.callId === callId);
    },

    async eventSeen(id) {
      return Boolean(await get('events', id));
    },
    async markEvent(id, value = { id, seenAt: new Date().toISOString() }) {
      await put('events', id, value);
    },

    async clearApplicationData() {
      for (const table of TABLES) {
        for (const { key } of await all(table)) await remove(table, key);
      }
      await state.set('application:clear-epoch', new Date().toISOString());
      return createId('clear');
    }
  };
}
