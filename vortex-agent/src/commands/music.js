'use strict';

const comp = require('../core/components');
const music = require('../core/music');
const { cut } = require('../core/helpers');

function footer() {
  return 'Musique';
}

function trackLine(track, index) {
  return `**${index}.** ${cut(track.title, 70)} ${comp.note(`· ${track.duration}${track.requesterId ? ` · <@${track.requesterId}>` : ''}`)}`;
}

const commands = [
  {
    name: 'play',
    category: 'music',
    description: 'Lire une musique ou l’ajouter à la file',
    usage: '+play <titre ou lien>',
    botPerms: ['Connect', 'Speak'],
    async execute(ctx) {
      const query = ctx.args.join(' ').trim();
      if (!query) return ctx.fail('Recherche manquante', `\`${ctx.prefix}play <titre ou lien>\``);

      const voiceChannel = ctx.member.voice?.channel;
      if (!voiceChannel) {
        return ctx.fail('Salon vocal requis', 'Rejoins un salon vocal avant de lancer la musique.');
      }

      const queue = music.getQueue(ctx.guild.id);
      if (queue.connection && queue.voiceChannelId && queue.voiceChannelId !== voiceChannel.id) {
        return ctx.fail('Déjà en vocal', `Je joue déjà dans <#${queue.voiceChannelId}>. Rejoins ce salon ou utilise \`${ctx.prefix}stop\`.`);
      }

      const loading = await ctx.reply(
        comp.panel({
          eyebrow: 'Musique',
          title: 'Recherche',
          description: `Recherche de **${cut(query, 80)}**…`,
          footer: footer(),
        }),
      );

      const track = await music.resolve(query, ctx.author.id).catch(() => null);
      if (!track) {
        if (loading?.edit) {
          await loading
            .edit(
              comp.payload(
                comp.failure('Aucun résultat', `Aucune piste trouvée pour **${cut(query, 80)}**.`),
              ),
            )
            .catch(() => null);
        }
        return null;
      }

      try {
        await music.connect(ctx);
      } catch (error) {
        if (loading?.edit) {
          await loading.edit(comp.payload(comp.failure('Connexion vocale impossible', String(error.message).slice(0, 300)))).catch(() => null);
        }
        return null;
      }

      queue.tracks.push(track);
      const started = await music.start(ctx.client, ctx.guild.id).catch(() => null);

      const panel = started && started.url === track.url
        ? comp.panel({
            eyebrow: 'Musique',
            title: 'Lecture lancée',
            description: `**${cut(track.title, 100)}**`,
            fields: [
              { name: 'Durée', value: track.duration },
              { name: 'Source', value: track.source || 'Audio' },
              { name: 'Demandé par', value: `<@${ctx.author.id}>` },
            ],
            footer: footer(),
          })
        : comp.panel({
            eyebrow: 'Musique',
            title: 'Ajoutée à la file',
            description: `**${cut(track.title, 100)}**`,
            fields: [
              { name: 'Durée', value: track.duration },
              { name: 'Position', value: `${queue.tracks.length}` },
              { name: 'Demandé par', value: `<@${ctx.author.id}>` },
            ],
            footer: footer(),
          });

      if (loading?.edit) await loading.edit(comp.payload(panel)).catch(() => null);
      return null;
    },
  },
  {
    name: 'skip',
    category: 'music',
    description: 'Passer à la piste suivante',
    usage: '+skip',
    async execute(ctx) {
      const queue = music.getQueue(ctx.guild.id);
      if (!queue.current) return ctx.info('Aucune musique', 'Aucune musique ne joue actuellement.');
      const skipped = await music.skip(ctx.client, ctx.guild.id).catch(() => false);
      if (skipped) return ctx.ok('Piste passée', 'La piste suivante démarre.');
      return ctx.info('File vide', 'Aucune piste suivante : la lecture est arrêtée.');
    },
  },
  {
    name: 'stop',
    category: 'music',
    description: 'Arrêter la musique et libérer le salon vocal',
    usage: '+stop',
    async execute(ctx) {
      const stopped = music.stop(ctx.guild.id);
      if (!stopped) return ctx.info('Aucune musique', 'Je ne suis pas en vocal.');
      return ctx.ok('Lecture arrêtée', 'La file est vidée et je quitte le salon vocal.');
    },
  },
  {
    name: 'pause',
    category: 'music',
    description: 'Mettre la musique en pause',
    usage: '+pause',
    async execute(ctx) {
      const paused = music.pause(ctx.guild.id);
      if (!paused) return ctx.info('Aucune musique', 'Aucune musique ne joue actuellement.');
      return ctx.ok('En pause', 'Utilise `+resume` pour reprendre la lecture.');
    },
  },
  {
    name: 'resume',
    category: 'music',
    description: 'Reprendre la musique',
    usage: '+resume',
    async execute(ctx) {
      const resumed = music.resume(ctx.guild.id);
      if (!resumed) return ctx.info('Aucune musique', 'La musique n’est pas en pause.');
      return ctx.ok('Lecture reprise', 'La musique reprend.');
    },
  },
  {
    name: 'queue',
    category: 'music',
    description: 'Afficher la file d’attente',
    usage: '+queue',
    async execute(ctx) {
      const queue = music.getQueue(ctx.guild.id);
      if (!queue.current && !queue.tracks.length) {
        return ctx.info('File vide', 'Aucune musique en cours ni en attente.');
      }

      const upcoming = queue.tracks.slice(0, 10).map((track, index) => trackLine(track, index + 1)).join('\n');
      const loopLabels = { off: 'Désactivée', song: 'Piste en boucle', queue: 'File en boucle' };

      return ctx.reply(
        comp.panel({
          eyebrow: 'Musique',
          title: 'File d’attente',
          fields: [
            {
              name: 'En lecture',
              value: queue.current
                ? `**${cut(queue.current.title, 80)}** ${comp.note(`· ${queue.current.duration}${queue.current.requesterId ? ` · <@${queue.current.requesterId}>` : ''}`)}`
                : 'Aucune',
            },
            { name: 'À suivre', value: upcoming || 'Aucune piste en attente' },
            {
              name: 'Réglages',
              value: `Volume **${queue.volume} %** · Boucle **${loopLabels[queue.loop] ?? queue.loop}** · **${queue.tracks.length}** piste(s) en attente`,
            },
          ],
          footer: footer(),
        }),
      );
    },
  },
  {
    name: 'volume',
    category: 'music',
    description: 'Régler le volume de la musique',
    usage: '+volume [0-200]',
    async execute(ctx) {
      const queue = music.getQueue(ctx.guild.id);
      if (!ctx.args[0]) {
        return ctx.info('Volume', `Volume actuel : **${queue.volume} %**.`, [{ name: 'Changer', value: `\`${ctx.prefix}volume 80\`` }]);
      }
      const value = Number(ctx.args[0]);
      if (!Number.isFinite(value) || value < 0 || value > 200) {
        return ctx.fail('Volume invalide', 'Choisis un nombre entre 0 et 200.');
      }
      const volume = music.setVolume(ctx.guild.id, value);
      return ctx.ok('Volume mis à jour', `Volume réglé sur **${volume} %**.`);
    },
  },
  {
    name: 'loop',
    category: 'music',
    description: 'Régler la répétition de la musique',
    usage: '+loop [off|song|queue]',
    aliases: ['boucle'],
    async execute(ctx) {
      const queue = music.getQueue(ctx.guild.id);
      const labels = { off: 'désactivée', song: 'piste en boucle', queue: 'file en boucle' };
      const arg = (ctx.args[0] || '').toLowerCase();
      if (!arg) {
        return ctx.info('Répétition', `Mode actuel : **${labels[queue.loop] ?? queue.loop}**.`, [
          { name: 'Changer', value: '`+loop off` · `+loop song` · `+loop queue`' },
        ]);
      }
      const map = { off: 'off', non: 'off', song: 'song', piste: 'song', queue: 'queue', file: 'queue' };
      const mode = map[arg];
      if (!mode) return ctx.fail('Mode invalide', 'Utilise `off`, `song` ou `queue`.');
      music.setLoop(ctx.guild.id, mode);
      return ctx.ok('Répétition mise à jour', `Mode : **${labels[mode]}**.`);
    },
  },
  {
    name: 'shuffle',
    category: 'music',
    description: 'Mélanger la file d’attente',
    usage: '+shuffle',
    async execute(ctx) {
      const count = music.shuffle(ctx.guild.id);
      if (!count) return ctx.info('File vide', 'Aucune piste en attente à mélanger.');
      return ctx.ok('File mélangée', `**${count}** piste(s) mélangée(s).`);
    },
  },
];

module.exports = commands;
