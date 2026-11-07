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
  //
  // Participant metadata is sent only for groups whose fingerprint changed,
  // keeping routine reconciliation incremental. A full snapshot runs on the
  // first sync, on reconnect and periodically so missed events self-heal.
  let syncingGroups = false;
  const directory = { fingerprints: new Map(), syncs: 0 };
  const syncGroups = async ({ force = false } = {}) => {
    if (syncingGroups || !connection.isConnected()) return;
    syncingGroups = true;
    try {
      const groups = await connection.listParticipatingGroups();
      const currentIds = new Set(groups.map((group) => group.whatsappGroupId));
      const fullSync = force || directory.syncs === 0 || directory.syncs % 6 === 0;
      const configured = new Set(
        config.distribution.groups.map((value) => (value.includes('@') ? value : `${value}@g.us`)),
      );
      const changed = groups.filter(
        (group) => fullSync || directory.fingerprints.get(group.whatsappGroupId) !== group.fingerprint,
      );
      const removedGroupIds = [...directory.fingerprints.keys()].filter(
        (groupId) => !currentIds.has(groupId),
      );
      if (changed.length === 0 && removedGroupIds.length === 0 && !fullSync) {
        directory.syncs += 1;
        return;
      }
      const result = await audience.syncGroups({
        groups: changed.map((group) => ({
          ...group,
          authorized: configured.has(group.whatsappGroupId),
          // Explicit owner configuration overrides group permissions. For all
          // other groups the website applies Auto Approve only when
          // WhatsApp's permissions actually allow the bot to post.
          allowsPromotions: configured.has(group.whatsappGroupId)
            ? true
            : group.allowsPromotions === true,
        })),
        fullSync,
        removedGroupIds,
      });
      for (const group of groups) directory.fingerprints.set(group.whatsappGroupId, group.fingerprint);
      for (const groupId of removedGroupIds) directory.fingerprints.delete(groupId);
      directory.syncs += 1;
      logger.info(
        {
          groups: groups.length,
          changed: changed.length,
          removed: removedGroupIds.length,
          fullSync,
          participants: result?.participantSync?.participants ?? 0,
          memberships: result?.participantSync?.memberships ?? 0,
          authorized: configured.size,
        },
        'group directory synced',
      );
    } catch (error) {
      logger.warn({ error: error?.message || String(error) }, 'group directory sync failed');
    } finally {
      syncingGroups = false;
    }
  };
  // A fresh link or a reconnect always reconciles everything; the in-memory
  // fingerprints are empty after a restart, so the first snapshot is full.
  connection.onConnected(() => void syncGroups({ force: true }));
  // Joins, leaves, metadata changes and participant changes each trigger an
  // immediate incremental sync, without waiting for the periodic timer.
  connection.onGroupsChanged(() => void syncGroups());
  void syncGroups({ force: true });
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
