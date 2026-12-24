import { handleUpdaterRequest } from './handler.js';

export default {
  async fetch(request, env) {
    return handleUpdaterRequest(request, env, { basePrefix: '' });
  },
};
