/**
 * levels/index.ts — the ordered list of stages. Add a LevelDef here to add a stage.
 */
import type { LevelDef } from './types';
import { level1 } from './level1';
import { level2 } from './level2';

export const LEVELS: LevelDef[] = [level1, level2];
