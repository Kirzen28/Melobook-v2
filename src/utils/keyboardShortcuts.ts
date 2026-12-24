export interface ShortcutDefinition {
  keys: string[];
  label: string;
  description: string;
}

export const STAGE_SHORTCUTS: ShortcutDefinition[] = [
  {
    keys: ['Espace'],
    label: 'Auto-scroll',
    description: 'Démarrer ou mettre en pause le défilement automatique',
  },
  {
    keys: ['+', '-'],
    label: 'Vitesse',
    description: 'Accélérer ou ralentir le défilement automatique',
  },
  {
    keys: ['R', 'Début'],
    label: 'Haut de page',
    description: 'Revenir instantanément au début du chant',
  },
  {
    keys: ['→', 'Pg.Suiv'],
    label: 'Chant suivant',
    description: 'Passer au chant suivant (mode setlist)',
  },
  {
    keys: ['←', 'Pg.Préc'],
    label: 'Chant précédent',
    description: 'Revenir au chant précédent (mode setlist)',
  },
  {
    keys: ['M'],
    label: 'Accords',
    description: 'Afficher ou masquer les accords',
  },
  {
    keys: ['F'],
    label: 'Plein écran',
    description: 'Basculer le mode plein écran sur scène',
  },
  {
    keys: ['?'],
    label: 'Aide-mémoire',
    description: 'Afficher ou fermer cette fenêtre de raccourcis',
  },
  {
    keys: ['Shift+M', 'Alt+M'],
    label: 'Métronome',
    description: 'Ouvrir ou fermer le métronome',
  },
  {
    keys: ['Shift+P', 'Alt+P'],
    label: 'Piano',
    description: 'Ouvrir ou fermer le piano',
  },
  {
    keys: ['Shift+T', 'Alt+T'],
    label: 'Accordeur',
    description: 'Ouvrir ou fermer l’accordeur',
  },
];

export const EDITOR_SHORTCUTS: ShortcutDefinition[] = [
  {
    keys: ['Ctrl+S', 'Cmd+S'],
    label: 'Enregistrer',
    description: 'Enregistrer immédiatement le chant en cours',
  },
  {
    keys: ['Ctrl+Z', 'Cmd+Z'],
    label: 'Annuler',
    description: 'Annuler la dernière modification de section',
  },
];

export const PRESENTATION_SHORTCUTS: ShortcutDefinition[] = [
  {
    keys: ['→', 'Espace', 'Pg.Suiv'],
    label: 'Diapo suivante',
    description: 'Avancer à la diapositive suivante',
  },
  {
    keys: ['←', 'Pg.Préc'],
    label: 'Diapo précédente',
    description: 'Revenir à la diapositive précédente',
  },
  {
    keys: ['R'],
    label: 'Refrain (Pupitre)',
    description: 'Aller au Refrain (cycle entre chaque refrain à chaque appui)',
  },
  {
    keys: ['P'],
    label: 'Pont (Pupitre)',
    description: 'Aller au Pont (cycle entre chaque pont à chaque appui)',
  },
  {
    keys: ['V'],
    label: 'Couplet (Pupitre)',
    description: 'Aller au Couplet (cycle entre chaque couplet à chaque appui)',
  },
  {
    keys: ['1', '…', '9'],
    label: 'Diapo directe (Pupitre)',
    description: 'Sauter directement aux diapositives #1 à #9 du chant actif',
  },
  {
    keys: ['B'],
    label: 'Écran noir',
    description: 'Activer ou désactiver le blackout (écran noir)',
  },
  {
    keys: ['C'],
    label: 'Fond seul',
    description: 'Masquer les paroles/versets tout en gardant le fond',
  },
  {
    keys: ['G'],
    label: 'Figer l’écran',
    description: 'Geler la sortie salle pour préparer la suite sans coupure',
  },
  {
    keys: ['+', '-', '0'],
    label: 'Taille texte',
    description: 'Agrandir, réduire ou réinitialiser la taille de projection',
  },
  {
    keys: ['F'],
    label: 'Plein écran',
    description: 'Basculer le plein écran (fenêtre de projection ou aperçu)',
  },
  {
    keys: ['?'],
    label: 'Aide-mémoire',
    description: 'Afficher ou fermer cette fenêtre de raccourcis',
  },
];

export interface ShortcutTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  closest?: (selector: string) => unknown;
}

export interface ShortcutEventLike {
  defaultPrevented?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target?: EventTarget | ShortcutTargetLike | null;
}

export function shouldIgnoreShortcutEvent(e: ShortcutEventLike): boolean {
  if (e.defaultPrevented) return true;
  if (e.ctrlKey || e.metaKey || e.altKey) return true;

  const target = e.target as ShortcutTargetLike | null | undefined;
  if (!target) return false;

  const tag = (target.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  if (typeof target.closest === 'function' && target.closest('[role="dialog"], [aria-modal="true"]')) {
    return true;
  }
  return false;
}
