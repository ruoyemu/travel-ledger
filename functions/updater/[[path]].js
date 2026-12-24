import { handleUpdaterRequest } from '../../cloudflare-updater/handler.js';

export async function onRequest(context) {
  return handleUpdaterRequest(context.request, context.env, { basePrefix: '/updater' });
}
