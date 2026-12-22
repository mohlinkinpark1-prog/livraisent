// Textes du site de présentation (/decouvrir), en français et en arabe.
// Les deux langues ont exactement la même structure : tests/unit/site.test.ts le vérifie.
// Les montants viennent de platform_settings : à relire ici quand l'admin les change.

export const TEXTES = {
  fr: {
    titre: 'Wassalli, la livraison de votre quartier en Algérie',
    description:
      'Commandez dans les boutiques de votre quartier ou faites livrer un colis. Vous proposez le prix, vous suivez le livreur sur la carte et vous payez en espèces.',
    aller: 'Aller au contenu',
    autreLangue: 'عربي',
    menu: [
      ['#fonctionnement', 'Comment ça marche'],
      ['#colis', 'Colis'],
      ['#livreurs', 'Livreurs'],
      ['#boutiques', 'Boutiques'],
      ['#videos', 'Vidéos'],
      ['#questions', 'Questions'],
    ],
    commander: 'Commander',
    hero: {
      titre: 'Commandez dans le quartier, payez à la porte',
      texte:
        'Wassalli relie les boutiques, les livreurs et les clients près de chez vous. Vous proposez le prix de la livraison et vous suivez le livreur sur la carte.',
      principal: 'Commander maintenant',
      second: 'Envoyer un colis',
      note: 'Paiement en espèces, sans carte bancaire. Rien à installer.',
      image: 'Un livreur Wassalli en scooter dans une rue d’Alger aux volets bleus',
    },
    etapes: {
      titre: 'Trois étapes, de la boutique à votre porte',
      liste: [
        ['boutique', 'Remplissez votre panier', 'Choisissez une boutique ouverte ou cherchez un produit. Les prix sont en dinars et les promotions sont affichées.'],
        ['prix', 'Proposez votre prix', 'Le prix conseillé est de 200 DA. Un livreur accepte, ou vous propose un autre prix. Vous restez libre de refuser.'],
        ['suivi', 'Suivez et payez à l’arrivée', 'Le livreur avance sur la carte en direct. Vous payez en espèces quand la commande est chez vous.'],
      ],
    },
    colis: {
      titre: 'Un colis, des clés, un gâteau ? On passe le prendre',
      texte: 'La livraison libre marche sans boutique, d’une adresse à une autre.',
      liste: [
        ['Transporter', 'Vous indiquez où prendre le colis et où le déposer.'],
        ['Acheter pour vous', 'Le livreur fait vos courses et avance jusqu’à 10 000 DA. Vous le remboursez avec le ticket.'],
        ['Programmer', 'Tout de suite, ou à l’heure qui vous arrange.'],
      ],
      bouton: 'Envoyer un colis',
      image: 'Une caisse Wassalli ouverte avec un gâteau, des clés, un document et des fleurs',
    },
    confiance: {
      titre: 'Un code secret protège chaque remise',
      texte: 'Vous donnez vos 4 chiffres au livreur seulement quand vous avez reçu la commande. Sans ce code, il ne peut pas valider la livraison.',
      liste: [
        ['Livreurs vérifiés', 'L’équipe contrôle leurs documents avant la première course.'],
        ['Avis des clients', 'Chaque livraison peut être notée.'],
        ['Messages en direct', 'Vous écrivez au livreur depuis la commande.'],
        ['Signalement', 'Un problème se signale en deux touches.'],
      ],
      image: 'Un cadenas doré',
    },
    livreurs: {
      titre: 'Livreurs, le prix de la course est pour vous',
      texte: 'Vous touchez 100 % du prix de la livraison, en espèces, à chaque course.',
      liste: [
        'Vous vous connectez quand vous voulez.',
        'Vous voyez le trajet et le gain avant d’accepter.',
        'Vous pouvez proposer un autre prix.',
        'À vélo, en moto, en scooter ou en voiture.',
      ],
      bouton: 'Devenir livreur',
      note: 'À vélo, la pièce d’identité suffit. Sinon, ajoutez le permis et une photo de la plaque.',
    },
    boutiques: {
      titre: 'Commerçants, vendez à tout le quartier',
      texte: 'Vous préparez le sac. Un livreur vient le chercher et vous rapporte votre part en espèces.',
      liste: [
        'Votre catalogue s’importe depuis Excel ou votre logiciel de caisse.',
        'Vous acceptez ou refusez chaque commande.',
        'Vous lancez des promotions quand vous voulez.',
        'Vous suivez vos ventes et vos meilleurs produits.',
      ],
      bouton: 'Ouvrir ma boutique',
      note: 'Épicerie, boulangerie, restaurant, téléphonie, vêtements : plus de 20 types de commerces.',
    },
    videos: {
      titre: 'Voyez l’application en action',
      texte: 'Des tutoriels courts, étape par étape. Les noms et les prix sont des exemples.',
      liste: [
        ['promo', 'Wassalli en bref'],
        ['invite', 'Commander sans compte'],
        ['client', 'Créer un compte et commander'],
        ['colis', 'Envoyer un colis'],
        ['inscription', 'S’inscrire comme livreur'],
        ['course', 'Faire une course'],
        ['commandes', 'Gérer ses commandes'],
      ],
      lire: 'Lire la vidéo',
    },
    questions: {
      titre: 'Vos questions',
      liste: [
        ['Où peut-on commander ?', 'En Algérie, là où des boutiques et des livreurs sont inscrits. L’accueil de l’application affiche les boutiques ouvertes en ce moment.'],
        ['Combien coûte une livraison ?', 'Vous proposez entre 100 et 3 000 DA. Le prix conseillé est de 200 DA. Vous voyez le total avant de confirmer.'],
        ['Comment payer ?', 'En espèces, au livreur, à la réception. Aucune carte bancaire n’est demandée.'],
        ['Faut-il créer un compte ?', 'Non. Vous pouvez commander en invité avec votre nom et votre téléphone. Un compte garde votre historique.'],
        ['Faut-il installer une application ?', 'Non. Wassalli s’ouvre dans le navigateur de votre téléphone, en français ou en arabe.'],
        ['Que paie une boutique ?', 'Une commission est prélevée sur les produits vendus. Votre part est affichée sur chaque commande avant que vous l’acceptiez.'],
        ['Et si aucun livreur n’accepte ?', 'La commande est annulée après 30 minutes de recherche et vous ne payez rien.'],
      ],
    },
    fin: { titre: 'On vous livre quoi aujourd’hui ?', bouton: 'Ouvrir Wassalli' },
    pied: { texte: 'Livraison locale en Algérie, payée en espèces.', connexion: 'Connexion', haut: 'Haut de page' },
  },

  ar: {
    titre: 'وصّلي، توصيل حيّك في الجزائر',
    description: 'اطلب من متاجر حيّك أو أرسل طردًا. أنت تقترح السعر، وتتابع الموصّل على الخريطة، وتدفع نقدًا.',
    aller: 'انتقل إلى المحتوى',
    autreLangue: 'Français',
    menu: [
      ['#fonctionnement', 'كيف يعمل'],
      ['#colis', 'الطرود'],
      ['#livreurs', 'الموصّلون'],
      ['#boutiques', 'المتاجر'],
      ['#videos', 'فيديوهات'],
      ['#questions', 'أسئلة'],
    ],
    commander: 'اطلب',
    hero: {
      titre: 'اطلب من حيّك وادفع عند الباب',
      texte: 'وصّلي يجمع المتاجر والموصّلين والزبائن القريبين منك. أنت تقترح سعر التوصيل وتتابع الموصّل على الخريطة.',
      principal: 'اطلب الآن',
      second: 'أرسل طردًا',
      note: 'الدفع نقدًا، بدون بطاقة بنكية، وبدون تثبيت أي تطبيق.',
      image: 'موصّل وصّلي على دراجة سكوتر في شارع بالجزائر العاصمة',
    },
    etapes: {
      titre: 'ثلاث خطوات من المتجر إلى بابك',
      liste: [
        ['boutique', 'املأ سلتك', 'اختر متجرًا مفتوحًا أو ابحث عن منتج. الأسعار بالدينار والتخفيضات ظاهرة.'],
        ['prix', 'اقترح سعرك', 'السعر المقترح هو 200 دج. يقبله الموصّل أو يقترح عليك سعرًا آخر، ولك أن ترفض.'],
        ['suivi', 'تابع وادفع عند الوصول', 'يتحرك الموصّل على الخريطة مباشرة. تدفع نقدًا عندما يصلك الطلب.'],
      ],
    },
    colis: {
      titre: 'طرد، مفاتيح، كعكة؟ نأتي لأخذها',
      texte: 'التوصيل الحر يعمل بدون متجر، من عنوان إلى عنوان.',
      liste: [
        ['نقل طرد', 'تحدد مكان استلام الطرد ومكان تسليمه.'],
        ['الشراء لك', 'يشتري الموصّل ما تحتاجه ويدفع مسبقًا حتى 10000 دج، ثم تعوّضه حسب الوصل.'],
        ['تحديد الموعد', 'الآن، أو في الوقت الذي يناسبك.'],
      ],
      bouton: 'أرسل طردًا',
      image: 'صندوق وصّلي مفتوح مع كعكة ومفاتيح ووثيقة وزهور',
    },
    confiance: {
      titre: 'رمز سري يحمي كل تسليم',
      texte: 'تعطي الأرقام الأربعة للموصّل فقط بعد استلام طلبك. بدون هذا الرمز لا يمكنه تأكيد التسليم.',
      liste: [
        ['موصّلون موثّقون', 'يراجع الفريق وثائقهم قبل أول توصيلة.'],
        ['تقييم الزبائن', 'يمكن تقييم كل توصيلة.'],
        ['رسائل مباشرة', 'تراسل الموصّل من صفحة الطلب.'],
        ['الإبلاغ', 'تبلّغ عن أي مشكلة بلمستين.'],
      ],
      image: 'قفل ذهبي',
    },
    livreurs: {
      titre: 'أيها الموصّل، سعر التوصيل كله لك',
      texte: 'تأخذ 100 % من سعر التوصيل، نقدًا، في كل توصيلة.',
      liste: [
        'تتصل متى تشاء.',
        'ترى المسار والربح قبل أن تقبل.',
        'يمكنك اقتراح سعر آخر.',
        'بالدراجة الهوائية أو النارية أو السكوتر أو السيارة.',
      ],
      bouton: 'كن موصّلًا',
      note: 'بالدراجة الهوائية تكفي بطاقة الهوية. لغيرها أضف رخصة السياقة وصورة لوحة الترقيم.',
    },
    boutiques: {
      titre: 'أيها التاجر، بِع لكل الحي',
      texte: 'أنت تجهّز الطلب. يأتي الموصّل لاستلامه ثم يعيد لك حصتك نقدًا.',
      liste: [
        'تستورد منتجاتك من إكسل أو من برنامج الصندوق.',
        'تقبل كل طلب أو ترفضه.',
        'تطلق تخفيضات متى تشاء.',
        'تتابع مبيعاتك وأفضل منتجاتك.',
      ],
      bouton: 'افتح متجري',
      note: 'بقالة، مخبزة، مطعم، هواتف، ملابس: أكثر من 20 نوعًا من المتاجر.',
    },
    videos: {
      titre: 'شاهد التطبيق كيف يعمل',
      texte: 'شروحات قصيرة بالدارجة، خطوة بخطوة. الأسماء والأسعار مجرد أمثلة.',
      liste: [
        ['promo', 'وصّلي باختصار'],
        ['invite', 'الطلب بدون حساب'],
        ['client', 'إنشاء حساب والطلب'],
        ['colis', 'إرسال طرد'],
        ['inscription', 'التسجيل كموصّل'],
        ['course', 'القيام بتوصيلة'],
        ['commandes', 'إدارة الطلبات'],
      ],
      lire: 'تشغيل الفيديو',
    },
    questions: {
      titre: 'أسئلتكم',
      liste: [
        ['أين يمكن الطلب؟', 'في الجزائر، حيث توجد متاجر وموصّلون مسجّلون. تعرض الصفحة الرئيسية للتطبيق المتاجر المفتوحة الآن.'],
        ['كم يكلف التوصيل؟', 'تقترح سعرًا بين 100 و3000 دج. السعر المقترح هو 200 دج. ترى المجموع قبل التأكيد.'],
        ['كيف أدفع؟', 'نقدًا للموصّل عند الاستلام. لا نطلب أي بطاقة بنكية.'],
        ['هل يجب إنشاء حساب؟', 'لا. يمكنك الطلب كضيف باسمك ورقم هاتفك. الحساب يحفظ سجل طلباتك.'],
        ['هل يجب تثبيت تطبيق؟', 'لا. يفتح وصّلي في متصفح هاتفك، بالعربية أو بالفرنسية.'],
        ['ماذا يدفع المتجر؟', 'تُقتطع عمولة من ثمن المنتجات المباعة. تظهر حصتك في كل طلب قبل أن تقبله.'],
        ['وإذا لم يقبل أي موصّل؟', 'يُلغى الطلب بعد 30 دقيقة من البحث ولا تدفع شيئًا.'],
      ],
    },
    fin: { titre: 'ماذا نوصّل لك اليوم؟', bouton: 'افتح وصّلي' },
    pied: { texte: 'توصيل محلي في الجزائر، الدفع نقدًا.', connexion: 'تسجيل الدخول', haut: 'أعلى الصفحة' },
  },
}
