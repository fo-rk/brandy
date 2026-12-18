import { useCallback, useReducer } from 'react';
import type { Doc } from '../types';

interface HistoryState {
  past: Doc[];
  present: Doc;
  future: Doc[];
  lastKey: string | null;
  lastAt: number;
}

type Action =
  | { type: 'apply'; updater: (doc: Doc) => Doc; key?: string; at: number }
  | { type: 'transient'; updater: (doc: Doc) => Doc }
  | { type: 'commit'; before: Doc }
  | { type: 'replace'; doc: Doc }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; doc: Doc };

const LIMIT = 60;
const COALESCE_MS = 1200;

function pushPast(past: Doc[], doc: Doc): Doc[] {
  return [...past, doc].slice(-LIMIT);
}

function reducer(state: HistoryState, action: Action): HistoryState {
  switch (action.type) {
    case 'apply': {
      const next = action.updater(state.present);
      if (next === state.present) return state;
      const coalesce =
        !!action.key && state.lastKey === action.key && action.at - state.lastAt < COALESCE_MS && state.past.length > 0;
      return {
        past: coalesce ? state.past : pushPast(state.past, state.present),
        present: next,
        future: [],
        lastKey: action.key ?? null,
        lastAt: action.at,
      };
    }
    case 'transient': {
      const next = action.updater(state.present);
      if (next === state.present) return state;
      return { ...state, present: next, lastKey: null };
    }
    case 'commit': {
      if (action.before === state.present) return state;
      if (JSON.stringify(action.before) === JSON.stringify(state.present)) return state;
      return {
        past: pushPast(state.past, action.before),
        present: state.present,
        future: [],
        lastKey: null,
        lastAt: 0,
      };
    }
    case 'replace': {
      // Structural studio changes (grid, formats, palette rules) reset history.
      if (action.doc === state.present) return state;
      return { past: [], present: action.doc, future: [], lastKey: null, lastAt: 0 };
    }
    case 'undo': {
      if (!state.past.length) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future].slice(0, LIMIT),
        lastKey: null,
        lastAt: 0,
      };
    }
    case 'redo': {
      if (!state.future.length) return state;
      const next = state.future[0];
      return {
        past: pushPast(state.past, state.present),
        present: next,
        future: state.future.slice(1),
        lastKey: null,
        lastAt: 0,
      };
    }
    case 'reset': {
      if (action.doc === state.present) return state;
      return {
        past: pushPast(state.past, state.present),
        present: action.doc,
        future: [],
        lastKey: null,
        lastAt: 0,
      };
    }
    default:
      return state;
  }
}

export function useHistoryDoc(initialDoc: Doc) {
  const [state, dispatch] = useReducer(reducer, initialDoc, (doc) => ({
    past: [],
    present: doc,
    future: [],
    lastKey: null,
    lastAt: 0,
  }));

  const apply = useCallback((updater: (doc: Doc) => Doc, key?: string) => {
    dispatch({ type: 'apply', updater, key, at: Date.now() });
  }, []);

  const transient = useCallback((updater: (doc: Doc) => Doc) => {
    dispatch({ type: 'transient', updater });
  }, []);

  const commit = useCallback((before: Doc) => {
    dispatch({ type: 'commit', before });
  }, []);

  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  const reset = useCallback((doc: Doc) => dispatch({ type: 'reset', doc }), []);
  const replace = useCallback((doc: Doc) => dispatch({ type: 'replace', doc }), []);

  return {
    doc: state.present,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    apply,
    transient,
    commit,
    undo,
    redo,
    reset,
    replace,
  };
}
