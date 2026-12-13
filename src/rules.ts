import { LADDER_BY_FOOT, SNAKE_BY_HEAD } from './boardData';
import { DiceRollResult, MoveResolution, PlayerState } from './types';

const BONUS_TOTALS = new Set([1, 5, 6, 12]);

export function computeDhayakattaiRoll(
  d1?: 0 | 1 | 2 | 3,
  d2?: 0 | 1 | 2 | 3
): DiceRollResult {
  const die1 = (d1 !== undefined ? d1 : Math.floor(Math.random() * 4)) as 0 | 1 | 2 | 3;
  const die2 = (d2 !== undefined ? d2 : Math.floor(Math.random() * 4)) as 0 | 1 | 2 | 3;
  const raw = die1 + die2;
  const total = raw === 0 ? 12 : raw;
  return {
    die1,
    die2,
    total,
    isBonus: BONUS_TOTALS.has(total),
  };
}

/**
 * Resolve one dhayakattai roll for the active player according to traditional Paramapadham rules:
 * - Entry on 1: coin enters square 1; earlier non-1 rolls are unused (5,6,12 still roll again).
 * - Must land on 122 exactly: overshooting 122 wastes the entire round and returns to turnStartSquare.
 * - 122..132: only 1s advance (1 square each). 5,6,12 give another roll without moving unless
 *   the player already rolled a 1 (or reached 122) this turn, in which case anything other than 1 ends the turn.
 * - Reaching 132 wins/finishes immediately.
 */
export function resolveRoll(player: PlayerState, roll: DiceRollResult): MoveResolution {
  const fromSquare = player.square;

  // Case 1: Coin has not entered the board yet (square === 0)
  if (fromSquare === 0) {
    if (roll.total === 1) {
      return {
        roll,
        enteredBoard: true,
        fromSquare: 0,
        landedSquare: 1,
        finalSquare: 1,
        wastedOvershoot: false,
        snake: null,
        ladder: null,
        grantBonusRoll: true,
        usedRoll: true,
        finishedNow: false,
        message: `${player.config.name} rolled 1 — entered Square 1! Roll again!`,
      };
    }

    const msg = roll.isBonus
      ? `${player.config.name} rolled ${roll.total} — needs 1 to enter. Roll again!`
      : `${player.config.name} rolled ${roll.total} — needs 1 to enter.`;
    return {
      roll,
      enteredBoard: false,
      fromSquare: 0,
      landedSquare: 0,
      finalSquare: 0,
      wastedOvershoot: false,
      snake: null,
      ladder: null,
      grantBonusRoll: roll.isBonus,
      usedRoll: false,
      finishedNow: false,
      message: msg,
    };
  }

  // Case 2: Sacred Final Row (122..131) — only 1s count!
  if (fromSquare >= 122) {
    if (roll.total === 1) {
      const nextSq = fromSquare + 1;
      const finishedNow = nextSq >= 132;
      return {
        roll,
        enteredBoard: false,
        fromSquare,
        landedSquare: nextSq,
        finalSquare: nextSq,
        wastedOvershoot: false,
        snake: null,
        ladder: null,
        grantBonusRoll: !finishedNow,
        usedRoll: true,
        finishedNow,
        message: finishedNow
          ? `${player.config.name} reached 132 — PARAMAPADHAM!`
          : `${player.config.name} rolled 1 — ascends to ${nextSq}! Roll another 1!`,
      };
    }

    // Once you rolled a 1 (or reached 122) this turn, anything other than 1 ends your turn.
    const canKeepRolling = !player.rolledOneInEndgame && roll.isBonus;
    const msg = canKeepRolling
      ? `${player.config.name} rolled ${roll.total} — needs 1 on top row. Roll again!`
      : `${player.config.name} rolled ${roll.total} — needs 1 to advance. Turn ends.`;
    return {
      roll,
      enteredBoard: false,
      fromSquare,
      landedSquare: fromSquare,
      finalSquare: fromSquare,
      wastedOvershoot: false,
      snake: null,
      ladder: null,
      grantBonusRoll: canKeepRolling,
      usedRoll: false,
      finishedNow: false,
      message: msg,
    };
  }

  // Case 3: Standard board (1..121) — must land on 122 exactly!
  const target = fromSquare + roll.total;
  if (target > 122) {
    return {
      roll,
      enteredBoard: false,
      fromSquare,
      landedSquare: fromSquare,
      finalSquare: player.turnStartSquare,
      wastedOvershoot: true,
      snake: null,
      ladder: null,
      grantBonusRoll: false,
      usedRoll: false,
      finishedNow: false,
      message: `${player.config.name} rolled ${roll.total} — overshot 122! Round wasted.`,
    };
  }

  // Exact landing on 122!
  if (target === 122) {
    return {
      roll,
      enteredBoard: false,
      fromSquare,
      landedSquare: 122,
      finalSquare: 122,
      wastedOvershoot: false,
      snake: null,
      ladder: null,
      grantBonusRoll: roll.isBonus,
      usedRoll: true,
      finishedNow: false,
      message: roll.isBonus
        ? `${player.config.name} reached 122! Roll a 1 to keep climbing!`
        : `${player.config.name} reached Square 122!`,
    };
  }

  // Check Snake or Ladder on landed square
  const snake = SNAKE_BY_HEAD.get(target) ?? null;
  const ladder = LADDER_BY_FOOT.get(target) ?? null;
  const finalSquare = snake ? snake.tail : ladder ? ladder.top : target;

  let message = `${player.config.name} rolled ${roll.total}`;
  if (snake) {
    message += ` — Swallowed by Snake ${snake.head} → ${snake.tail}!`;
  } else if (ladder) {
    message += ` — Climbed Ladder ${ladder.foot} → ${ladder.top}!`;
  } else {
    message += ` — moved to ${target}.`;
  }
  if (roll.isBonus) {
    message += ' Roll again!';
  }

  return {
    roll,
    enteredBoard: false,
    fromSquare,
    landedSquare: target,
    finalSquare,
    wastedOvershoot: false,
    snake,
    ladder,
    grantBonusRoll: roll.isBonus,
    usedRoll: true,
    finishedNow: false,
    message,
  };
}
