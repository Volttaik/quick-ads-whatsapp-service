import { config } from './src/config.js';
import { logger } from './src/logger.js';
import { ConnectionManager } from './src/connection/manager.js';
import { MainAppClient } from './src/api/client.js';
import { AudienceRegistry } from './src/audience/registry.js';
import { InboundHandler } from './src/inbound/handler.js';
import { MessageSender } from './src/distribution/sender.js';
import { SubmissionProcessor } from './src/submissions/processor.js';
import { createOwnerServer } from './src/owner/server.js';

async function main() {
  logger.info({ port: config.port, dataDir: config.dataDir }, 'starting Quick Ads WhatsApp service');

  const connection = new ConnectionManager();
  await connection.start();

  const client = new MainAppClient();
  const audience = new AudienceRegistry(client);
  const processor = new SubmissionProcessor({
    client,
    connection,
    sender: new MessageSender(connection),
    audience,
  });
  processor.start();

  const inbound = new InboundHandler({
    connection,
    audience,
    client,
    sender: new MessageSender(connection),
  });
  inbound.start();

  // Groups are discovered from the account's existing memberships. New groups
  // are stored unauthorized; only the owner can allow promotional posts, and
  // explicit DISTRIBUTION_GROUPS entries are treated as owner authorization.
  let syncingGroups = false;
  const syncGroups = async () => {
    if (syncingGroups || !connection.isConnected()) return;
    syncingGroups = true;
    try {
      const groups = await connection.listParticipatingGroups();
      const configured = new Set(
        config.distribution.groups.map((value) => (value.includes('@') ? value : `${value}@g.us`)),
      );
      await audience.syncGroups(
        groups.map((group) => ({
          ...group,
          authorized: configured.has(group.whatsappGroupId),
          // Explicit owner configuration overrides group permissions. For all
          // other groups the website applies Auto Approve only when
          // WhatsApp's permissions actually allow the bot to post.
          allowsPromotions: configured.has(group.whatsappGroupId)
            ? true
            : group.allowsPromotions === true,
        })),
      );
      logger.info({ groups: groups.length, authorized: configured.size }, 'group directory synced');
    } catch (error) {
      logger.warn({ error: error?.message || String(error) }, 'group directory sync failed');
    } finally {
      syncingGroups = false;
    }
  };
  // A group addition/removal triggers an immediate sync so Auto Approve can
  // act when the account is invited, without waiting for the periodic timer.
  connection.onGroupsChanged(() => void syncGroups());
  void syncGroups();
  const groupTimer = setInterval(() => void syncGroups(), config.groupSyncIntervalMs);
  groupTimer.unref?.();

  const server = createOwnerServer({ connection, processor, client, audience });
  server.listen(config.port, '0.0.0.0', () => {
    logger.info({ port: config.port }, 'owner console and health endpoint listening');
  });

  let closing = false;
  const shutdown = async (signal) => {
    if (closing) return;
    closing = true;
    logger.info({ signal }, 'shutting down');
    processor.stop();
    inbound.stop();
    clearInterval(groupTimer);
    server.close();
    await connection.stop();
    setTimeout(() => process.exit(0), 1000).unref();
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (error) => {
    logger.error({ error: error?.message || String(error) }, 'unhandled promise rejection');
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ error: error.message, stack: error.stack }, 'uncaught exception');
    process.exit(1);
  });
}

main().catch((error) => {
  logger.fatal({ error: error.message, stack: error.stack }, 'service failed to start');
  process.exit(1);
});
