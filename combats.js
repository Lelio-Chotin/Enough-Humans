const TYPE_MULTIPLIERS = {
    humain: { animal: 0.8, arme: 1.5, heros: 0.8, humain: 1 },
    animal: { humain: 1.2, arme: 0.8, heros: 1.2, animal: 1 },
    arme:   { humain: 0.8, animal: 1.5, heros: 0.8, arme: 1 },
    heros:  { humain: 1.5, animal: 0.8, arme: 1.2, heros: 1 }
};

const CHAR_TYPES = {
    adulte: { category: 'humain', w: 75, h: 85, hp: 1100, speed: 115, damage: 30, cooldown: 600, kbForce: 20, range: 8, splash: 0, mass: 3, role: 'fast', cost: 50 },
    enfant: { category: 'humain', w: 50, h: 50, hp: 65, speed: 95, damage: 4, cooldown: 1100, kbForce: 2, range: 4, splash: 0, mass: 1, role: 'swarm', cost: 10 },
    boxeur: { category: 'humain', w: 75, h: 85, hp: 1600, speed: 140, damage: 95, cooldown: 420, kbForce: 55, range: 12, splash: 0, mass: 3.5, role: 'aggressive', cost: 150 },

    chien: { category: 'animal', w: 70, h: 60, hp: 320, speed: 155, damage: 18, cooldown: 500, kbForce: 28, range: 10, splash: 0, mass: 1.5, role: 'tank', cost: 120 },
    oie: { category: 'animal', w: 175, h: 130, hp: 2500, speed: 280, damage: 120, cooldown: 250, kbForce: 95, range: 16, splash: 80, mass: 0.8, role: 'fast', cost: 400 },
    gorille: { category: 'animal', w: 175, h: 150, hp: 6500, speed: 85, damage: 190, cooldown: 1400, kbForce: 80, range: 18, splash: 90, mass: 12, role: 'berserk', cost: 1000 },

    batte: { category: 'arme', w: 110, h: 85, hp: 1300, speed: 110, damage: 65, cooldown: 550, kbForce: 70, range: 18, splash: 20, mass: 3, role: 'tank', cost: 200 },

    batman: { category: 'heros', w: 90, h: 90, hp: 4500, speed: 150, damage: 200, cooldown: 480, kbForce: 65, range: 14, splash: 40, mass: 4, role: 'hunter', cost: 800 }
};

const SCENARIOS = {
    "1": {
        nom: "Le Mur Vivant",
        description: `
Sur le papier, la supériorité numérique est écrasante. Pourtant, les statistiques montrent qu’un adulte moyen possède une force physique environ 6 à 8 fois supérieure à celle d’un enfant, et surtout une bien meilleure capacité à encaisser des chocs.
Dans ce duel, les enfants compensent leur très faible puissance par leur nombre, mais leur faible portée, leurs dégâts insignifiants et leur knockback quasi nul rendent chaque attaque inefficace individuellement.
Ce scénario illustre un principe clé des conflits asymétriques : tant que la masse ne parvient pas à neutraliser la mobilité et la capacité de frappe centrale, le nombre seul ne suffit pas.
        `,
        teamA: {type: "adulte", count: 1},
        teamB: {type: "enfant", count: 25}
    },

    "2": {
        nom: "La Meute Enragée",
        description: `
Les chiens compensent leur gabarit plus modeste par une vitesse élevée, un excellent ratio dégâts/cooldown et surtout une agressivité collective.
Dans la réalité comme dans cette simulation, une meute coordonnée est capable de désorienter une cible humaine en multipliant les angles d’attaque.
Ce duel met en évidence l’impact de la vitesse et de la pression constante : même sans dégâts massifs, empêcher l’adversaire de respirer est souvent plus efficace qu’un coup puissant isolé.
        `,
        teamA: {type: "adulte", count: 3},
        teamB: {type: "chien", count: 5}
    },

    "3": {
        nom: "Kong vs Humanité",
        description: `
Le gorille est une anomalie statistique. Sa force brute dépasse celle de plusieurs humains réunis, et sa capacité de projection transforme chaque impact en événement de zone.
Dans ce scénario, les humains ne peuvent espérer gagner que par saturation : encercler, temporiser, exploiter les temps de récupération.
Ce duel démontre une réalité biomécanique bien documentée : face à une créature disposant d’une force et d’une masse extrêmes, la coordination est plus importante que le courage individuel.
        `,
        teamA: {type: "gorille", count: 1},
        teamB: {type: "adulte", count: 15}
    },

    "4": {
        nom: "Le Grand Chelem",
        description: `
Une arme contondante modifie radicalement l’équilibre d’un affrontement. La batte augmente la portée, le knockback et introduit des dégâts de zone limités.
Historiquement, l’accès à une arme simple multiplie l’efficacité d’un combattant, même sans formation poussée.
Ce duel illustre l’avantage mécanique pur : à compétences égales, l’outil prolonge le corps et transforme chaque contact en menace sérieuse.
        `,
        teamA: {type: "batte", count: 1},
        teamB: {type: "adulte", count: 4}
    },

    "5": {
        nom: "La Terreur à Plumes",
        description: `
Souvent sous-estimée, l’oie combine agressivité territoriale, vitesse élevée et attaques désorganisantes.
Des études comportementales montrent que les oies provoquent souvent une réponse de panique disproportionnée chez l’humain.
Dans ce scénario, la mobilité extrême et les dégâts en zone de l’oie illustrent comment un adversaire chaotique peut briser une formation pourtant numériquement supérieure.
        `,
        teamA: {type: "oie", count: 1},
        teamB: {type: "adulte", count: 5}
    },

    "6": {
        nom: "Les Poings d'Acier",
        description: `
Un boxeur entraîné dispose d’une puissance de frappe, d’une vitesse d’exécution et d’une précision très supérieures à un individu moyen.
Cependant, l’endurance et la technique montrent leurs limites face à des attaques simultanées.
Ce duel met en lumière une constante des sports de combat réels : la spécialisation est redoutable en duel, mais vulnérable face au surnombre non coordonné.
        `,
        teamA: {type: "boxeur", count: 1},
        teamB: {type: "adulte", count: 5}
    },

    "7": {
        nom: "I'm vengeance",
        description: `
Batman n’est pas une force brute exceptionnelle, mais une combinaison optimale de mobilité, d’équipement et de contrôle de zone.
Inspiré des principes de combat urbain et de domination psychologique, ce duel repose sur la capacité à frapper vite, fort, et à désorganiser l’adversaire.
Il illustre un principe fondamental des affrontements modernes : l’avantage technologique et tactique peut compenser un désavantage numérique significatif.
        `,
        teamA: {type: "batman", count: 1},
        teamB: {type: "adulte", count: 6}
    },

    "sandbox": {
        nom: "Bac à Sable",
        isSandbox: true
    }
};
