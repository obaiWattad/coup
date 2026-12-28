import { ROLES, PLAYER_COLORS, roleAr } from '../shared/roles.js';

export { ROLES, PLAYER_COLORS, roleAr };

export const ACTIONS = {
  income: {
    id: 'income',
    cost: 0,
    claimedRole: null,
    needsTarget: false,
    challengeable: false,
    blockableBy: [],
  },
  foreign_aid: {
    id: 'foreign_aid',
    cost: 0,
    claimedRole: null,
    needsTarget: false,
    challengeable: false,
    blockableBy: ['duke'],
    anyPlayerCanBlock: true,
  },
  coup: {
    id: 'coup',
    cost: 7,
    claimedRole: null,
    needsTarget: true,
    challengeable: false,
    blockableBy: [],
  },
  tax: {
    id: 'tax',
    cost: 0,
    claimedRole: 'duke',
    needsTarget: false,
    challengeable: true,
    blockableBy: [],
  },
  assassinate: {
    id: 'assassinate',
    cost: 3,
    claimedRole: 'assassin',
    needsTarget: true,
    challengeable: true,
    blockableBy: ['contessa'],
    anyPlayerCanBlock: false,
  },
  steal: {
    id: 'steal',
    cost: 0,
    claimedRole: 'captain',
    needsTarget: true,
    challengeable: true,
    blockableBy: ['captain', 'ambassador'],
    anyPlayerCanBlock: false,
  },
  exchange: {
    id: 'exchange',
    cost: 0,
    claimedRole: 'ambassador',
    needsTarget: false,
    challengeable: true,
    blockableBy: [],
  },
};

export const ACTIVE_TIMED_STATES = new Set([
  'TURN_START',
  'AWAITING_ACTION_REACTION',
  'AWAITING_BLOCK_REACTION',
  'AWAITING_LOSE_INFLUENCE',
  'AWAITING_EXCHANGE',
]);

export function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createDeck() {
  const deck = [];
  for (const role of ROLES) {
    for (let i = 0; i < 3; i++) {
      deck.push(role);
    }
  }
  return shuffle(deck);
}
