import type { GameMode, ScoreboardEntry, SoldierState } from './types';

export function isTeamMode(mode: GameMode): boolean {
  return mode === 'single_tdm' || mode === 'local_tdm' || mode === 'online_tdm' || mode === 'survival';
}

export function buildScoreboard(soldiers: SoldierState[]): ScoreboardEntry[] {
  return [...soldiers]
    .sort((a, b) => {
      if (b.kills !== a.kills) return b.kills - a.kills;
      if (a.deaths !== b.deaths) return a.deaths - b.deaths;
      return b.score - a.score;
    })
    .map((s) => ({
      id: s.id,
      name: s.name,
      isBot: s.isBot,
      team: s.team,
      kills: s.kills,
      deaths: s.deaths,
      score: s.score,
      outfitColor: s.customization.outfitColor,
    }));
}

export function checkMatchWinner(params: {
  mode: GameMode;
  timeRemaining: number;
  targetKills: number;
  teamScores: [number, number];
  soldiers: SoldierState[];
  wave: number;
}): { matchOver: boolean; winnerText: string } {
  const { mode, timeRemaining, targetKills, teamScores, soldiers, wave } = params;

  if (mode === 'survival') {
    const humans = soldiers.filter((s) => !s.isBot);
    const anyHumanAliveOrRespawning = humans.some((s) => s.alive || s.respawnTimer > 0);
    if (humans.length > 0 && !anyHumanAliveOrRespawning) {
      return {
        matchOver: true,
        winnerText: `Squad Eliminated · Reached Wave ${wave}`,
      };
    }
    return { matchOver: false, winnerText: '' };
  }

  if (isTeamMode(mode)) {
    if (teamScores[0] >= targetKills) {
      return { matchOver: true, winnerText: 'Alpha Squad Wins!' };
    }
    if (teamScores[1] >= targetKills) {
      return { matchOver: true, winnerText: 'Bravo Squad Wins!' };
    }
    if (timeRemaining <= 0) {
      if (teamScores[0] > teamScores[1]) {
        return { matchOver: true, winnerText: 'Alpha Squad Wins!' };
      }
      if (teamScores[1] > teamScores[0]) {
        return { matchOver: true, winnerText: 'Bravo Squad Wins!' };
      }
      return { matchOver: true, winnerText: 'Draw Match!' };
    }
    return { matchOver: false, winnerText: '' };
  }

  // Free-for-all Deathmatch
  let leader: SoldierState | null = null;
  for (const s of soldiers) {
    if (!leader || s.kills > leader.kills || (s.kills === leader.kills && s.score > leader.score)) {
      leader = s;
    }
  }
  if (leader && leader.kills >= targetKills) {
    return { matchOver: true, winnerText: `${leader.name} Wins!` };
  }
  if (timeRemaining <= 0 && leader) {
    return { matchOver: true, winnerText: `${leader.name} Wins!` };
  }
  return { matchOver: false, winnerText: '' };
}

export function getSurvivalWaveBudget(wave: number): {
  botCount: number;
  hpMultiplier: number;
  damageMultiplier: number;
} {
  return {
    botCount: Math.min(8, 2 + wave),
    hpMultiplier: 1 + (wave - 1) * 0.14,
    damageMultiplier: 1 + (wave - 1) * 0.08,
  };
}
