// Banques de questions classiques par type d'entretien. Elles servent de point de départ : tout reste modifiable.
export type InterviewType = 'recrutement' | 'decouverte' | 'suivi' | 'libre';
export type QuestionSeed = { categorie: string; question: string };

export const TYPES: Record<InterviewType, { label: string; hint: string; personneLabel: string; contexteLabel: string; decisions: string[] }> = {
  recrutement: { label: 'Recrutement', hint: 'Entretien avec un candidat (salarié, stagiaire, freelance).', personneLabel: 'Candidat', contexteLabel: 'Poste visé', decisions: ['À revoir', 'Second entretien', 'Retenu', 'Refusé'] },
  decouverte: { label: 'Découverte client / prospect', hint: 'Premier échange pour comprendre le besoin avant un devis.', personneLabel: 'Interlocuteur', contexteLabel: 'Entreprise', decisions: ['À relancer', 'Devis à envoyer', 'Gagné', 'Perdu'] },
  suivi: { label: 'Suivi / bilan client', hint: 'Point régulier avec un client existant.', personneLabel: 'Interlocuteur', contexteLabel: 'Entreprise', decisions: ['Tout va bien', 'Points à corriger', 'Opportunité à proposer', 'Risque de départ'] },
  libre: { label: 'Entretien libre', hint: 'Une feuille vierge pour vos propres questions.', personneLabel: 'Personne', contexteLabel: 'Contexte', decisions: ['À suivre', 'Terminé'] },
};

export const SEEDS: Record<InterviewType, QuestionSeed[]> = {
  recrutement: [
    ...['Pouvez-vous vous présenter en quelques minutes ?', 'Quel a été votre parcours jusqu\'à aujourd\'hui ?', 'Qu\'est-ce qui vous a donné envie de postuler chez nous ?'].map(question => ({ categorie: 'Présentation et motivation', question })),
    ...['Que savez-vous de WebFitYou et de nos activités ?', 'Qu\'attendez-vous de ce poste et de l\'équipe ?', 'Où vous voyez-vous dans 3 à 5 ans ?'].map(question => ({ categorie: 'Projet et attentes', question })),
    ...['Quelle réalisation professionnelle vous rend le plus fier ?', 'Racontez une situation où vous avez dû apprendre vite une nouvelle compétence.', 'Décrivez un échec ou une erreur : qu\'en avez-vous retiré ?', 'Comment gérez-vous plusieurs priorités en même temps ?'].map(question => ({ categorie: 'Expérience et compétences', question })),
    ...['Comment réagissez-vous face à un désaccord avec un collègue ou un client ?', 'Préférez-vous travailler en autonomie ou en équipe ? Pourquoi ?', 'Comment réagissez-vous face à un refus ou à une critique ?'].map(question => ({ categorie: 'Savoir-être', question })),
    ...['Quelles sont vos principales qualités ?', 'Quel est votre principal axe de progrès ?'].map(question => ({ categorie: 'Qualités et axes de progrès', question })),
    ...['Quelles sont vos disponibilités et votre date de début possible ?', 'Quelles sont vos prétentions (rémunération, gratification) ?', 'Quel mode de travail recherchez-vous (présentiel, télétravail) ?'].map(question => ({ categorie: 'Organisation et conditions', question })),
    ...['Avez-vous des questions sur le poste, l\'équipe ou notre fonctionnement ?'].map(question => ({ categorie: 'Clôture', question })),
  ],
  decouverte: [
    ...['Pouvez-vous me présenter votre activité et votre entreprise ?', 'Depuis combien de temps existe-t-elle et combien de personnes y travaillent ?', 'Qui sont vos clients types ?'].map(question => ({ categorie: 'Contexte', question })),
    ...['Quel est votre objectif principal pour les 6 à 12 prochains mois ?', 'Qu\'est-ce qui vous a poussé à nous contacter maintenant ?', 'Qu\'attendez-vous concrètement de ce projet ? À quoi verrez-vous qu\'il a réussi ?'].map(question => ({ categorie: 'Objectifs', question })),
    ...['Avez-vous déjà un site web ? Que pensez-vous de son fonctionnement ?', 'Comment vos clients vous trouvent-ils aujourd\'hui ?', 'Faites-vous déjà de la publicité, du SEO ou de la présence sur les réseaux sociaux ?', 'Quels outils utilisez-vous (CRM, messagerie, réservation, paiement) ?'].map(question => ({ categorie: 'Situation actuelle', question })),
    ...['Qui sont vos principaux concurrents ? Lesquels admirez-vous ?', 'Qu\'est-ce qui vous différencie d\'eux ?'].map(question => ({ categorie: 'Marché et concurrence', question })),
    ...['Avez-vous déjà travaillé avec une agence ou un freelance ? Comment cela s\'est-il passé ?', 'Quelles sont vos principales craintes ou points de vigilance ?'].map(question => ({ categorie: 'Expérience passée', question })),
    ...['Quel budget avez-vous prévu pour ce projet ?', 'Dans quel délai souhaitez-vous démarrer et être en ligne ?', 'Qui décide, et existe-t-il d\'autres personnes à associer à la décision ?', 'Quelle est la prochaine étape idéale selon vous ?'].map(question => ({ categorie: 'Budget, délais et décision', question })),
  ],
  suivi: [
    ...['Globalement, êtes-vous satisfait de notre collaboration ?', 'Qu\'est-ce qui fonctionne le mieux selon vous ?', 'Qu\'est-ce qui pourrait être amélioré ?'].map(question => ({ categorie: 'Satisfaction', question })),
    ...['Quels résultats avez-vous constatés depuis le dernier point (appels, demandes, ventes, visibilité) ?', 'Ces résultats sont-ils à la hauteur de vos attentes ?'].map(question => ({ categorie: 'Résultats', question })),
    ...['Votre activité ou vos objectifs ont-ils évolué ?', 'Quelles sont vos priorités pour les prochains mois ?', 'Y a-t-il un nouveau besoin que nous pourrions couvrir ?'].map(question => ({ categorie: 'Évolution et besoins', question })),
    ...['Notre communication et notre réactivité vous conviennent-elles ?', 'Quel rythme de point souhaitez-vous à l\'avenir ?'].map(question => ({ categorie: 'Relation', question })),
    ...['Seriez-vous prêt à nous recommander ou à laisser un avis ?'].map(question => ({ categorie: 'Recommandation', question })),
  ],
  libre: [{ categorie: 'Général', question: 'Première question' }],
};
