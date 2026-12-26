// Texte du guide, une entrée par étape, en français puis en anglais
const GUIDE = {
 "fr": [
  {
   "title": "Floriqa",
   "veil": false,
   "side": false,
   "html": "<h1>Floriqa</h1><p class=\"key\">Le guide de l’artiste</p>"
  },
  {
   "title": "Floriqa est une nouvelle agence de booking.",
   "veil": false,
   "side": false,
   "html": "<h2>Floriqa est une nouvelle agence de booking.</h2><p>On commence, donc on n’a pas encore de preuves de réussite. On ne peut pas te promettre de résultats.</p><p class=\"key\">Mais on fera tout pour réussir.</p>"
  },
  {
   "title": "Dans les prochaines pages",
   "veil": false,
   "side": false,
   "html": "<h2>Dans les prochaines pages</h2><div class=\"cols c3 nums\"><button type=\"button\" data-go=\"4\"><p class=\"num\">1</p><h3>Nos atouts</h3></button><button type=\"button\" data-go=\"5\"><p class=\"num\">2</p><h3>Notre stratégie</h3></button><button type=\"button\" data-go=\"44\"><p class=\"num\">3</p><h3>Notre plan alternatif</h3><p>Si on n’atteint pas nos objectifs.</p></button></div>"
  },
  {
   "title": "Nos atouts",
   "veil": true,
   "side": false,
   "html": "<h2>Nos atouts</h2><div class=\"cols c4\"><div><h3>Expérience</h3><p>Notre équipe travaille dans l’événementiel en musique électronique, depuis plus de 10 ans pour certains.</p></div><div><h3>Dashboard</h3><p>Notre plateforme est réfléchie pour optimiser et faciliter les contacts. Elle en compte 2 000, dont plus de 300 se sont déclarés eux‑mêmes prêts à recevoir des propositions de projets, en fournissant une adresse e-mail liée directement à la programmation artistique.</p></div><div><h3>Contacts</h3><p>Nos contacts ont collaboré, exclusivement ou en partie, avec des artistes de la scène de musique électronique dans laquelle nos artistes évoluent.</p></div><div><h3>Artistes</h3><p>Notre sélection d’artistes est étudiée et cohérente avec les valeurs et les objectifs de notre projet. On va l’expliquer dans la suite de la présentation.</p></div></div>"
  },
  {
   "title": "Notre stratégie",
   "veil": false,
   "side": false,
   "html": "<h2>Notre stratégie</h2><p>Pour la comprendre, il faut d’abord comprendre certains problèmes.</p><div class=\"cols c2 nums\"><button type=\"button\" data-go=\"6\"><p class=\"num\">1</p><p class=\"key\">Les problèmes qui ont donné naissance à l’idée de Floriqa.</p></button><button type=\"button\" data-go=\"7\"><p class=\"num\">2</p><p class=\"key\">Les problèmes que l’équipe pense pouvoir améliorer chez les artistes de Floriqa.</p></button></div>"
  },
  {
   "title": "1. Les problèmes qui ont donné naissance à l’idée de Floriqa",
   "veil": true,
   "side": false,
   "html": "<h2>1. Les problèmes qui ont donné <br>naissance à l’idée de Floriqa</h2><div class=\"cols c3 short\"><div><p>Notre équipe a géré plusieurs clubs et plusieurs événements. Elle a pu se développer et vivre exclusivement de ses activités artistiques, sur le marché local.</p></div><div><p>Mais ce marché a atteint ses limites, et la rentabilité a baissé.  <br><b>Floriqa est née de là</b> : elle permet à l’équipe de se développer sur d’autres marchés, dans d’autres pays.</p></div><div><p><b>Réussir Floriqa, c’est garantir la continuité de l’équipe</b>. On y arrivera grâce à nos efforts et grâce à nos artistes, et cette réussite profitera autant aux artistes qu’à l’équipe.</p></div></div><p class=\"key\">Ce n’est pas un choix, c’est une nécessité. <br>Une équipe qui n’a pas d’autre choix que de réussir fera tout ce qui est en son pouvoir pour y arriver.</p>"
  },
  {
   "title": "2. Les problèmes que l’équipe pense pouvoir améliorer chez les artistes de Floriqa",
   "veil": true,
   "side": false,
   "html": "<h2>2. Les problèmes que l’équipe pense pouvoir <br>améliorer chez les artistes de Floriqa</h2><div class=\"cols c2 short\"><div><p>Nos artistes sont très forts, en tant que producteurs et en tant que performeurs. Mais ils sont souvent très mal à l’aise à l’idée de demander des bookings.</p></div><div><p>Contacter des promoteurs pour demander à participer à des événements, ce n’est pas si simple.</p></div></div><p class=\"key\">Le problème : il n’y a pas d’infrastructure derrière eux pour mettre leur projet en valeur et le proposer, sans les mettre dans une situation gênante.</p>"
  },
  {
   "title": "C’est de ces deux problèmes que part le projet Floriqa",
   "veil": true,
   "side": false,
   "html": "<h2>C’est de ces deux problèmes <br>que part le projet Floriqa</h2><p>On joint les atouts de l’équipe de Floriqa d’un côté, et des artistes de l’autre, pour résoudre les problèmes des deux parties :</p><div class=\"cols c2\"><div><h3>Pour l’équipe de Floriqa</h3><p>Développer de nouveaux marchés.</p></div><div><h3>Pour les artistes</h3><p>Proposer et mettre en valeur leurs projets artistiques, sans les mettre dans une situation gênante.</p></div></div><p class=\"key\">Chaque partie est la solution de l’autre.</p>"
  },
  {
   "title": "Pour s’attaquer à ça, voici notre stratégie",
   "veil": true,
   "side": false,
   "html": "<h2>Pour s’attaquer à ça, <br>voici notre stratégie</h2><div class=\"cols c3 short\"><div><p>Créer et performer, c’est un travail difficile. Pour réussir à vendre un projet artistique, il faut que ça soit à la hauteur. D’où l’intérêt de bien choisir nos artistes.</p></div><div><p>Si un artiste n’honore pas l’image de Floriqa, on ne pourra pas avancer : on décevra les promoteurs qui nous font confiance.</p></div><div><p>Donc <b>on ne travaille qu’avec des artistes qu’on pense réellement efficaces et à la hauteur de nos ambitions.</b></p></div></div><p class=\"key\">De très bons producteurs <br>et de très bons performeurs.</p>"
  },
  {
   "title": "Le choix de nos artistes est déjà excellent",
   "veil": true,
   "side": false,
   "html": "<h2>Le choix de nos artistes <br>est déjà excellent</h2><div class=\"cols c3 short\"><div><p>On leur fait totalement confiance sur leurs qualités de producteurs et de performeurs.</p></div><div><p>La marque des bons artistes, c’est qu’ils ne proposent pas leurs projets eux‑mêmes, par pudeur.</p></div><div><p>La marque des grands artistes, c’est aussi d’avoir une équipe qui croit en ce qu’ils font, et qui investit du temps pour rendre leur projet viable.</p></div></div><p class=\"key\">Et c’est là qu’intervient Floriqa pour apporter ce qui manque au processus.</p>"
  },
  {
   "title": "Chaque artiste est fort individuellement, mais en équipe, ça devient impressionnant !",
   "veil": true,
   "side": false,
   "html": "<h2>Chaque artiste est fort individuellement, <br>mais en équipe, ça devient impressionnant !</h2><div class=\"cols c3 short\"><div><p>Floriqa a su sélectionner une équipe d'artistes.</p></div><div><p>Chaque artiste signé apporte des créations, des supports et des labels.</p></div><div><p>Floriqa met tout ça en valeur.</p></div></div>"
  },
  {
   "title": "Voici la preuve",
   "veil": true,
   "side": false,
   "html": "<h2>Voici la preuve</h2><div class=\"cols c2 wide2\"><div><h3>Labels</h3><ul class=\"names\"><li>Steyoyoke</li><li>Sanctuary</li><li>Isolate</li><li>Kinetika</li><li>Sum Over Histories</li><li>Rummel</li><li>Future Frequencies</li><li>Secret Fusion</li><li>See You On Monday</li><li>Reconsider Music</li><li>Beton Brut</li><li>Kubidelic</li><li>Kolok</li><li>Sublimenol</li></ul></div><div><h3>Supports</h3><ul class=\"names\"><li>Âme</li><li>Solomun</li><li>Acid Arab</li><li>Mano Le Tough</li><li>Carlita</li><li>Trikk</li><li>Denis Horvat</li><li>Aera</li><li>Sam Shure</li><li>Ivory</li><li>Jonathan Kaspar</li><li>Mathias Schober</li><li>Brina Knauss</li><li>Emanuel Satie</li><li>Maga</li><li>Ede</li><li>Yet More</li><li>Julya Karma</li><li>Fiona Kraft</li><li>Luke Garcia</li><li>Samet Gunal</li><li>Sacha Carassi</li><li>Dodi Palese</li><li>Avangart Tabldot</li></ul><p>Et bien d’autres.</p></div></div><p class=\"key\">Chaque artiste vient avec quelques labels et quelques supports, <br>mais mis ensemble dans la même agence, ça devient impressionnant.</p>"
  },
  {
   "title": "Si tu es invité à lire ce document, c’est qu’on pense que tu es un artiste qui peut rendre l’image de l’agence encore plus forte.",
   "veil": true,
   "side": false,
   "html": "<h2>Si tu es invité à lire ce document, <br>c’est qu’on pense que tu es un artiste qui peut <br>rendre l’image de l’agence encore plus forte.</h2><p class=\"key\">Grâce à :</p><div class=\"cols c4 short\"><div><p>Tes créations</p></div><div><p>La confiance qu’on a en tes compétences de performeur</p></div><div><p>Tes labels</p></div><div><p>Tes supports</p></div></div>"
  },
  {
   "title": "C’est pour ça que le choix des artistes est primordial",
   "veil": true,
   "side": false,
   "html": "<h2>C’est pour ça que le choix <br>des artistes est primordial</h2><div class=\"cols c3 short\"><div><p>Chaque artiste nous apporte tous les éléments nécessaires pour que l’agence puisse faire sa part du deal.</p></div><div><p>Vous avez apporté la qualité, par les créations et la performance.</p></div><div><p>Vous avez apporté l’image, par les labels et les supports.</p></div></div><p class=\"key\">Maintenant, c’est à Floriqa de jouer.</p>"
  },
  {
   "title": "Floriqa vient compléter le processus",
   "veil": true,
   "side": false,
   "html": "<h2>Floriqa vient compléter le processus</h2><div class=\"cols c2\"><div><h3>Quand l’artiste contacte un promoteur</h3><p>Il a l’impression de <b>« demander »</b> à participer à un événement. C’est gênant.</p><p>Ce n’est pas son métier de « demander ».</p><p>Son métier, c’est d’apporter de l’art de qualité, et une image impactante par ses labels et ses supports.</p></div><div><h3>Quand Floriqa s’en occupe</h3><p>On <b>« propose »</b> un projet artistique à un promoteur.</p><p>C’est le travail de l’agence : prendre ce que l’artiste a apporté, bien le présenter, et le « proposer » dans un cadre de collaboration commerciale.</p></div></div>"
  },
  {
   "title": "Aujourd’hui, avec les artistes déjà signés, on est vraiment pas mal du tout",
   "veil": true,
   "side": false,
   "html": "<h2>Aujourd’hui, avec les artistes déjà signés, <br>on est vraiment pas mal du tout</h2><div class=\"shots s1\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/16-0-fr.webp\" width=\"1700\" height=\"1047\" alt=\"Les artistes signés : Sublimenol, Saray, Mauez, Vulum, Kolok et Gusik\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "C’est déjà impactant",
   "veil": true,
   "side": false,
   "html": "<h2>C’est déjà impactant</h2><div class=\"shots s2\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/17-0-fr.webp\" width=\"1640\" height=\"1102\" alt=\"Les labels de nos artistes\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/17-1-fr.webp\" width=\"1640\" height=\"1102\" alt=\"Les artistes qui soutiennent nos artistes\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "Avec ta présence, l’équipe aura plus d’impact",
   "veil": true,
   "side": false,
   "html": "<h2>Avec ta présence, <br>l’équipe aura plus d’impact</h2><div class=\"cols c4 short\"><div><p>Plus de tracks de qualité</p></div><div><p>Un artiste performeur de plus</p></div><div><p>Plus de bons labels</p></div><div><p>Plus de bons supports</p></div></div>"
  },
  {
   "title": "Maintenant, Floriqa a de quoi attirer l’attention des promoteurs",
   "veil": true,
   "side": false,
   "html": "<h2>Maintenant, Floriqa a de quoi attirer <br>l’attention des promoteurs</h2><p>Voici comment Floriqa termine le processus :</p><div class=\"cols c3 nums\"><button type=\"button\" data-go=\"20\"><p class=\"num\">1</p><p class=\"key\">Trouver les opportunités</p></button><button type=\"button\" data-go=\"21\"><p class=\"num\">2</p><p class=\"key\">Gérer les bookings, du contrat au voyage</p></button><button type=\"button\" data-go=\"22\"><p class=\"num\">3</p><p class=\"key\">Faciliter la collaboration entre les artistes</p></button></div>"
  },
  {
   "title": "1. Trouver les opportunités",
   "veil": true,
   "side": false,
   "html": "<h2>1. Trouver les opportunités</h2><div class=\"cols c3\"><div><h3>Les promoteurs</h3><p>On propose tes projets à plus de 300 contacts qui souhaitent recevoir des projets qui collent à leur direction artistique. C’est le cas avec nos artistes.</p></div><div><h3>Les appels à projets</h3><p>On les cherche pour toi.</p></div><div><h3>Les labels</h3><p>On propose tes démos à des labels.</p></div></div>"
  },
  {
   "title": "2. Gérer les bookings",
   "veil": true,
   "side": false,
   "html": "<h2>2. Gérer les bookings</h2><div class=\"cols c3\"><div><h3>Les contrats</h3><p>On gère les contrats de booking et les négociations, pour mettre les artistes dans de bonnes conditions.</p></div><div><h3>Les paiements</h3><p>On valide les paiements.</p></div><div><h3>La roadmap</h3><p>On prépare le voyage : billets de transport, réservations d’hôtels, de restaurants…</p></div></div>"
  },
  {
   "title": "3. Faciliter la collaboration entre les artistes",
   "veil": true,
   "side": false,
   "html": "<h2>3. Faciliter la collaboration <br>entre les artistes</h2><div class=\"cols c2 short\"><div><p>Pour que l’agence soit plus forte, on recommande que chacun apporte aussi de la force aux autres.</p></div><div><p>Quand un artiste performe bien, il donne de la force et de la confiance à tous les autres artistes de l’agence.</p></div></div><p class=\"key\">Aider un autre artiste, c’est aussi augmenter <br>ses propres chances d’être booké.</p>"
  },
  {
   "title": "Un exemple simple : partager quelques tracks unreleased",
   "veil": true,
   "side": false,
   "html": "<h2>Un exemple simple : <br>partager quelques tracks unreleased</h2><div class=\"cols c4 short\"><div><p>Tu donnes quelques tracks unreleased à un autre artiste de l’agence.</p></div><div><p>Grâce à cet échange, il performe encore mieux chez un promoteur.</p></div><div><p>S’il réussit, tous les autres ont plus de chances de travailler.</p></div><div><p>Et ça crée de la matière pour la com : pour l’agence, pour l’artiste qui crée, et pour l’artiste qui joue.</p></div></div><p class=\"key\">Aider les autres artistes = se faire aider également par les autres artistes <br> <br>Tout le monde devient plus impressionnant.</p>"
  },
  {
   "title": "Voilà comment on souhaite créer de la valeur ensemble",
   "veil": true,
   "side": false,
   "html": "<h2>Voilà comment on souhaite <br>créer de la valeur ensemble</h2><div class=\"cols c2\"><div><h3>D’un côté, les artistes</h3><p>Une équipe bien choisie de bons artistes, avec la même direction artistique et les mêmes objectifs.</p></div><div><h3>De l’autre, l’équipe marketing</h3><p>Elle s’occupe légitimement de ce qui est gênant ou difficile pour les artistes.</p></div></div><p class=\"key\">C’est une situation win-win.</p><p>Et en réalité, comment ça s’applique ? <br>On va le voir dans les prochaines pages.</p>"
  },
  {
   "title": "1. Tu signes un contrat de représentation avec Floriqa",
   "veil": true,
   "side": true,
   "html": "<div class=\"text\"><h2>1. Tu signes un contrat <br>de représentation avec Floriqa</h2><div class=\"cols c2\"><div><h3>Une invitation</h3><p>Tu reçois une invitation personnelle.</p></div><div><p>Cette étape sert à récupérer les informations de base pour créer ton profil.</p></div></div><p class=\"key\">Une fois le formulaire de l’invitation rempli, ta demande est validée par Floriqa, et tu peux ensuite accéder à ton panel artiste.</p></div><div class=\"shots s1 side\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/25-0-fr.webp\" width=\"1280\" height=\"1326\" alt=\"Le formulaire de l’invitation, rempli avec un artiste inventé\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "2. Tu rejoins ton panel artiste",
   "veil": true,
   "side": false,
   "html": "<h2>2. Tu rejoins ton panel artiste</h2><p>Une fois ta demande validée, tu te connectes par ce lien :</p><p class=\"pct\"><a href=\"https://floriqa.xyz/panel\" target=\"_blank\" rel=\"noopener\">floriqa.xyz/panel</a></p><div class=\"cols c2\"><div><h3>Ton adresse e-mail</h3><p>Celle que tu as mise dans le formulaire de l’invitation.</p></div><div><h3>Ton mot de passe</h3><p>Tu le choisis à la première connexion.</p></div></div>"
  },
  {
   "title": "3. Tu nous communiques ta matière",
   "veil": true,
   "side": false,
   "html": "<h2>3. Tu nous communiques ta matière</h2><p>Dans ton panel artiste, ouvre l’onglet <b>Presskit</b>. Tu y trouves ces dossiers :</p><div class=\"shots s1\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/27-0-fr.webp\" width=\"1700\" height=\"589\" alt=\"Les dossiers du presskit : vidéos 16:9, vidéos 9:16, musique, sets enregistrés, photos de communication, photos pour les designers, présentation et biographie\" loading=\"lazy\"></button></div><p class=\"key\">Remplis chaque dossier avec la matière demandée.</p>"
  },
  {
   "title": "4. Floriqa crée ta page artiste",
   "veil": true,
   "side": false,
   "html": "<h2>4. Floriqa crée ta page artiste</h2><p>Avec ta matière, Floriqa te crée une page visible sur le site. Deux exemples :</p><div class=\"shots s2\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/28-0-fr.webp\" width=\"1552\" height=\"1210\" alt=\"La page de Vulum sur Floriqa\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/28-1-fr.webp\" width=\"1552\" height=\"1210\" alt=\"La page de Mauez sur Floriqa\" loading=\"lazy\"></button></div><p class=\"key\">Tu peux demander à la modifier, dans l’onglet « My artist page » de ton panel. <br>Floriqa valide chaque modification.</p>"
  },
  {
   "title": "Ce qu’on trouve sur ta page",
   "veil": true,
   "side": true,
   "html": "<div class=\"text\"><h2>Ce qu’on trouve <br>sur ta page</h2><p>Les pages de Vulum, <br>de Saray et de Mauez.</p></div><div class=\"shots s3 side tall\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/29-0-fr.webp\" width=\"622\" height=\"2080\" alt=\"La page de Vulum sur Floriqa, du haut jusqu’aux photos\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/29-1-fr.webp\" width=\"614\" height=\"2080\" alt=\"La page de Saray sur Floriqa, du haut jusqu’aux photos\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/29-2-fr.webp\" width=\"480\" height=\"2080\" alt=\"La page de Mauez sur Floriqa, du haut jusqu’aux photos\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "On passe aux choses sérieuses",
   "veil": true,
   "side": false,
   "html": "<h2>On passe aux choses sérieuses</h2><p>Tu as maintenant <b>ton profil</b>, <b>ta page de présentation</b>, <b>ton presskit Floriqa</b> et <b>ton formulaire de booking</b>.</p><p>Dans la suite, on va te montrer :</p><div class=\"cols c4 nums\"><button type=\"button\" data-go=\"31\"><p class=\"num\">1</p><p class=\"key\">Comment fonctionnent les bookings</p></button><button type=\"button\" data-go=\"41\"><p class=\"num\">2</p><p class=\"key\">La préparation de la roadmap</p></button><button type=\"button\" data-go=\"42\"><p class=\"num\">3</p><p class=\"key\">La participation à des appels à projets</p></button><button type=\"button\" data-go=\"43\"><p class=\"num\">4</p><p class=\"key\">Les échanges inter-artistes</p></button></div>"
  },
  {
   "title": "1. Les bookings",
   "veil": true,
   "side": false,
   "html": "<h2>1. Les bookings</h2><p>Il y en a deux types. D’abord, <b>ceux que tu trouves toi-même.</b></p><div class=\"cols c2 wide2\"><div><h3>Tu veux les gérer tout seul</h3><p class=\"pct\">0 % <small>pour Floriqa</small></p><p>C’est possible. On n’intervient pas, et on ne gagne rien dessus.</p></div><div><h3>Tu veux qu’on les gère pour toi</h3><p class=\"pct\">10 % <small>pour Floriqa</small></p><p>On négocie.</p><p>On prépare le contrat.</p><p>On envoie les liens de ton presskit Floriqa à l'équipe marketing du promoteur.</p><p>On répond aux questions de l'équipe du promoteur.</p><p>On s’assure du paiement.</p><p>On prépare ta roadmap : nourriture, transport, hébergement et loge. Ton voyage est très organisé, sans mauvaises surprises.</p></div></div>"
  },
  {
   "title": "1. Les bookings",
   "veil": true,
   "side": false,
   "html": "<h2>1. Les bookings</h2><p>Ensuite, <b>les bookings que Floriqa trouve pour toi.</b></p><div class=\"cols c2 wide2\"><div><h3>On trouve et on gère</h3><p class=\"pct\">15 % <small>pour Floriqa</small></p></div><div><h3>Tu as les mêmes avantages</h3><p>On négocie.</p><p>On prépare le contrat.</p><p>On envoie les liens de ton presskit Floriqa à l'équipe marketing du promoteur.</p><p>On répond aux questions de l'équipe du promoteur.</p><p>On s’assure du paiement.</p><p>On prépare ta roadmap : nourriture, transport, hébergement et loge. Ton voyage est très organisé, sans mauvaises surprises.</p></div></div>"
  },
  {
   "title": "Quand on gère ton booking (10 % ou 15 %)",
   "veil": true,
   "side": true,
   "html": "<div class=\"text\"><h2>Quand on gère ton booking (10 % ou 15 %)</h2><p>On négocie avec le promoteur directement sur la plateforme Floriqa.</p><p>Dès qu’un promoteur est intéressé par ton projet, la négociation commence.</p><p>Tu reçois un <b>e-mail de Floriqa</b> pour te prévenir.</p><p class=\"key\">Va dans ton panel artiste, section « Bookings », pour suivre les échanges.</p></div><div class=\"shots s2 side stack\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/33-0-fr.webp\" width=\"1700\" height=\"722\" alt=\"Simulation : la section Bookings du panel artiste, avec une demande en négociation\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/33-1-fr.webp\" width=\"1700\" height=\"690\" alt=\"Simulation : les échanges avec le promoteur, et les notes privées entre l’artiste et Floriqa\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "Une fois la négociation commencée",
   "veil": true,
   "side": false,
   "html": "<h2>Une fois la négociation commencée</h2><div class=\"cols c2\"><div><h3>Tu vois tout</h3><p>Les détails de la proposition, et l’échange entre le promoteur et ton agent Floriqa.</p></div><div><h3>Tu peux laisser une note secrète</h3><p>Une remarque, une demande spécifique… <br><b>Le promoteur ne la voit jamais.</b></p></div></div><div class=\"shots s2\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/34-0-fr.webp\" width=\"1584\" height=\"1060\" alt=\"Exemple : les détails de la proposition, avec la date, le lieu, le cachet, le transport et l’hôtel\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/34-1-fr.webp\" width=\"1584\" height=\"1060\" alt=\"Exemple : l’échange avec le promoteur à gauche, les notes internes à droite\" loading=\"lazy\"></button></div><p class=\"key\">Avec tes notes, ton agent négocie mieux pour toi.</p>"
  },
  {
   "title": "Ton agent s’occupe de tout négocier",
   "veil": true,
   "side": false,
   "html": "<h2>Ton agent s’occupe de tout négocier</h2><p>Pendant la négociation, il s’occupe de tous ces points :</p><div class=\"cols c3\"><div><h3>L’événement</h3><p>Le nom, le lieu, la ville et le pays</p><p>L’organisation et le promoteur</p><p>La capacité</p><p>Le line-up</p><p>Les réseaux sociaux</p></div><div><h3>Ta performance</h3><p>La date, les horaires et la durée</p><p>Le type : DJ set, live…</p><p>B2B ou non</p><p>Le soundcheck</p><p>Le matériel technique</p></div><div><h3>Ton paiement</h3><p>Le cachet net</p><p>L’avance</p><p>Le solde</p><p>Les conditions d’annulation</p><p>L’exclusivité</p></div><div><h3>Ton accueil</h3><p>Ta guest list</p><p>Les pass pour ta team</p><p>La loge</p><p>Les repas</p><p>Les boissons</p></div><div><h3>Ton voyage</h3><p>Le transport</p><p>Les bagages</p><p>L’hébergement</p><p>Le nombre de voyageurs</p><p>Le visa</p></div><div><h3>Ton image</h3><p>Ton nom sur l’affiche</p><p>Les photos et les vidéos</p><p>L’enregistrement et la diffusion</p><p>Les sponsors</p><p>Le dress code</p></div></div>"
  },
  {
   "title": "Ton agent rédige ton contrat",
   "veil": true,
   "side": false,
   "html": "<h2>Ton agent rédige ton contrat</h2><p>Une fois qu’il a toutes les informations nécessaires, il rédige un contrat qui :</p><div class=\"cols c2\"><div><h3>Te protège</h3><p>Tes droits et tes conditions sont écrits noir sur blanc.</p></div><div><h3>Respecte le deal</h3><p>Tous les éléments négociés avec le promoteur sont pris en compte.</p></div></div>"
  },
  {
   "title": "Et pour le promoteur, tout reste simple",
   "veil": true,
   "side": false,
   "html": "<h2>Et pour le promoteur, tout reste simple</h2><p>Il y a beaucoup de détails à gérer. Mais on a l’expérience et les bons réflexes pour lui rendre les choses extrêmement faciles.</p><div class=\"cols c2\"><div><h3>Notre expérience</h3><p>On a déjà été à la place du promoteur.</p><p>On sait donc comment on aimerait qu’une agence nous parle.</p></div><div><h3>Notre système</h3><p>Il obtient un maximum de réponses, sans poser trop de questions.</p><p>Et il évite toutes les questions inutiles.</p></div></div><p class=\"key\">On sait gérer tout ça sans compliquer les choses.</p>"
  },
  {
   "title": "Ton agent cherche avant de poser des questions inutiles",
   "veil": true,
   "side": false,
   "html": "<h2>Ton agent cherche avant de poser des questions inutiles</h2><p>Trois exemples :</p><div class=\"cols c3\"><div><h3>Le visa</h3><p>Ta nationalité ne demande pas de visa pour le pays de l’événement ?</p><p>On ne pose aucune question sur le visa.</p></div><div><h3>L’hôtel</h3><p>L’événement se passe dans un hôtel isolé ? Ton agent cherche aux alentours.</p><p>Rien de mieux à moins d’une heure ? Il ne pose pas la question.</p></div><div><h3>Le promoteur</h3><p>Ton agent se renseigne sur lui.</p><p>Il vérifie s’il est crédible, et si les informations qu’il donne sont justes.</p></div></div><p class=\"key\">l'agent trouve lui-même un maximum d’informations, pour faciliter l’expérience du promoteur.</p>"
  },
  {
   "title": "Pourquoi c’est si important",
   "veil": true,
   "side": false,
   "html": "<h2>Pourquoi c’est si important</h2><p>Avec toutes les informations nécessaires, on rédige le meilleur contrat possible.</p><div class=\"cols c2\"><div><h3>Pour toi</h3><p>Tu es protégé, et tu joues dans de bonnes conditions.</p></div><div><h3>Pour le promoteur</h3><p>Le contact avec nous est le plus facile possible.</p></div></div><div class=\"shots s4 tall\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/39-0-fr.webp\" width=\"778\" height=\"1100\" alt=\"Exemple de contrat : le récapitulatif et l’événement\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/39-1-fr.webp\" width=\"778\" height=\"1100\" alt=\"Exemple de contrat : les règles générales et le paiement\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/39-2-fr.webp\" width=\"778\" height=\"1100\" alt=\"Exemple de contrat : l’image, le voyage et l’hospitalité\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/39-3-fr.webp\" width=\"778\" height=\"1100\" alt=\"Exemple de contrat : les invités, l’équipe et l’exclusivité\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "Une fois le contrat signé",
   "veil": true,
   "side": false,
   "html": "<h2>Une fois le contrat signé</h2><div class=\"cols c2\"><div><h3>Ton agent donne accès au promoteur</h3><p>À ton presskit en haute résolution, et aux documents légaux nécessaires pour le contrat, le paiement, les réservations et le transport.</p></div><div><h3>Tes documents légaux sont protégés</h3><p>Chaque copie porte un numéro secret. Si elle est mal utilisée, on sait qui est le responsable.</p></div></div><div class=\"shots s2\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/40-0-fr.webp\" width=\"1584\" height=\"956\" alt=\"Exemple : les dossiers du presskit, avec les vidéos, la musique, les photos, la biographie et les documents légaux\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/40-1-fr.webp\" width=\"1584\" height=\"956\" alt=\"Exemple : une copie de document au nom du promoteur, avec des informations masquées et son numéro\" loading=\"lazy\"></button></div><p class=\"key\">Dès que le deal est terminé, son accès est complètement coupé.</p>"
  },
  {
   "title": "2. La préparation de la roadmap",
   "veil": true,
   "side": false,
   "html": "<h2>2. La préparation de la roadmap</h2><p>Quand les contrats sont signés et que tout est payé, on prépare <b>tous les documents qui justifient ton parcours, de bout en bout</b>.</p><div class=\"shots s3 tall\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/41-0-fr.webp\" width=\"1056\" height=\"1250\" alt=\"Exemple de roadmap : le départ, l’avion, le transfert et l’hôtel\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/41-1-fr.webp\" width=\"1056\" height=\"1250\" alt=\"Exemple de roadmap : le restaurant, l’événement et le retour à l’hôtel\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/41-2-fr.webp\" width=\"1056\" height=\"1250\" alt=\"Exemple de roadmap : le trajet du retour jusqu’à la maison\" loading=\"lazy\"></button></div><p>Chaque étape a son <b>justificatif en annexe dans la roadmap</b> : tous tes billets de transport et tes réservations.</p>"
  },
  {
   "title": "3. La participation à des appels à projets",
   "veil": true,
   "side": false,
   "html": "<h2>3. La participation à des appels à projets</h2><div class=\"cols c3\"><div><h3>On cherche chaque jour</h3><p>Nos agents cherchent des opportunités pour toi :</p><p>des candidatures pour jouer, <br>des envois de démos à des labels, <br>des résidences de création, etc.</p></div><div><h3>Ce qu’on te propose</h3><p>Des projets à la hauteur de ton niveau.</p><p><b>Exemple :</b> Stil vor Talent ouvre un créneau pour recevoir des démos. C’est un label prestigieux, donc une bonne opportunité.</p></div><div><h3>Ce qu’on évite</h3><p>Les projets qui ne sont pas faits pour des artistes expérimentés.</p><p><b>Exemple :</b> un DJ contest pour un petit événement local. Tu as largement dépassé ce niveau, et ça peut nuire à ton image.</p></div></div><p class=\"key\">Bien sûr, rien ne se fait sans ta validation.</p>"
  },
  {
   "title": "4. Les échanges inter-artistes",
   "veil": true,
   "side": false,
   "html": "<h2>4. Les échanges inter-artistes</h2><div class=\"cols c4\"><div><h3>Des rooms pour échanger</h3><p>Un espace sécurisé, réservé à nos artistes, pour :</p><p>discuter, se féliciter des réussites de chacun, collaborer sur des projets, s’échanger des fichiers, etc.</p></div><div><h3>La room Unreleased Music</h3><p>Chaque artiste peut y partager sa musique avec les autres, s’il le souhaite.</p><p>La musique des autres te rend plus fort. Et la tienne les rend plus forts aussi.</p></div><div><h3>La room Support Vidéo</h3><p>Tu joues le track d’un autre artiste de l’agence ? On te recommande d’y partager une vidéo.</p><p>Ça met en valeur les tracks des autres, et ça crée de la com entre nos artistes.</p></div><div><h3>Tu es libre</h3><p>Il y aura d’autres rooms, pour d’autres sujets.</p><p>Tu peux quitter n’importe quelle room.</p><p>Tu peux aussi créer la tienne.</p></div></div><p class=\"key\">C’est dans l’intérêt de tout le monde.</p>"
  },
  {
   "title": "Notre plan alternatif",
   "veil": true,
   "side": false,
   "html": "<h2>Notre plan alternatif</h2><p>On a une vision claire et les outils nécessaires pour lancer Floriqa. Mais la réussite ne dépend pas uniquement de nous.</p><div class=\"cols c2\"><div><h3>Ce qui dépend de nous</h3><p>Nos artistes, nos moyens, nos agents et notre investissement.</p></div><div><h3>Ce qui ne dépend pas de nous</h3><p>Les décisions des promoteurs.</p><p>On fera tout ce qui est en notre pouvoir pour les convaincre, et on y croit fortement.</p></div></div><p class=\"key\">Si ce côté ne marche pas comme on le souhaite, on est prêts : on a un plan de secours qui reste sous notre contrôle.</p>"
  },
  {
   "title": "Créer nos propres événements",
   "veil": true,
   "side": false,
   "html": "<h2>Créer nos propres événements</h2><p>Si on n’arrive pas à bien vendre nos artistes, malgré leur qualité et tous nos efforts pour les mettre en valeur, rien ne nous empêche de <b>créer nos événements nous-mêmes</b>.</p><div class=\"cols c3\"><div><h3>C’est notre métier</h3><p>Notre équipe travaille dans l’événementiel depuis plus de 10 ans.</p><p>On a déjà dirigé plusieurs marques d’événements qui ont très bien réussi.</p><p>Et ça ne dépend que de notre décision.</p></div><div><h3>On l’a déjà fait</h3><p>Notre équipe a participé à des événements réussis avec des artistes majeurs :</p><p><b>Recondite, Marcus Worgull, Toto Chiavetta, Nandu, Trikk, Mathias Schober, DJ Tennis</b> et beaucoup d’autres.</p></div><div><h3>On a tout pour réussir</h3><p>Avec nos artistes, on est sûrs de présenter un excellent spectacle.</p><p>Et notre équipe maîtrise la vente de billets, le marketing, la technique et le terrain des festivals.</p></div></div><p class=\"key\">C’est notre plan de secours : réunir la qualité de nos artistes et l’expérience de notre équipe dans l’événementiel.</p>"
  },
  {
   "title": "On espère que ça t’a plu",
   "veil": true,
   "side": false,
   "html": "<h2>On espère que ça t’a plu</h2><p>Si c’est un représentant de Floriqa qui t’a envoyé cette présentation, c’est qu’on est <b>extrêmement intéressés par ton profil</b>.</p><div class=\"cols c3\"><div><h3>Ce que tu peux apporter</h3><p>De la force, de la matière et de l’image à l’agence.</p><p>Et de la musique à nos autres artistes.</p></div><div><h3>Ce que tu reçois en retour</h3><p>La musique des autres artistes.</p><p>L’expérience de Floriqa, pour bien exploiter ton image et attirer les promoteurs qui travaillent avec les grands artistes de ton style.</p></div><div><h3>Un projet nouveau, mais solide</h3><p>Il y a beaucoup d’expérience et de qualité derrière, dans l’équipe comme chez les artistes.</p><p>Et si on ne réussit pas, on a un plan de secours.</p></div></div><p class=\"key\">On y croit fortement, et on espère te convaincre de faire partie de ce projet.</p>"
  },
  {
   "title": "Merci d’avoir pris le temps de nous lire",
   "veil": false,
   "side": false,
   "html": "<h2>Merci d’avoir pris le temps de nous lire</h2><p class=\"key\">On te souhaite une bonne collaboration avec Floriqa, et le meilleur pour ta carrière.</p>"
  }
 ],
 "en": [
  {
   "title": "Floriqa",
   "veil": false,
   "side": false,
   "html": "<h1>Floriqa</h1><p class=\"key\">The artist’s guide</p>"
  },
  {
   "title": "Floriqa is a new booking agency.",
   "veil": false,
   "side": false,
   "html": "<h2>Floriqa is a new booking agency.</h2><p>We’re just starting out, so we have no track record yet. We can’t promise you results.</p><p class=\"key\">But we’ll do everything we can to succeed.</p>"
  },
  {
   "title": "In the next pages",
   "veil": false,
   "side": false,
   "html": "<h2>In the next pages</h2><div class=\"cols c3 nums\"><button type=\"button\" data-go=\"4\"><p class=\"num\">1</p><h3>Our strengths</h3></button><button type=\"button\" data-go=\"5\"><p class=\"num\">2</p><h3>Our strategy</h3></button><button type=\"button\" data-go=\"44\"><p class=\"num\">3</p><h3>Our alternative plan</h3><p>If we don’t reach our goals.</p></button></div>"
  },
  {
   "title": "Our strengths",
   "veil": true,
   "side": false,
   "html": "<h2>Our strengths</h2><div class=\"cols c4\"><div><h3>Experience</h3><p>Our team works in electronic music events, some of us for more than 10 years.</p></div><div><h3>Dashboard</h3><p>Our platform is designed to optimise and simplify contacts. It holds 2,000 of them, and more than 300 have themselves said they are open to receiving project proposals, by providing an email address tied directly to artistic programming.</p></div><div><h3>Contacts</h3><p>Our contacts have worked, exclusively or in part, with artists from the electronic music scene our artists belong to.</p></div><div><h3>Artists</h3><p>Our selection of artists is carefully thought out and consistent with the values and goals of our project. We’ll explain it later in this presentation.</p></div></div>"
  },
  {
   "title": "Our strategy",
   "veil": false,
   "side": false,
   "html": "<h2>Our strategy</h2><p>To understand it, you first need to understand certain problems.</p><div class=\"cols c2 nums\"><button type=\"button\" data-go=\"6\"><p class=\"num\">1</p><p class=\"key\">The problems that gave birth to the idea of Floriqa.</p></button><button type=\"button\" data-go=\"7\"><p class=\"num\">2</p><p class=\"key\">The problems the team believes it can improve for Floriqa’s artists.</p></button></div>"
  },
  {
   "title": "1. The problems that gave birth to the idea of Floriqa",
   "veil": true,
   "side": false,
   "html": "<h2>1. The problems that gave birth <br>to the idea of Floriqa</h2><div class=\"cols c3 short\"><div><p>Our team has run several clubs and several events. It was able to grow and live exclusively from its artistic activities, on the local market.</p></div><div><p>But that market has reached its limits, and profitability has dropped.  <br><b>That is how Floriqa was born</b>: it allows the team to grow on other markets, in other countries.</p></div><div><p><b>Making Floriqa succeed means securing the team’s future</b>. We’ll get there through our own efforts and thanks to our artists, and this success will benefit the artists as much as the team.</p></div></div><p class=\"key\">It’s not a choice, it’s a necessity. <br>A team that has no choice but to succeed will do everything in its power to get there.</p>"
  },
  {
   "title": "2. The problems the team believes it can improve for Floriqa’s artists",
   "veil": true,
   "side": false,
   "html": "<h2>2. The problems the team believes it can <br>improve for Floriqa’s artists</h2><div class=\"cols c2 short\"><div><p>Our artists are very strong, both as producers and as performers. But they are often very uncomfortable with the idea of asking for bookings.</p></div><div><p>Contacting promoters to ask to play at events is not that simple.</p></div></div><p class=\"key\">The problem: there is no structure behind them to showcase their project and pitch it, without putting them in an awkward position.</p>"
  },
  {
   "title": "These two problems are where Floriqa begins",
   "veil": true,
   "side": false,
   "html": "<h2>These two problems are <br>where Floriqa begins</h2><p>We combine the strengths of the Floriqa team on one side, and of the artists on the other, to solve both sides’ problems:</p><div class=\"cols c2\"><div><h3>For the Floriqa team</h3><p>Developing new markets.</p></div><div><h3>For the artists</h3><p>Pitching and showcasing their artistic projects, without putting them in an awkward position.</p></div></div><p class=\"key\">Each side is the other’s solution.</p>"
  },
  {
   "title": "To tackle this, here is our strategy",
   "veil": true,
   "side": false,
   "html": "<h2>To tackle this, <br>here is our strategy</h2><div class=\"cols c3 short\"><div><p>Creating and performing is hard work. To sell an artistic project successfully, it has to be up to standard. That’s why choosing our artists well matters.</p></div><div><p>If an artist doesn’t live up to Floriqa’s image, we can’t move forward: we would let down the promoters who trust us.</p></div><div><p>So <b>we only work with artists we genuinely believe are effective and match our ambitions.</b></p></div></div><p class=\"key\">Very good producers <br>and very good performers.</p>"
  },
  {
   "title": "Our choice of artists is already excellent",
   "veil": true,
   "side": false,
   "html": "<h2>Our choice of artists <br>is already excellent</h2><div class=\"cols c3 short\"><div><p>We trust them completely as producers and performers.</p></div><div><p>The mark of good artists is that they don’t pitch their own projects, out of modesty.</p></div><div><p>The mark of great artists is also having a team that believes in what they do, and invests time to make their project viable.</p></div></div><p class=\"key\">And that’s where Floriqa comes in, to bring what the process is missing.</p>"
  },
  {
   "title": "Each artist is strong individually, but as a team, it becomes impressive!",
   "veil": true,
   "side": false,
   "html": "<h2>Each artist is strong individually, <br>but as a team, it becomes impressive!</h2><div class=\"cols c3 short\"><div><p>Floriqa has managed to select a team of artists.</p></div><div><p>Each signed artist brings creations, supports and labels.</p></div><div><p>Floriqa showcases all of it.</p></div></div>"
  },
  {
   "title": "Here’s the proof",
   "veil": true,
   "side": false,
   "html": "<h2>Here’s the proof</h2><div class=\"cols c2 wide2\"><div><h3>Labels</h3><ul class=\"names\"><li>Steyoyoke</li><li>Sanctuary</li><li>Isolate</li><li>Kinetika</li><li>Sum Over Histories</li><li>Rummel</li><li>Future Frequencies</li><li>Secret Fusion</li><li>See You On Monday</li><li>Reconsider Music</li><li>Beton Brut</li><li>Kubidelic</li><li>Kolok</li><li>Sublimenol</li></ul></div><div><h3>Supported by</h3><ul class=\"names\"><li>Âme</li><li>Solomun</li><li>Acid Arab</li><li>Mano Le Tough</li><li>Carlita</li><li>Trikk</li><li>Denis Horvat</li><li>Aera</li><li>Sam Shure</li><li>Ivory</li><li>Jonathan Kaspar</li><li>Mathias Schober</li><li>Brina Knauss</li><li>Emanuel Satie</li><li>Maga</li><li>Ede</li><li>Yet More</li><li>Julya Karma</li><li>Fiona Kraft</li><li>Luke Garcia</li><li>Samet Gunal</li><li>Sacha Carassi</li><li>Dodi Palese</li><li>Avangart Tabldot</li></ul><p>And many more.</p></div></div><p class=\"key\">Each artist comes with a few labels and a few supports, <br>but put together in the same agency, it becomes impressive.</p>"
  },
  {
   "title": "If you’ve been invited to read this document, it’s because we think you’re an artist who can make the agency’s image even stronger.",
   "veil": true,
   "side": false,
   "html": "<h2>If you’ve been invited to read this document, <br>it’s because we think you’re an artist who can <br>make the agency’s image even stronger.</h2><p class=\"key\">Thanks to:</p><div class=\"cols c4 short\"><div><p>Your creations</p></div><div><p>The trust we have in your skills as a performer</p></div><div><p>Your labels</p></div><div><p>Your supports</p></div></div>"
  },
  {
   "title": "That’s why the choice of artists is essential",
   "veil": true,
   "side": false,
   "html": "<h2>That’s why the choice <br>of artists is essential</h2><div class=\"cols c3 short\"><div><p>Each artist brings us everything the agency needs to do its part of the deal.</p></div><div><p>You’ve brought quality, through your creations and performances.</p></div><div><p>You’ve brought image, through your labels and supports.</p></div></div><p class=\"key\">Now it’s Floriqa’s turn to play.</p>"
  },
  {
   "title": "Floriqa completes the process",
   "veil": true,
   "side": false,
   "html": "<h2>Floriqa completes the process</h2><div class=\"cols c2\"><div><h3>When the artist contacts a promoter</h3><p>They feel like they are <b>“asking”</b> to take part in an event. It’s awkward.</p><p>“Asking” is not their job.</p><p>Their job is to bring quality art, and an image made powerful by their labels and supports.</p></div><div><h3>When Floriqa takes care of it</h3><p>We <b>“propose”</b> an artistic project to a promoter.</p><p>That’s the agency’s work: taking what the artist has brought, presenting it well, and “proposing” it as a business collaboration.</p></div></div>"
  },
  {
   "title": "Today, with the artists already signed, we’re really looking pretty good",
   "veil": true,
   "side": false,
   "html": "<h2>Today, with the artists already signed, <br>we’re really looking pretty good</h2><div class=\"shots s1\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/16-0-en.webp\" width=\"1700\" height=\"1047\" alt=\"The signed artists: Sublimenol, Saray, Mauez, Vulum, Kolok and Gusik\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "It’s already impactful",
   "veil": true,
   "side": false,
   "html": "<h2>It’s already impactful</h2><div class=\"shots s2\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/17-0-fr.webp\" width=\"1640\" height=\"1102\" alt=\"Our artists’ labels\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/17-1-fr.webp\" width=\"1640\" height=\"1102\" alt=\"The artists who support our artists\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "With you on board, the team will have more impact",
   "veil": true,
   "side": false,
   "html": "<h2>With you on board, <br>the team will have more impact</h2><div class=\"cols c4 short\"><div><p>More quality tracks</p></div><div><p>One more performing artist</p></div><div><p>More good labels</p></div><div><p>More good supports</p></div></div>"
  },
  {
   "title": "Now Floriqa has what it takes to get promoters’ attention",
   "veil": true,
   "side": false,
   "html": "<h2>Now Floriqa has what it takes <br>to get promoters’ attention</h2><p>Here is how Floriqa completes the process:</p><div class=\"cols c3 nums\"><button type=\"button\" data-go=\"20\"><p class=\"num\">1</p><p class=\"key\">Finding opportunities</p></button><button type=\"button\" data-go=\"21\"><p class=\"num\">2</p><p class=\"key\">Managing bookings, from contract to travel</p></button><button type=\"button\" data-go=\"22\"><p class=\"num\">3</p><p class=\"key\">Making collaboration between artists easier</p></button></div>"
  },
  {
   "title": "1. Finding opportunities",
   "veil": true,
   "side": false,
   "html": "<h2>1. Finding opportunities</h2><div class=\"cols c3\"><div><h3>Promoters</h3><p>We pitch your projects to more than 300 contacts who want to receive projects that match their artistic direction. That’s the case with our artists.</p></div><div><h3>Open calls</h3><p>We look for them for you.</p></div><div><h3>Labels</h3><p>We submit your demos to labels.</p></div></div>"
  },
  {
   "title": "2. Managing bookings",
   "veil": true,
   "side": false,
   "html": "<h2>2. Managing bookings</h2><div class=\"cols c3\"><div><h3>Contracts</h3><p>We handle booking contracts and negotiations, to put artists in good conditions.</p></div><div><h3>Payments</h3><p>We validate the payments.</p></div><div><h3>The roadmap</h3><p>We prepare the trip: transport tickets, hotel and restaurant reservations…</p></div></div>"
  },
  {
   "title": "3. Making collaboration between artists easier",
   "veil": true,
   "side": false,
   "html": "<h2>3. Making collaboration <br>between artists easier</h2><div class=\"cols c2 short\"><div><p>To make the agency stronger, we recommend that everyone also brings strength to the others.</p></div><div><p>When an artist performs well, they give strength and confidence to all the agency’s other artists.</p></div></div><p class=\"key\">Helping another artist also means increasing <br>your own chances of being booked.</p>"
  },
  {
   "title": "A simple example: sharing a few unreleased tracks",
   "veil": true,
   "side": false,
   "html": "<h2>A simple example: <br>sharing a few unreleased tracks</h2><div class=\"cols c4 short\"><div><p>You give a few unreleased tracks to another artist from the agency.</p></div><div><p>Thanks to this exchange, they perform even better for a promoter.</p></div><div><p>If they succeed, everyone else has a better chance of getting work.</p></div><div><p>And it creates material for communication: for the agency, for the artist who creates, and for the artist who plays.</p></div></div><p class=\"key\">Helping other artists = being helped by other artists too <br> <br>Everyone becomes more impressive.</p>"
  },
  {
   "title": "This is how we want to create value together",
   "veil": true,
   "side": false,
   "html": "<h2>This is how we want <br>to create value together</h2><div class=\"cols c2\"><div><h3>On one side, the artists</h3><p>A well-chosen team of good artists, with the same artistic direction and the same goals.</p></div><div><h3>On the other, the marketing team</h3><p>It rightfully takes care of what is awkward or difficult for artists.</p></div></div><p class=\"key\">It’s a win-win situation.</p><p>And in reality, how does it work? <br>We’ll see that in the next pages.</p>"
  },
  {
   "title": "1. You sign a representation contract with Floriqa",
   "veil": true,
   "side": true,
   "html": "<div class=\"text\"><h2>1. You sign a representation <br>contract with Floriqa</h2><div class=\"cols c2\"><div><h3>An invitation</h3><p>You receive a personal invitation.</p></div><div><p>This step collects the basic information needed to create your profile.</p></div></div><p class=\"key\">Once the invitation form is filled in, your request is approved by Floriqa, and you can then access your artist panel.</p></div><div class=\"shots s1 side\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/25-0-en.webp\" width=\"1280\" height=\"1326\" alt=\"The invitation form, filled in with an invented artist\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "2. You join your artist panel",
   "veil": true,
   "side": false,
   "html": "<h2>2. You join your artist panel</h2><p>Once your request is approved, you log in through this link:</p><p class=\"pct\"><a href=\"https://floriqa.xyz/panel\" target=\"_blank\" rel=\"noopener\">floriqa.xyz/panel</a></p><div class=\"cols c2\"><div><h3>Your email address</h3><p>The one you entered in the invitation form.</p></div><div><h3>Your password</h3><p>You choose it the first time you log in.</p></div></div>"
  },
  {
   "title": "3. You send us your material",
   "veil": true,
   "side": false,
   "html": "<h2>3. You send us your material</h2><p>In your artist panel, open the <b>Presskit</b> tab. You’ll find these folders there:</p><div class=\"shots s1\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/27-0-en.webp\" width=\"1700\" height=\"589\" alt=\"The press kit folders: videos 16:9, videos 9:16, music, recorded sets, communication photos, photos for designers, presentation and biography\" loading=\"lazy\"></button></div><p class=\"key\">Fill each folder with the material requested.</p>"
  },
  {
   "title": "4. Floriqa creates your artist page",
   "veil": true,
   "side": false,
   "html": "<h2>4. Floriqa creates your artist page</h2><p>Floriqa uses your material to create your page on the website. Two examples:</p><div class=\"shots s2\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/28-0-fr.webp\" width=\"1552\" height=\"1210\" alt=\"Vulum’s page on Floriqa\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/28-1-fr.webp\" width=\"1552\" height=\"1210\" alt=\"Mauez’s page on Floriqa\" loading=\"lazy\"></button></div><p class=\"key\">You can request changes to it, in the “My artist page” tab of your panel. <br>Floriqa approves every change.</p>"
  },
  {
   "title": "What’s on your page",
   "veil": true,
   "side": true,
   "html": "<div class=\"text\"><h2>What’s on <br>your page</h2><p>The pages of Vulum, <br>Saray and Mauez.</p></div><div class=\"shots s3 side tall\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/29-0-fr.webp\" width=\"622\" height=\"2080\" alt=\"Vulum’s page on Floriqa, from the top to the photos\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/29-1-fr.webp\" width=\"614\" height=\"2080\" alt=\"Saray’s page on Floriqa, from the top to the photos\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/29-2-fr.webp\" width=\"480\" height=\"2080\" alt=\"Mauez’s page on Floriqa, from the top to the photos\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "Now let’s get down to business",
   "veil": true,
   "side": false,
   "html": "<h2>Now let’s get down to business</h2><p>You now have <b>your profile</b>, <b>your presentation page</b>, <b>your Floriqa press kit</b> and <b>your booking form</b>.</p><p>Next, we’ll show you:</p><div class=\"cols c4 nums\"><button type=\"button\" data-go=\"31\"><p class=\"num\">1</p><p class=\"key\">How bookings work</p></button><button type=\"button\" data-go=\"41\"><p class=\"num\">2</p><p class=\"key\">Preparing the roadmap</p></button><button type=\"button\" data-go=\"42\"><p class=\"num\">3</p><p class=\"key\">Taking part in open calls</p></button><button type=\"button\" data-go=\"43\"><p class=\"num\">4</p><p class=\"key\">Exchanges between artists</p></button></div>"
  },
  {
   "title": "1. Bookings",
   "veil": true,
   "side": false,
   "html": "<h2>1. Bookings</h2><p>There are two types. First, <b>the ones you find yourself.</b></p><div class=\"cols c2 wide2\"><div><h3>You want to manage them on your own</h3><p class=\"pct\">0% <small>for Floriqa</small></p><p>That’s possible. We don’t step in, and we earn nothing from it.</p></div><div><h3>You want us to manage them for you</h3><p class=\"pct\">10% <small>for Floriqa</small></p><p>We negotiate.</p><p>We prepare the contract.</p><p>We send the links to your Floriqa press kit to the promoter’s marketing team.</p><p>We answer the promoter’s team’s questions.</p><p>We make sure payment is made.</p><p>We prepare your roadmap: food, transport, accommodation and dressing room. Your trip is very well organised, with no bad surprises.</p></div></div>"
  },
  {
   "title": "1. Bookings",
   "veil": true,
   "side": false,
   "html": "<h2>1. Bookings</h2><p>Then, <b>the bookings Floriqa finds for you.</b></p><div class=\"cols c2 wide2\"><div><h3>We find and we manage</h3><p class=\"pct\">15% <small>for Floriqa</small></p></div><div><h3>You get the same benefits</h3><p>We negotiate.</p><p>We prepare the contract.</p><p>We send the links to your Floriqa press kit to the promoter’s marketing team.</p><p>We answer the promoter’s team’s questions.</p><p>We make sure payment is made.</p><p>We prepare your roadmap: food, transport, accommodation and dressing room. Your trip is very well organised, with no bad surprises.</p></div></div>"
  },
  {
   "title": "When we manage your booking (10% or 15%)",
   "veil": true,
   "side": true,
   "html": "<div class=\"text\"><h2>When we manage your booking (10% or 15%)</h2><p>We negotiate with the promoter directly on the Floriqa platform.</p><p>As soon as a promoter is interested in your project, the negotiation begins.</p><p>You receive an <b>email from Floriqa</b> to let you know.</p><p class=\"key\">Go to the “Bookings” section of your artist panel to follow the conversation.</p></div><div class=\"shots s2 side stack\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/33-0-en.webp\" width=\"1700\" height=\"722\" alt=\"Simulation: the Bookings section of the artist panel, with a request in negotiation\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/33-1-en.webp\" width=\"1700\" height=\"690\" alt=\"Simulation: the conversation with the promoter, and the private notes between the artist and Floriqa\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "Once the negotiation has started",
   "veil": true,
   "side": false,
   "html": "<h2>Once the negotiation has started</h2><div class=\"cols c2\"><div><h3>You see everything</h3><p>The details of the offer, and the conversation between the promoter and your Floriqa agent.</p></div><div><h3>You can leave a secret note</h3><p>A comment, a specific request… <br><b>The promoter never sees it.</b></p></div></div><div class=\"shots s2\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/34-0-en.webp\" width=\"1584\" height=\"1060\" alt=\"Example: the details of the offer, with date, venue, fee, transport and hotel\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/34-1-en.webp\" width=\"1584\" height=\"1060\" alt=\"Example: the conversation with the promoter on the left, the internal notes on the right\" loading=\"lazy\"></button></div><p class=\"key\">With your notes, your agent negotiates better for you.</p>"
  },
  {
   "title": "Your agent negotiates everything for you",
   "veil": true,
   "side": false,
   "html": "<h2>Your agent negotiates everything for you</h2><p>During the negotiation, they take care of all these points:</p><div class=\"cols c3\"><div><h3>The event</h3><p>Name, venue, city and country</p><p>Organisation and promoter</p><p>Capacity</p><p>Line-up</p><p>Social media</p></div><div><h3>Your performance</h3><p>Date, set times and duration</p><p>Type: DJ set, live…</p><p>B2B or not</p><p>Soundcheck</p><p>Technical equipment</p></div><div><h3>Your payment</h3><p>Net fee</p><p>Deposit</p><p>Balance</p><p>Cancellation terms</p><p>Exclusivity</p></div><div><h3>Your hospitality</h3><p>Your guest list</p><p>Passes for your team</p><p>Dressing room</p><p>Meals</p><p>Drinks</p></div><div><h3>Your travel</h3><p>Transport</p><p>Luggage</p><p>Accommodation</p><p>Number of travellers</p><p>Visa</p></div><div><h3>Your image</h3><p>Your name on the poster</p><p>Photos and videos</p><p>Recording and broadcasting</p><p>Sponsors</p><p>Dress code</p></div></div>"
  },
  {
   "title": "Your agent drafts your contract",
   "veil": true,
   "side": false,
   "html": "<h2>Your agent drafts your contract</h2><p>Once they have all the information they need, they draft a contract that:</p><div class=\"cols c2\"><div><h3>Protects you</h3><p>Your rights and conditions are written down in black and white.</p></div><div><h3>Respects the deal</h3><p>Everything negotiated with the promoter is taken into account.</p></div></div>"
  },
  {
   "title": "And for the promoter, it all stays simple",
   "veil": true,
   "side": false,
   "html": "<h2>And for the promoter, it all stays simple</h2><p>There are a lot of details to manage. But we have the experience and the right reflexes to make things extremely easy for them.</p><div class=\"cols c2\"><div><h3>Our experience</h3><p>We’ve been in the promoter’s shoes ourselves.</p><p>So we know how we’d like an agency to talk to us.</p></div><div><h3>Our system</h3><p>It gets as many answers as possible, without asking too many questions.</p><p>And it avoids every unnecessary question.</p></div></div><p class=\"key\">We know how to handle all this without complicating things.</p>"
  },
  {
   "title": "Your agent does the research before asking unnecessary questions",
   "veil": true,
   "side": false,
   "html": "<h2>Your agent does the research before asking unnecessary questions</h2><p>Three examples:</p><div class=\"cols c3\"><div><h3>Visa</h3><p>Your nationality doesn’t require a visa for the country of the event?</p><p>We don’t ask any questions about the visa.</p></div><div><h3>The hotel</h3><p>The event takes place in a remote hotel? Your agent looks at what’s around.</p><p>Nothing better within an hour? They don’t ask the question.</p></div><div><h3>The promoter</h3><p>Your agent does some research on them.</p><p>They check that the promoter is credible, and that the information they give is accurate.</p></div></div><p class=\"key\">The agent finds as much information as possible on their own, to make the promoter’s experience easier.</p>"
  },
  {
   "title": "Why it matters so much",
   "veil": true,
   "side": false,
   "html": "<h2>Why it matters so much</h2><p>With all the necessary information, we draft the best possible contract.</p><div class=\"cols c2\"><div><h3>For you</h3><p>You are protected, and you play in good conditions.</p></div><div><h3>For the promoter</h3><p>Dealing with us is as easy as possible.</p></div></div><div class=\"shots s4 tall\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/39-0-en.webp\" width=\"778\" height=\"1100\" alt=\"Example contract: the summary and the event\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/39-1-en.webp\" width=\"778\" height=\"1100\" alt=\"Example contract: the general rules and payment\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/39-2-en.webp\" width=\"778\" height=\"1100\" alt=\"Example contract: image, travel and hospitality\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/39-3-en.webp\" width=\"778\" height=\"1100\" alt=\"Example contract: guests, team and exclusivity\" loading=\"lazy\"></button></div>"
  },
  {
   "title": "Once the contract is signed",
   "veil": true,
   "side": false,
   "html": "<h2>Once the contract is signed</h2><div class=\"cols c2\"><div><h3>Your agent gives the promoter access</h3><p>To your high-resolution press kit, and to the legal documents needed for the contract, payment, reservations and transport.</p></div><div><h3>Your legal documents are protected</h3><p>Each copy carries a secret number. If it is misused, we know who is responsible.</p></div></div><div class=\"shots s2\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/40-0-fr.webp\" width=\"1584\" height=\"956\" alt=\"Example: the press kit folders, with videos, music, photos, biography and legal documents\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/40-1-en.webp\" width=\"1584\" height=\"956\" alt=\"Example: a copy of a document in the promoter’s name, with hidden information and its number\" loading=\"lazy\"></button></div><p class=\"key\">As soon as the deal is over, their access is completely cut off.</p>"
  },
  {
   "title": "2. Preparing the roadmap",
   "veil": true,
   "side": false,
   "html": "<h2>2. Preparing the roadmap</h2><p>When the contracts are signed and everything is paid, we prepare <b>all the documents that support your journey, from start to finish</b>.</p><div class=\"shots s3 tall\"><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/41-0-en.webp\" width=\"1056\" height=\"1250\" alt=\"Example roadmap: departure, flight, transfer and hotel\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/41-1-en.webp\" width=\"1056\" height=\"1250\" alt=\"Example roadmap: restaurant, event and return to the hotel\" loading=\"lazy\"></button><button type=\"button\" class=\"shot\" data-zoom><img src=\"img/41-2-en.webp\" width=\"1056\" height=\"1250\" alt=\"Example roadmap: the journey back home\" loading=\"lazy\"></button></div><p>Each step has its <b>supporting document attached to the roadmap</b>: all your tickets and reservations.</p>"
  },
  {
   "title": "3. Taking part in open calls",
   "veil": true,
   "side": false,
   "html": "<h2>3. Taking part in open calls</h2><div class=\"cols c3\"><div><h3>We search every day</h3><p>Our agents look for opportunities for you:</p><p>applications to play, <br>demo submissions to labels, <br>creative residencies, etc.</p></div><div><h3>What we offer you</h3><p>Projects that match your level.</p><p><b>Example:</b> Stil vor Talent opens a window for receiving demos. It’s a prestigious label, so it’s a good opportunity.</p></div><div><h3>What we avoid</h3><p>Projects that aren’t made for experienced artists.</p><p><b>Example:</b> a DJ contest for a small local event. You are well past that level, and it could harm your image.</p></div></div><p class=\"key\">Of course, nothing happens without your approval.</p>"
  },
  {
   "title": "4. Exchanges between artists",
   "veil": true,
   "side": false,
   "html": "<h2>4. Exchanges between artists</h2><div class=\"cols c4\"><div><h3>Rooms to share</h3><p>A secure space, reserved for our artists, to:</p><p>chat, celebrate each other’s successes, collaborate on projects, share files, etc.</p></div><div><h3>The Unreleased Music room</h3><p>Each artist can share their music there with the others, if they wish.</p><p>The others’ music makes you stronger. And yours makes them stronger too.</p></div><div><h3>The Video Support room</h3><p>You play a track by another artist from the agency? We recommend sharing a video of it there.</p><p>It showcases the others’ tracks, and creates communication between our artists.</p></div><div><h3>You are free</h3><p>There will be other rooms, for other topics.</p><p>You can leave any room.</p><p>You can also create your own.</p></div></div><p class=\"key\">It’s in everyone’s interest.</p>"
  },
  {
   "title": "Our alternative plan",
   "veil": true,
   "side": false,
   "html": "<h2>Our alternative plan</h2><p>We have a clear vision and the tools we need to launch Floriqa. But success doesn’t depend only on us.</p><div class=\"cols c2\"><div><h3>What depends on us</h3><p>Our artists, our resources, our agents and our commitment.</p></div><div><h3>What doesn’t depend on us</h3><p>The promoters’ decisions.</p><p>We’ll do everything in our power to convince them, and we strongly believe in it.</p></div></div><p class=\"key\">If that side doesn’t work out the way we want, we’re ready: we have a backup plan that stays under our control.</p>"
  },
  {
   "title": "Creating our own events",
   "veil": true,
   "side": false,
   "html": "<h2>Creating our own events</h2><p>If we don’t manage to sell our artists well, despite their quality and all our efforts to showcase them, nothing stops us from <b>creating our own events</b>.</p><div class=\"cols c3\"><div><h3>It’s our profession</h3><p>Our team has been working in events for more than 10 years.</p><p>We’ve already run several very successful event brands.</p><p>And it depends on nothing but our own decision.</p></div><div><h3>We’ve already done it</h3><p>Our team has taken part in successful events with major artists:</p><p><b>Recondite, Marcus Worgull, Toto Chiavetta, Nandu, Trikk, Mathias Schober, DJ Tennis</b> and many others.</p></div><div><h3>We have everything to succeed</h3><p>With our artists, we’re sure to put on an excellent show.</p><p>And our team masters ticketing, marketing, technical production and festival operations.</p></div></div><p class=\"key\">That’s our backup plan: bringing together the quality of our artists and our team’s experience in events.</p>"
  },
  {
   "title": "We hope you enjoyed it",
   "veil": true,
   "side": false,
   "html": "<h2>We hope you enjoyed it</h2><p>If a Floriqa representative sent you this presentation, it’s because we are <b>extremely interested in your profile</b>.</p><div class=\"cols c3\"><div><h3>What you can bring</h3><p>Strength, material and image to the agency.</p><p>And music to our other artists.</p></div><div><h3>What you get in return</h3><p>The other artists’ music.</p><p>Floriqa’s experience, to make the most of your image and attract the promoters who work with the great artists of your style.</p></div><div><h3>A new project, but a solid one</h3><p>There is a lot of experience and quality behind it, in the team as well as among the artists.</p><p>And if we don’t succeed, we have a backup plan.</p></div></div><p class=\"key\">We strongly believe in it, and we hope to convince you to be part of this project.</p>"
  },
  {
   "title": "Thank you for taking the time to read this",
   "veil": false,
   "side": false,
   "html": "<h2>Thank you for taking the time to read this</h2><p class=\"key\">We wish you a great collaboration with Floriqa, and all the best for your career.</p>"
  }
 ]
};
