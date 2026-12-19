'use strict';

const { escapeHtml } = require('../core/helpers');

function renderMessage(message) {
  const attachments = [...message.attachments.values()]
    .map((attachment) => `<a class="attachment" href="${escapeHtml(attachment.url)}">${escapeHtml(attachment.name)}</a>`)
    .join(' ');

  return [
    '<article class="message">',
    `  <header><span class="author">${escapeHtml(message.author.tag)}</span>`,
    `  <time>${escapeHtml(new Date(message.createdTimestamp).toISOString())}</time></header>`,
    `  <div class="content">${escapeHtml(message.content || '(sans texte)')}</div>`,
    attachments ? `  <div class="attachments">${attachments}</div>` : '',
    '</article>',
  ]
    .filter(Boolean)
    .join('\n');
}

async function buildTranscript(channel, limit = 500) {
  const fetched = await channel.messages.fetch({ limit });
  const messages = [...fetched.values()].sort((a, b) => a.createdTimestamp - b.createdTimestamp);

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Transcription - ${escapeHtml(channel.name)}</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; padding: 32px; background: #1e1f22; color: #dbdee1; font-family: "Segoe UI", Arial, sans-serif; }
  h1 { font-size: 22px; margin: 0 0 4px; color: #f2f3f5; }
  .meta { color: #949ba4; font-size: 13px; margin-bottom: 24px; }
  .message { background: #2b2d31; border-radius: 8px; padding: 12px 16px; margin-bottom: 10px; }
  .message header { display: flex; gap: 12px; align-items: baseline; margin-bottom: 6px; }
  .author { color: #5865f2; font-weight: 600; }
  time { color: #949ba4; font-size: 12px; }
  .content { white-space: pre-wrap; word-wrap: break-word; line-height: 1.45; }
  .attachments { margin-top: 8px; font-size: 13px; }
  .attachment { color: #00a8fc; }
  footer { margin-top: 24px; color: #949ba4; font-size: 12px; }
</style>
</head>
<body>
<h1>Transcription - #${escapeHtml(channel.name)}</h1>
<p class="meta">Serveur : ${escapeHtml(channel.guild?.name ?? 'Inconnu')} - ${messages.length} messages exportés</p>
${messages.map(renderMessage).join('\n')}
<footer>Généré par VORTEX AGENT</footer>
</body>
</html>`;

  return {
    html,
    count: messages.length,
    channelName: channel.name,
    fileName: `transcription-${channel.name}-${Date.now()}.html`,
  };
}

module.exports = { buildTranscript };