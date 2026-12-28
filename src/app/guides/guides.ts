/** Published guides (spec 09, 9.7). "Life Pod Eco III: qué cambia" is not published. */
export interface GuideCard {
  /** Address under /guides. */
  path: string;
  /** i18n keys of the card, under guides.list. */
  key: 'firstVape' | 'saltVsFreebase';
  image: string;
  imageAltKey: string;
}

export const GUIDES: GuideCard[] = [
  {
    path: '/guides/first-vape',
    key: 'firstVape',
    image: 'assets/images/vape-display-collection.jpg',
    imageAltKey: 'common.vapeCollectionImgAlt',
  },
  {
    path: '/guides/salt-vs-freebase',
    key: 'saltVsFreebase',
    image: 'assets/images/king-crest.webp',
    imageAltKey: 'guides.salesVsFreebase.heroImgAlt',
  },
];
