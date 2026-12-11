'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const { COLORS } = require('../core/constants');

module.exports = {
  name: Events.VoiceStateUpdate ?? 'voiceStateUpdate',
  async execute(client, oldState, newState) {
    if (!newState?.guild) return;
    if (oldState.channelId === newState.channelId) return;

    const member = newState.member ?? oldState.member;
    if (!member) return;

    const config = db.getGuild(newState.guild.id);
    if (!config.logs.channels?.voice && !config.logs.channelId) return;

    let title = 'Vocal';
    let fields;

    if (!oldState.channelId && newState.channelId) {
      title = 'Connexion vocale';
      fields = [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Salon', value: `<#${newState.channelId}>` },
      ];
    } else if (oldState.channelId && !newState.channelId) {
      title = 'Déconnexion vocale';
      fields = [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Salon quitté', value: `<#${oldState.channelId}>` },
      ];
    } else {
      title = 'Changement de salon vocal';
      fields = [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Avant', value: `<#${oldState.channelId}>` },
        { name: 'Après', value: `<#${newState.channelId}>` },
      ];
    }

    await logs
      .emit(newState.guild, config, 'voice', {
        title,
        fields,
        color: COLORS.base,
      })
      .catch(() => null);
  },
};
